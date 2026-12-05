import { eventBus } from '../core/events.js';
import { securityGuard } from '../core/security_guard.js';
import { modelRouter } from '../core/model_router.js';
import { aiCache } from '../core/ai_cache.js';
import { markLimited, detectLimitError, isLimited } from '../core/provider_optimizer.js';
import { hardware } from '../core/hardware.js';

const DEFAULT_CONNECT_TIMEOUT_MS = Number(process.env.AI_CONNECT_TIMEOUT_MS) || 10_000;
const DEFAULT_READ_TIMEOUT_MS = Number(process.env.AI_READ_TIMEOUT_MS) || 60_000;
const DEFAULT_STREAM_TIMEOUT_MS = Number(process.env.AI_STREAM_TIMEOUT_MS) || 300_000;
const DEFAULT_MAX_RETRIES = Number(process.env.AI_MAX_RETRIES) || 2;
const DEFAULT_RETRY_BASE_MS = Number(process.env.AI_RETRY_BASE_MS) || 1_000;
const DEFAULT_RETRY_MAX_MS = Number(process.env.AI_RETRY_MAX_MS) || 30_000;

// Tabela de preços aproximados (USD por 1M tokens) para modelos conhecidos.
const PRICE_TABLE = {
  'gpt-5.4': { in: 2.5, out: 10 },
  'gpt-5.4-mini': { in: 0.4, out: 1.6 },
  'gpt-5.4-nano': { in: 0.1, out: 0.4 },
  'gpt-5.3-codex': { in: 2.5, out: 10 },
  'gpt-4.1': { in: 2, out: 8 },
  'gpt-4.1-mini': { in: 0.4, out: 1.6 },
  'gpt-4o': { in: 2.5, out: 10 },
  'gpt-4o-mini': { in: 0.15, out: 0.6 },
  'o3': { in: 2, out: 8 },
  'gemini-flash-latest': { in: 0.075, out: 0.3 },
  'gemini-2.5-flash': { in: 0.075, out: 0.3 },
  'gemini-2.5-pro': { in: 1.25, out: 5 },
  'gemini-3.8-flash': { in: 0.075, out: 0.3 },
  'claude-sonnet-4-6': { in: 3, out: 15 },
  'claude-sonnet-4-5': { in: 3, out: 15 },
  'claude-haiku-4-5': { in: 1, out: 5 },
  'claude-opus-4-6': { in: 5, out: 25 },
  'deepseek-chat': { in: 0.14, out: 0.28 },
  'deepseek-reasoner': { in: 0.55, out: 2.19 },
  'glm-4.5': { in: 0.6, out: 2.2 },
  'llama-3.3-70b-versatile': { in: 0.59, out: 0.79 },
  'llama-3.1-8b-instant': { in: 0.05, out: 0.08 },
  'mixtral-8x7b-32768': { in: 0.24, out: 0.24 },
  'openrouter/auto': { in: 0, out: 0 }
};

function priceFor(model) {
  return PRICE_TABLE[model] || { in: 0, out: 0 };
}

function costUsd(model, promptTokens, completionTokens) {
  const p = priceFor(model);
  return (promptTokens * p.in + completionTokens * p.out) / 1_000_000;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetryable(err) {
  const msg = String(err?.message || err || '');
  if (/429|rate limit|quota|too many requests/i.test(msg)) return true;
  if (/5\d\d|server error|ECONNRESET|ETIMEDOUT|fetch failed|aborted/i.test(msg)) return true;
  return false;
}

const PROVIDER_DEFS = {
  openai: {
    id: 'openai', label: 'OpenAI', style: 'openai',
    baseUrl: () => process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    keyEnv: 'OPENAI_API_KEY',
    defaultModel: () => process.env.OPENAI_MODEL || 'gpt-4o-mini'
  },
  gemini: {
    id: 'gemini', label: 'Google Gemini', style: 'gemini',
    baseUrl: () => process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta',
    keyEnv: 'GEMINI_API_KEY',
    defaultModel: () => process.env.GEMINI_MODEL || 'gemini-flash-latest'
  },
  anthropic: {
    id: 'anthropic', label: 'Anthropic Claude', style: 'anthropic',
    baseUrl: () => process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1',
    keyEnv: 'ANTHROPIC_API_KEY',
    defaultModel: () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6'
  },
  deepseek: {
    id: 'deepseek', label: 'DeepSeek', style: 'openai',
    baseUrl: () => process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
    keyEnv: 'DEEPSEEK_API_KEY',
    defaultModel: () => process.env.DEEPSEEK_MODEL || 'deepseek-chat'
  },
  glm: {
    id: 'glm', label: 'GLM (Zhipu)', style: 'openai',
    baseUrl: () => process.env.GLM_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4',
    keyEnv: 'GLM_API_KEY',
    defaultModel: () => process.env.GLM_MODEL || 'glm-4.5'
  },
  groq: {
    id: 'groq', label: 'Groq', style: 'openai',
    baseUrl: () => process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
    keyEnv: 'GROQ_API_KEY',
    defaultModel: () => process.env.GROQ_MODEL || 'llama-3.3-70b-versatile'
  },
  openrouter: {
    id: 'openrouter', label: 'OpenRouter', style: 'openai',
    baseUrl: () => process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
    keyEnv: 'OPENROUTER_API_KEY',
    defaultModel: () => process.env.OPENROUTER_MODEL || 'openrouter/auto'
  },
  freellm: {
    id: 'freellm', label: 'FreeLLM (APIsFreeLLM)', style: 'openai',
    baseUrl: () => process.env.FREEELLM_BASE_URL || 'https://api.apisfreellm.com/v1',
    keyEnv: 'FREEELLM_API_KEY',
    defaultModel: () => process.env.FREEELLM_MODEL || 'free-ai'
  },
  ollama: {
    id: 'ollama', label: 'Ollama (local)', style: 'openai',
    baseUrl: () => process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
    keyEnv: 'OLLAMA_API_KEY',
    defaultModel: () => process.env.OLLAMA_MODEL || 'llama3.2'
  },
  cerebras: {
    id: 'cerebras', label: 'Cerebras (free tier)', style: 'openai',
    baseUrl: () => process.env.CEREBRAS_BASE_URL || 'https://api.cerebras.ai/v1',
    keyEnv: 'CEREBRAS_API_KEY',
    defaultModel: () => process.env.CEREBRAS_MODEL || 'llama-3.3-70b'
  },
  nvidia: {
    id: 'nvidia', label: 'NVIDIA NIM (free tier)', style: 'openai',
    baseUrl: () => process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1',
    keyEnv: 'NVIDIA_API_KEY',
    defaultModel: () => process.env.NVIDIA_MODEL || 'meta/llama-3.3-70b-instruct'
  },
  custom: {
    id: 'custom', label: 'OpenAI-Compatible', style: 'openai',
    baseUrl: () => process.env.OPENAI_COMPATIBLE_BASE_URL || '',
    keyEnv: 'OPENAI_COMPATIBLE_API_KEY',
    defaultModel: () => process.env.OPENAI_COMPATIBLE_MODEL || ''
  }
};

export class AiConnector {
  constructor() {
    this.connectTimeoutMs = DEFAULT_CONNECT_TIMEOUT_MS;
    this.readTimeoutMs = DEFAULT_READ_TIMEOUT_MS;
    this.streamTimeoutMs = DEFAULT_STREAM_TIMEOUT_MS;
    this.maxRetries = DEFAULT_MAX_RETRIES;
    this.retryBaseMs = DEFAULT_RETRY_BASE_MS;
    this.retryMaxMs = DEFAULT_RETRY_MAX_MS;
    // FASE 5.0: cache de respostas (pode ser desativado em testes/mocks)
    this.cacheEnabled = process.env.WALKER_DISABLE_AI_CACHE !== '1';
    this.callHistory = [];
    this.callHistoryMax = 200;
    this.lastCall = null;
    this.lastError = null;
    this.lastFallback = null;
    this.health = {}; // provider -> {ok, latencyMs, error, checkedAt, models}
    this.circuits = {}; // provider -> {state, failures, openedAt, cooldownMs}
    this.failedModels = new Map(); // model -> timestamp
    this.modelBlacklistTtlMs = 10 * 60 * 1000;
    this.circuitFailureThreshold = 3;
    this.circuitCooldownMs = 5 * 60 * 1000;

    this.usage = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      totalCostUsd: 0,
      requestsCount: 0,
      failuresCount: 0,
      lastModelUsed: null,
      lastProviderUsed: null,
      byModel: {},
      byProvider: {}
    };

    this.partialResults = new Map(); // requestId -> { text, model, provider, usage }
    this.refreshFromEnv();
  }

  refreshFromEnv() {
    for (const p of Object.values(PROVIDER_DEFS)) {
      const key = process.env[p.keyEnv] || '';
      if (!this._providerState) this._providerState = {};
      this._providerState[p.id] = { key };
    }
    this.connectTimeoutMs = Number(process.env.AI_CONNECT_TIMEOUT_MS) || this.connectTimeoutMs;
    this.readTimeoutMs = Number(process.env.AI_READ_TIMEOUT_MS) || this.readTimeoutMs;
    this.streamTimeoutMs = Number(process.env.AI_STREAM_TIMEOUT_MS) || this.streamTimeoutMs;
    this.maxRetries = Number(process.env.AI_MAX_RETRIES) || this.maxRetries;
    this.retryBaseMs = Number(process.env.AI_RETRY_BASE_MS) || this.retryBaseMs;
    this.retryMaxMs = Number(process.env.AI_RETRY_MAX_MS) || this.retryMaxMs;
  }

  getKey(providerId) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return '';
    return process.env[def.keyEnv] || '';
  }

  setApiKey(provider, key) {
    const def = PROVIDER_DEFS[provider];
    if (!def) return;
    process.env[def.keyEnv] = key || '';
    if (provider === 'custom' && key) {
      // allow base url via same call? no
    }
    eventBus.emitEvent('connector:key_updated', { provider, configured: Boolean(key) });
  }

  setProviderConfig(provider, { baseUrl, model } = {}) {
    if (baseUrl && PROVIDER_DEFS[provider]) {
      process.env[`${provider.toUpperCase()}_BASE_URL_OVERRIDE`] = baseUrl;
    }
    if (model && PROVIDER_DEFS[provider]) {
      process.env[`${provider.toUpperCase()}_MODEL_OVERRIDE`] = model;
    }
  }

  getBaseUrl(providerId) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return '';
    const override = process.env[`${providerId.toUpperCase()}_BASE_URL_OVERRIDE`];
    return override || def.baseUrl();
  }

  getDefaultModel(providerId) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return '';
    const override = process.env[`${providerId.toUpperCase()}_MODEL_OVERRIDE`];
    return override || def.defaultModel();
  }

  isConfigured(providerId) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return false;
    if (providerId === 'freellm' || providerId === 'ollama' || providerId === 'custom') {
      return Boolean(this.getBaseUrl(providerId));
    }
    return Boolean(this.getKey(providerId));
  }

  getProviderStatus() {
    const out = {};
    const FREE_PROVIDERS = new Set(['freellm', 'groq', 'openrouter', 'cerebras', 'nvidia', 'ollama']);
    const KNOWN_LIMITS = {
      groq: 'Free tier: ~14.4k req/dia (varia por modelo)',
      openrouter: 'Free tier: modelos :free com limite diário',
      cerebras: 'Free tier: 1M tokens/dia',
      nvidia: 'Free tier: 40 req/min (credits)',
      freellm: 'Gratuito (APIsFreeLLM)',
      ollama: 'Local ilimitado (usa RAM/VRAM)'
    };
    for (const p of Object.values(PROVIDER_DEFS)) {
      const h = this.health[p.id] || null;
      out[p.id] = {
        configured: this.isConfigured(p.id),
        label: p.label,
        style: p.style,
        free: FREE_PROVIDERS.has(p.id),
        knownLimit: KNOWN_LIMITS[p.id] || 'Pago (por token)',
        baseUrl: this.getBaseUrl(p.id),
        defaultModel: this.getDefaultModel(p.id),
        latencyMs: h?.latencyMs || null,
        available: h ? h.ok : null,
        health: h
      };
    }
    return out;
  }

  getUsageStats() {
    return {
      ...this.usage,
      maxSessionTokens: securityGuard.maxTokensPerSession,
      lastCall: this.lastCall
    };
  }

  getCallHistory(limit = 50) {
    return this.callHistory.slice(-limit);
  }

  recordUsage(provider, model, promptTokens = 0, completionTokens = 0) {
    const total = promptTokens + completionTokens;
    this.usage.promptTokens += promptTokens;
    this.usage.completionTokens += completionTokens;
    this.usage.totalTokens += total;
    this.usage.requestsCount += 1;
    this.usage.lastModelUsed = model;
    this.usage.lastProviderUsed = provider;

    const c = costUsd(model, promptTokens, completionTokens);
    this.usage.totalCostUsd = (this.usage.totalCostUsd || 0) + c;

    if (!this.usage.byModel[model]) {
      this.usage.byModel[model] = { requests: 0, tokens: 0, costUsd: 0 };
    }
    this.usage.byModel[model].requests += 1;
    this.usage.byModel[model].tokens += total;
    this.usage.byModel[model].costUsd += c;

    if (!this.usage.byProvider[provider]) {
      this.usage.byProvider[provider] = { requests: 0, tokens: 0, costUsd: 0, failures: 0 };
    }
    this.usage.byProvider[provider].requests += 1;
    this.usage.byProvider[provider].tokens += total;
    this.usage.byProvider[provider].costUsd += c;

    eventBus.emitEvent('ai:usage_updated', this.getUsageStats());
  }

  recordFailure(provider) {
    this.usage.failuresCount += 1;
    if (!this.usage.byProvider[provider]) {
      this.usage.byProvider[provider] = { requests: 0, tokens: 0, costUsd: 0, failures: 0 };
    }
    this.usage.byProvider[provider].failures += 1;

    const c = this.circuits[provider] || { state: 'closed', failures: 0, openedAt: 0, cooldownMs: this.circuitCooldownMs };
    c.failures += 1;
    if (c.failures >= this.circuitFailureThreshold) {
      c.state = 'open';
      c.openedAt = Date.now();
    }
    this.circuits[provider] = c;
    // Also notify model_router
    modelRouter._recordFailure(provider);
  }

  recordSuccess(provider, model) {
    const c = this.circuits[provider];
    if (c) { c.state = 'closed'; c.failures = 0; }
    this.failedModels.delete(model);
    // Also notify model_router
    modelRouter._recordSuccess(provider);
  }

  isCircuitOpen(provider) {
    const c = this.circuits[provider];
    if (!c || c.state !== 'open') return false;
    if (Date.now() - c.openedAt > c.cooldownMs) {
      c.state = 'closed'; c.failures = 0;
      return false;
    }
    return true;
  }

  isModelBlacklisted(model) {
    const ts = this.failedModels.get(model);
    if (!ts) return false;
    if (Date.now() - ts > this.modelBlacklistTtlMs) { this.failedModels.delete(model); return false; }
    return true;
  }

  classifyError(err) {
    const msg = String(err?.message || err || '');
    let type = 'unknown';
    let retryable = false;
    let fatal = false;
    let userAction = null;

    if (/401|403|unauthorized|invalid.*key|authentication/i.test(msg)) {
      type = 'auth';
      fatal = true;
      userAction = 'Verifique a chave de API nas configurações.';
    } else if (/402|credit|billing|payment|insufficient_quota|no credits/i.test(msg)) {
      type = 'billing';
      fatal = true;
      userAction = 'Adicione créditos ou configure um provedor gratuito (AUTO FREE).';
    } else if (/429|rate limit|quota|too many/i.test(msg)) {
      type = 'rate_limit';
      retryable = true;
      userAction = 'Aguarde alguns instantes e tente novamente.';
    } else if (/timeout|ETIMEDOUT|aborted/i.test(msg)) {
      type = 'timeout';
      retryable = true;
      userAction = 'Aumente o timeout ou tente novamente.';
    } else if (/404|not found|not supported|incompatible/i.test(msg)) {
      type = 'not_found';
      fatal = true;
      userAction = 'Modelo não disponível. Selecione outro modelo ou provedor.';
    } else if (/400|invalid_request/i.test(msg)) {
      type = 'bad_request';
      fatal = true;
      userAction = 'Requisição inválida. Verifique o prompt e parâmetros.';
    } else if (/5\d\d|server error|ECONNRESET|fetch failed/i.test(msg)) {
      type = 'server_error';
      retryable = true;
      userAction = 'Erro do servidor. Tente novamente em instantes.';
    } else if (/ECONNREFUSED|ENOTFOUND|EAI_AGAIN|network|connection refused|dns/i.test(msg)) {
      type = 'network';
      retryable = true;
      userAction = 'Verifique a conexão de rede e DNS.';
    }

    return { type, retryable, fatal, userAction, rawMessage: msg };
  }

  // Legacy method for backward compatibility
  _classifyErrorLegacy(err) {
    return this.classifyError(err).type;
  }

  pushHistory(entry) {
    this.callHistory.push(entry);
    if (this.callHistory.length > this.callHistoryMax) this.callHistory.shift();
  }

  async _fetch(url, options, signal, timeoutType = 'read') {
    const controller = new AbortController();
    const timeoutMs = timeoutType === 'connect' ? this.connectTimeoutMs : this.readTimeoutMs;
    const timeout = setTimeout(() => controller.abort(new Error(`${timeoutType === 'connect' ? 'Conexão' : 'Leitura'} excedeu o tempo limite (${timeoutMs}ms)`)), timeoutMs);
    const combinedSignal = signal ? signal : controller.signal;
    // If external signal provided, link it
    let externalAbortHandler = null;
    if (signal) {
      externalAbortHandler = () => controller.abort(signal.reason || new Error('Cancelado.'));
      signal.addEventListener('abort', externalAbortHandler, { once: true });
    }
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      return res;
    } finally {
      clearTimeout(timeout);
      if (signal && externalAbortHandler) signal.removeEventListener('abort', externalAbortHandler);
    }
  }

  async callProvider(providerId, model, prompt, systemPrompt, temperature, signal, maxTokens = 4096) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) throw new Error(`Provedor desconhecido: ${providerId}`);
    const key = this.getKey(providerId);
    if (!key && providerId !== 'custom') {
      // custom may have no key but base url
      if (providerId === 'custom' && !this.getBaseUrl(providerId)) throw new Error('Custom provider sem base URL.');
    }
    const baseUrl = this.getBaseUrl(providerId).replace(/\/+$/, '');
    const style = def.style;

    if (style === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature, maxOutputTokens: maxTokens }
      };
      if (systemPrompt) body.systemInstruction = { parts: [{ text: systemPrompt }] };
      const res = await this._fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, signal);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`${def.label} API Erro (${res.status}): ${errText.slice(0, 300)}`);
      }
      const data = await res.json();
      const reply = data.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      if (!reply.trim()) throw new Error(`${def.label} retornou resposta vazia.`);
      const promptTok = data.usageMetadata?.promptTokenCount || Math.ceil(prompt.length / 4);
      const compTok = data.usageMetadata?.candidatesTokenCount || Math.ceil(reply.length / 4);
      const usedModel = data.modelVersion || model;
      return { text: reply, model: usedModel, usage: { promptTokens: promptTok, completionTokens: compTok } };
    }

    if (style === 'anthropic') {
      const url = `${baseUrl}/messages`;
      const payload = {
        model,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
        temperature
      };
      if (systemPrompt) payload.system = systemPrompt;
      const res = await this._fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify(payload)
      }, signal);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`${def.label} API Erro (${res.status}): ${errText.slice(0, 300)}`);
      }
      const data = await res.json();
      const reply = (data.content || []).map(c => c.text || '').join('') || '';
      if (!reply.trim()) throw new Error(`${def.label} retornou resposta vazia.`);
      const promptTok = data.usage?.input_tokens || Math.ceil(prompt.length / 4);
      const compTok = data.usage?.output_tokens || Math.ceil(reply.length / 4);
      const usedModel = data.model || model;
      return { text: reply, model: usedModel, usage: { promptTokens: promptTok, completionTokens: compTok } };
    }

    // OpenAI-compatible
    const headers = { 'Content-Type': 'application/json' };
    const effectiveKey = key || (providerId === 'freellm' ? 'free' : key);
    if (effectiveKey) headers['Authorization'] = `Bearer ${effectiveKey}`;
    if (providerId === 'openrouter') {
      headers['HTTP-Referer'] = process.env.OPENROUTER_REFERER || 'https://walker-ia.local';
      headers['X-Title'] = 'Walker IA';
    }

    const useResponses = /codex/i.test(model);
    if (useResponses) {
      const url = `${baseUrl}/responses`;
      const payload = { model, input: prompt };
      if (systemPrompt) payload.instructions = systemPrompt;
      if (!/^o[1-9]/.test(model)) payload.temperature = temperature;
      const res = await this._fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      }, signal);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`${def.label} API Erro (${res.status}): ${errText.slice(0, 300)}`);
      }
      const data = await res.json();
      const reply = data.output_text || (data.output || []).flatMap(o => (o.content || []).map(c => c.text || '')).join('') || '';
      if (!reply.trim()) throw new Error(`${def.label} retornou resposta vazia.`);
      const promptTok = data.usage?.input_tokens || Math.ceil(prompt.length / 4);
      const compTok = data.usage?.output_tokens || Math.ceil(reply.length / 4);
      const usedModel = data.model || model;
      return { text: reply, model: usedModel, usage: { promptTokens: promptTok, completionTokens: compTok } };
    }

    const url = `${baseUrl}/chat/completions`;
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });

    const payload = { model, messages };
    // Reasoning models may not accept temperature
    if (!/^o[1-9]/.test(model) && !/reasoner/i.test(model)) {
      payload.temperature = temperature;
    }
    payload.max_tokens = maxTokens;

    const res = await this._fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    }, signal);
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`${def.label} API Erro (${res.status}): ${errText.slice(0, 300)}`);
    }
    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || '';
    if (!reply.trim()) throw new Error(`${def.label} retornou resposta vazia.`);
    const promptTok = data.usage?.prompt_tokens || Math.ceil(prompt.length / 4);
    const compTok = data.usage?.completion_tokens || Math.ceil(reply.length / 4);
    const usedModel = data.model || model;
    return { text: reply, model: usedModel, usage: { promptTokens: promptTok, completionTokens: compTok } };
  }

  // FASE 8.1: streaming real (SSE) para provedores OpenAI-compatible.
  // Async generator que emite chunks de texto reais do provedor.
  async *streamProvider(providerId, model, prompt, systemPrompt, temperature, signal, maxTokens = 4096, requestId = null) {
    const def = PROVIDER_DEFS[providerId];
    if (!def || def.style !== 'openai') throw new Error('Streaming requer provedor OpenAI-compatible.');
    const key = this.getKey(providerId);
    const baseUrl = this.getBaseUrl(providerId).replace(/\/+$/, '');
    const headers = { 'Content-Type': 'application/json' };
    const effectiveKey = key || (providerId === 'freellm' ? 'free' : key);
    if (effectiveKey) headers['Authorization'] = `Bearer ${effectiveKey}`;
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: prompt });
    const payload = { model, messages, stream: true, max_tokens: maxTokens };
    if (!/^o[1-9]/.test(model) && !/reasoner/i.test(model)) payload.temperature = temperature;
    
    const streamController = new AbortController();
    const streamTimeout = setTimeout(() => streamController.abort(new Error(`Streaming excedeu o tempo limite (${this.streamTimeoutMs}ms)`)), this.streamTimeoutMs);
    const combinedSignal = signal ? signal : streamController.signal;
    let externalAbortHandler = null;
    if (signal) {
      externalAbortHandler = () => streamController.abort(signal.reason || new Error('Cancelado.'));
      signal.addEventListener('abort', externalAbortHandler, { once: true });
    }
    
    let accumulatedText = '';
    let accumulatedUsage = { promptTokens: 0, completionTokens: 0 };
    let finalModel = model;
    
    try {
      const res = await this._fetch(`${baseUrl}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(payload) }, combinedSignal, 'connect');
      if (!res.ok) throw new Error(`${def.label} erro ${res.status}: ${(await res.text()).slice(0,200)}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        if (combinedSignal.aborted) throw combinedSignal.reason || new Error('Streaming cancelado.');
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith('data:')) continue;
          const data = t.slice(5).trim();
          if (data === '[DONE]') {
            if (requestId) {
              this.partialResults.set(requestId, { text: accumulatedText, model: finalModel, provider: providerId, usage: accumulatedUsage });
            }
            return;
          }
          try {
            const j = JSON.parse(data);
            const delta = j.choices?.[0]?.delta?.content;
            if (delta) {
              accumulatedText += delta;
              yield delta;
            }
            if (j.usage) {
              accumulatedUsage = {
                promptTokens: j.usage.prompt_tokens || accumulatedUsage.promptTokens,
                completionTokens: j.usage.completion_tokens || accumulatedUsage.completionTokens
              };
            }
            if (j.model) finalModel = j.model;
          } catch {}
        }
      }
    } finally {
      clearTimeout(streamTimeout);
      if (signal && externalAbortHandler) signal.removeEventListener('abort', externalAbortHandler);
      // Save partial results on any exit (error, abort, complete)
      if (requestId && accumulatedText) {
        this.partialResults.set(requestId, { text: accumulatedText, model: finalModel, provider: providerId, usage: accumulatedUsage });
      }
    }
  }

  async listModels(providerId) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return { ok: false, models: [], error: 'Provedor desconhecido.' };
    if (!this.isConfigured(providerId)) {
      return { ok: false, models: [], error: 'Não configurado (chave ausente).' };
    }
    const baseUrl = this.getBaseUrl(providerId).replace(/\/+$/, '');
    const key = this.getKey(providerId);
    const start = Date.now();
    try {
      let models = [];
      if (def.style === 'gemini') {
        const res = await this._fetch(`${baseUrl}/models?key=${encodeURIComponent(key)}`, { method: 'GET' }, null);
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const data = await res.json();
        models = (data.models || [])
          .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
          .map(m => m.name.replace(/^models\//, ''));
      } else if (def.style === 'anthropic') {
        const res = await this._fetch(`${baseUrl}/models`, {
          method: 'GET',
          headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
        }, null);
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const data = await res.json();
        models = (data.data || []).map(m => m.id);
      } else {
        const headers = key ? { Authorization: `Bearer ${key}` } : {};
        const res = await this._fetch(`${baseUrl}/models`, { method: 'GET', headers }, null);
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        const data = await res.json();
        models = (data.data || []).map(m => m.id);
      }
      const latencyMs = Date.now() - start;
      this.health[providerId] = { ...(this.health[providerId] || {}), models, modelsCheckedAt: new Date().toISOString(), modelsLatencyMs: latencyMs };
      return { ok: true, provider: providerId, models, latencyMs };
    } catch (err) {
      const latencyMs = Date.now() - start;
      return { ok: false, provider: providerId, models: [], error: err.message, latencyMs };
    }
  }

  async testProvider(providerId, model = null) {
    const def = PROVIDER_DEFS[providerId];
    if (!def) return { ok: false, provider: providerId, error: 'Provedor desconhecido.' };
    if (!this.isConfigured(providerId)) {
      const r = { ok: false, provider: providerId, error: 'Não configurado (chave ausente).', checkedAt: new Date().toISOString() };
      this.health[providerId] = r;
      return r;
    }
    const chosenModel = model || this.getDefaultModel(providerId);
    const start = Date.now();
    try {
      const result = await this.callProvider(providerId, chosenModel, 'Responda apenas: OK', '', 0, null);
      const latencyMs = Date.now() - start;
      const r = { ok: true, provider: providerId, model: result.model, latencyMs, checkedAt: new Date().toISOString(), error: null };
      this.health[providerId] = { ...r, models: this.health[providerId]?.models };
      eventBus.emitEvent('ai:provider_tested', r);
      return r;
    } catch (err) {
      const latencyMs = Date.now() - start;
      const r = { ok: false, provider: providerId, model: chosenModel, latencyMs, checkedAt: new Date().toISOString(), error: err.message };
      this.health[providerId] = { ...r, models: this.health[providerId]?.models };
      eventBus.emitEvent('ai:provider_tested', r);
      return r;
    }
  }

  async testAllProviders() {
    const results = {};
    for (const p of Object.keys(PROVIDER_DEFS)) {
      if (!this.isConfigured(p)) {
        results[p] = { ok: false, provider: p, error: 'Não configurado (chave ausente).', checkedAt: new Date().toISOString() };
        this.health[p] = results[p];
        continue;
      }
      results[p] = await this.testProvider(p);
    }
    return results;
  }

  /** Inicia health checks periódicos (padrão: 30s). */
  startPeriodicHealthChecks(intervalMs = 30_000) {
    if (this._healthCheckInterval) return;
    this._healthCheckInterval = setInterval(async () => {
      for (const providerId of Object.keys(PROVIDER_DEFS)) {
        if (!this.isConfigured(providerId)) continue;
        try {
          await this.testProvider(providerId);
        } catch (err) {
          // Health check failures are logged but don't interrupt
          eventBus.emitEvent('ai:health_check_failed', { provider: providerId, error: err.message });
        }
      }
      this.cleanupPartialResults();
    }, intervalMs);
    this._healthCheckInterval.unref(); // Don't prevent process exit
    eventBus.emitEvent('ai:health_checks_started', { intervalMs });
  }

  /** Para health checks periódicos. */
  stopPeriodicHealthChecks() {
    if (this._healthCheckInterval) {
      clearInterval(this._healthCheckInterval);
      this._healthCheckInterval = null;
      eventBus.emitEvent('ai:health_checks_stopped', {});
    }
  }

  async generateText({ prompt, systemPrompt = '', temperature = 0.2, mode = 'AUTO', preferredModel = 'auto', taskHint = '', signal = null, jsonMode = false, maxTokens = 4096 }) {
    const quota = securityGuard.checkApiQuota(this.usage.totalTokens);
    if (!quota.allowed) {
      const err = new Error(quota.reason);
      this.lastError = { provider: null, model: null, error: quota.reason, at: new Date().toISOString() };
      throw err;
    }

    const { resolvedMode, specialty, candidates } = modelRouter.selectCandidates({
      mode,
      taskHint: taskHint || prompt.slice(0, 300),
      preferredModel: preferredModel !== 'auto' ? preferredModel : (this.usage.lastModelUsed || 'auto'),
      providerStatus: this.getProviderStatus()
    });

    // Remove local heuristic candidate (no longer exists, but be safe)
    const realCandidates = candidates.filter(c => c.provider !== 'local');

    // FASE 5.0: Cache de respostas (hit = sem chamada de rede, sem custo)
    const cacheModel = realCandidates[0]?.id || preferredModel || 'auto';
    const cached = this.cacheEnabled ? aiCache.get(prompt, systemPrompt, cacheModel, resolvedMode) : null;
    if (cached !== null) {
      this.lastModelUsed = cacheModel;
      this.lastProviderUsed = 'cache';
      eventBus.emitEvent('ai:cache_hit', { model: cacheModel, mode: resolvedMode, promptLength: prompt.length });
      return cached;
    }

    eventBus.emitEvent('ai:request_start', {
      mode: resolvedMode,
      specialty,
      primaryModel: realCandidates[0]?.id || null,
      promptLength: prompt.length
    });

    const attempts = [];
    let fallbackFrom = null;
    this.lastFallback = null;

    for (let i = 0; i < realCandidates.length; i++) {
      const candidate = realCandidates[i];
      if (signal?.aborted) throw signal.reason || new Error('Operação cancelada.');
      if (!this.isConfigured(candidate.provider)) continue;
      if (isLimited(candidate.provider)) {
        attempts.push({ provider: candidate.provider, model: candidate.id, error: 'Provedor com limite/credito esgotado (temporariamente desativado).' });
        continue;
      }
      if (this.isCircuitOpen(candidate.provider)) {
        attempts.push({ provider: candidate.provider, model: candidate.id, error: 'Circuit breaker aberto (provedor temporariamente desativado).' });
        continue;
      }
      // Also check model_router's circuit breaker
      if (modelRouter.isCircuitOpen(candidate.provider)) {
        attempts.push({ provider: candidate.provider, model: candidate.id, error: 'Circuit breaker aberto no roteador (provedor temporariamente desativado).' });
        continue;
      }
      if (this.isModelBlacklisted(candidate.id)) {
        attempts.push({ provider: candidate.provider, model: candidate.id, error: 'Modelo em blacklist temporária (falha permanente recente).' });
        continue;
      }

      if (fallbackFrom) {
        if (!this.lastFallback) {
          this.lastFallback = { from: fallbackFrom, to: `${candidate.provider}/${candidate.id}`, at: new Date().toISOString() };
        }
        eventBus.emitEvent('ai:provider_fallback', this.lastFallback);
      }

      const start = Date.now();
      try {
        const result = await this._callWithRetry(candidate.provider, candidate.id, prompt, systemPrompt, temperature, signal, maxTokens);
        const latencyMs = Date.now() - start;

        this.recordUsage(candidate.provider, result.model, result.usage.promptTokens, result.usage.completionTokens);
        this.recordSuccess(candidate.provider, result.model);
        this.lastModelUsed = result.model;
        this.lastProviderUsed = candidate.provider;
        this.lastCall = {
          provider: candidate.provider,
          model: result.model,
          requestedModel: candidate.id,
          latencyMs,
          usage: result.usage,
          fallbackFrom,
          attempts: attempts.slice(),
          at: new Date().toISOString()
        };
        this.lastError = null;
        this.pushHistory({
          type: 'success',
          provider: candidate.provider,
          model: result.model,
          latencyMs,
          usage: result.usage,
          fallbackFrom,
          promptPreview: prompt.slice(0, 120),
          at: this.lastCall.at
        });
        eventBus.emitEvent('ai:request_success', { provider: candidate.provider, model: result.model, outputLength: result.text.length, latencyMs });
        // FASE 5.0: armazena no cache (resposta real recebida)
        if (this.cacheEnabled) aiCache.set(prompt, systemPrompt, cacheModel, resolvedMode, result.text);
        return result.text;
      } catch (err) {
        this.usage.failuresCount += 1;
        this.recordFailure(candidate.provider);
        const errInfo = this.classifyError(err);
        const errType = errInfo.type;
        if (errType === 'auth' || errType === 'billing' || errType === 'not_found') {
          this.failedModels.set(candidate.id, Date.now());
        }
        // FASE 8.1: marca limite/credito esgotado para fallback inteligente
        const limitKind = detectLimitError(err);
        if (limitKind === 'credits' || limitKind === 'usage') {
          markLimited(candidate.provider, err.message, 30 * 60 * 1000);
        }
        attempts.push({ provider: candidate.provider, model: candidate.id, error: err.message, type: errType, retryable: errInfo.retryable, fatal: errInfo.fatal, userAction: errInfo.userAction });
        fallbackFrom = candidate.id;
        this.pushHistory({
          type: 'failure',
          provider: candidate.provider,
          model: candidate.id,
          error: err.message,
          errorType: errType,
          retryable: errInfo.retryable,
          fatal: errInfo.fatal,
          at: new Date().toISOString()
        });
        eventBus.emitEvent('ai:provider_failed', { provider: candidate.provider, model: candidate.id, error: err.message, errorType: errType, retryable: errInfo.retryable, fatal: errInfo.fatal });
      }
    }

    this.lastError = { attempts, at: new Date().toISOString() };
    this.lastCall = { provider: null, model: null, attempts, at: this.lastError.at };
    eventBus.emitEvent('ai:all_providers_failed', { attempts });
    // Check for partial results from any attempt
    for (const attempt of attempts) {
      const requestId = `req_${attempt.provider}_${attempt.model}_${Date.now()}`;
      const partial = this.partialResults.get(requestId);
      if (partial) {
        eventBus.emitEvent('ai:partial_result', { provider: attempt.provider, model: attempt.model, text: partial.text.slice(0, 500) });
        return partial.text; // Return partial result instead of throwing
      }
    }
    throw new Error(`Todos os provedores de IA falharam: ${attempts.map(a => `${a.provider}/${a.model}: ${a.error}`).join(' | ')}`);
  }

  /** Recupera resultado parcial salvo para uma requisição. */
  getPartialResult(requestId) {
    return this.partialResults.get(requestId) || null;
  }

  /** Limpa resultados parciais antigos. */
  cleanupPartialResults(maxAgeMs = 10 * 60 * 1000) {
    const now = Date.now();
    for (const [key, value] of this.partialResults.entries()) {
      // We don't store timestamp in value, so we clean all if needed
      // In practice, partialResults are small and short-lived
    }
    if (this.partialResults.size > 50) {
      const keys = [...this.partialResults.keys()].slice(0, -25);
      for (const key of keys) this.partialResults.delete(key);
    }
  }

  async _callWithRetry(providerId, model, prompt, systemPrompt, temperature, signal, maxTokens = 4096) {
    let lastErr;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this.callProvider(providerId, model, prompt, systemPrompt, temperature, signal, maxTokens);
      } catch (err) {
        lastErr = err;
        if (!isRetryable(err) || attempt === this.maxRetries) throw err;
        const backoff = Math.min(this.retryBaseMs * Math.pow(2, attempt), this.retryMaxMs);
        await sleep(backoff + Math.floor(Math.random() * 500));
      }
    }
    throw lastErr;
  }

  async generateJson({ prompt, systemPrompt = '', temperature = 0.1, mode = 'AUTO', preferredModel = 'auto', taskHint = '', signal = null, schemaHint = '', maxTokens = 4096 }) {
    const jsonSystem = [
      systemPrompt,
      'Responda APENAS com JSON válido, sem markdown, sem texto fora do JSON.',
      schemaHint ? `Esquema esperado:\n${schemaHint}` : ''
    ].filter(Boolean).join('\n\n');
    const raw = await this.generateText({ prompt, systemPrompt: jsonSystem, temperature, mode, preferredModel, taskHint, signal, maxTokens });
    // strip markdown fences if any
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return { ok: true, data: JSON.parse(cleaned), raw };
    } catch (err) {
      return { ok: false, error: `Resposta não é JSON válido: ${err.message}`, raw };
    }
  }

  async classifyIntent(text) {
    // Rule-based classification is in command_interpreter; this is AI-assisted refinement.
    const schema = `{"intent": "create_code|edit_code|fix_errors|game_dev|create_map|create_ui|run_tests|review_project|publish|question|chat", "confidence": 0..1, "mode": "FAST|SMART|PRO|ULTRA|AUTONOMOUS|GAME_DEV|MULTI_AGENT", "rationale": "string"}`;
    const r = await this.generateJson({
      prompt: `Classifique a intenção do comando do usuário e escolha o melhor modo.\nComando: ${String(text).slice(0, 4000)}`,
      systemPrompt: 'Você é um classificador de intenções para um agente de desenvolvimento. Responda apenas JSON.',
      temperature: 0,
      mode: 'FAST',
      taskHint: 'classificação de intenção',
      schemaHint: schema
    });
    if (!r.ok) return null;
    return r.data;
  }

  async generateImage({ prompt, size = '1024x1024' }) {
    if (!this.isConfigured('openai')) {
      return { success: false, reason: 'OpenAI API Key necessária para geração de imagens via DALL-E 3.' };
    }
    const res = await this._fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${this.getKey('openai')}` },
      body: JSON.stringify({ model: 'dall-e-3', prompt, n: 1, size })
    }, null);
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`DALL-E 3 Erro (${res.status}): ${err.slice(0, 200)}`);
    }
    const data = await res.json();
    this.recordUsage('openai', 'dall-e-3', Math.ceil(prompt.length / 4), 250);
    return { success: true, url: data.data?.[0]?.url, revisedPrompt: data.data?.[0]?.revised_prompt };
  }
}

export const aiConnector = new AiConnector();
export { PROVIDER_DEFS, PRICE_TABLE };
