/**
 * Provider Independence & Budget (Fase 4.6+)
 *
 * Detecta modelos gratuitos disponíveis, provedores indisponíveis e
 * limites atingidos. Distribui tarefas conforme capacidade, custo e
 * disponibilidade. Integra Ollama local. Nunca faz cobranças não
 * autorizadas — respeita limites configuráveis de tokens e orçamento.
 */
import { aiConnector, PROVIDER_DEFS } from '../connectors/ai_connector.js';
import { auditLogger } from './audit_logger.js';
import { markLimited, isLimited, detectLimitError, getLimitState, isFreeProvider } from './provider_optimizer.js';

// Modelos conhecidamente gratuitos (sem custo por token) - expanded
const FREE_MODELS = new Set([
  'free-ai', 'gemini-flash-latest', 'gemini-3.8-flash', 'gemini-2.5-flash', 'llama-3.1-8b-instant',
  'llama3.2', 'mixtral-8x7b-32768', 'openrouter/auto', 'llama-3.3-70b-versatile',
  'llama-3.3-70b', 'meta/llama-3.3-70b-instruct', 'qwen2.5-coder'
]);

// Provider-level free status
const FREE_PROVIDERS = new Set(['freellm', 'groq', 'openrouter', 'cerebras', 'nvidia', 'ollama']);

export class ProviderManager {
  constructor() {
    // Limites configuráveis (podem ser sobrescritos por env/UI)
    this.budget = {
      maxTokensPerSession: Number(process.env.WALKER_MAX_TOKENS) || 1_000_000,
      maxCostUsd: Number(process.env.WALKER_MAX_COST_USD) || 5.0,
      maxRequestsPerMinute: Number(process.env.WALKER_MAX_RPM) || 60
    };
    this.requestTimestamps = [];
    
    // Provider capabilities cache
    this.capabilitiesCache = new Map();
    this.capabilitiesCacheTTL = 5 * 60 * 1000; // 5 minutes
  }

  /** Detecta provedores disponíveis e seu estado. */
  detectProviders() {
    const status = aiConnector.getProviderStatus();
    const result = {};
    for (const [id, p] of Object.entries(status)) {
      const health = aiConnector.health[id];
      const circuitOpen = aiConnector.isCircuitOpen(id);
      const limitState = getLimitState(id);
      
      result[id] = {
        configured: p.configured,
        available: p.configured && !circuitOpen && health?.ok !== false && !limitState?.limited,
        circuitOpen,
        rateLimited: health?.error ? /429|quota|rate/i.test(health.error) : false,
        limited: limitState?.limited || false,
        limitReason: limitState?.reason || null,
        latencyMs: health?.latencyMs || null,
        defaultModel: p.defaultModel,
        isFree: FREE_PROVIDERS.has(id) || FREE_MODELS.has(p.defaultModel),
        lastError: health?.error || null,
        models: health?.models || [],
        modelsCheckedAt: health?.modelsCheckedAt || null,
        knownLimit: this._getKnownLimit(id)
      };
    }
    return result;
  }

  _getKnownLimit(providerId) {
    const KNOWN_LIMITS = {
      groq: 'Free tier: ~14.4k req/dia (varia por modelo)',
      openrouter: 'Free tier: modelos :free com limite diário',
      cerebras: 'Free tier: 1M tokens/dia',
      nvidia: 'Free tier: 40 req/min (credits)',
      freellm: 'Gratuito (APIsFreeLLM)',
      ollama: 'Local ilimitado (usa RAM/VRAM)'
    };
    return KNOWN_LIMITS[providerId] || 'Pago (por token)';
  }

  /** Detecta modelos gratuitos disponíveis. */
  detectFreeModels() {
    const status = aiConnector.getProviderStatus();
    const free = [];
    for (const [id, p] of Object.entries(status)) {
      if (!p.configured) continue;
      const isFree = FREE_PROVIDERS.has(id) || FREE_MODELS.has(p.defaultModel);
      if (isFree) {
        const health = aiConnector.health[id];
        const circuitOpen = aiConnector.isCircuitOpen(id);
        const limitState = getLimitState(id);
        if (health?.ok !== false && !circuitOpen && !limitState?.limited) {
          free.push({ provider: id, model: p.defaultModel, isFree: true });
        }
      }
    }
    return free;
  }

  /** Verifica se Ollama local está disponível com hardware check. */
  async detectOllama() {
    const configured = aiConnector.isConfigured('ollama');
    if (!configured) return { available: false, reason: 'Ollama não configurado.' };
    
    // Check hardware before testing
    const { hardware } = await import('./hardware.js');
    const hw = hardware.detectHardware();
    const vramMB = hw.gpu?.vramMB || 0;
    
    if (vramMB > 0 && vramMB < 2048) {
      return { available: false, reason: `VRAM insuficiente para Ollama (${vramMB}MB < 2048MB mínimo).` };
    }
    
    const result = await aiConnector.testProvider('ollama');
    return { 
      available: result.ok, 
      model: result.model || 'llama3.2', 
      latencyMs: result.latencyMs, 
      error: result.error,
      hardware: { vramMB, ramGB: hw.ram?.totalGB || 0 }
    };
  }

  /** Verifica limites de orçamento antes de uma chamada. */
  checkBudget() {
    const usage = aiConnector.usage;
    if (usage.totalTokens >= this.budget.maxTokensPerSession) {
      return { allowed: false, reason: `Limite de tokens atingido (${usage.totalTokens}/${this.budget.maxTokensPerSession}).` };
    }
    if (usage.totalCostUsd >= this.budget.maxCostUsd) {
      return { allowed: false, reason: `Orçamento USD atingido ($${usage.totalCostUsd.toFixed(4)}/$${this.budget.maxCostUsd}).` };
    }
    // Rate limit por minuto
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(t => now - t < 60_000);
    if (this.requestTimestamps.length >= this.budget.maxRequestsPerMinute) {
      return { allowed: false, reason: `Rate limit atingido (${this.requestTimestamps.length}/${this.budget.maxRequestsPerMinute} rpm).` };
    }
    return { allowed: true };
  }

  recordRequest() {
    this.requestTimestamps.push(Date.now());
  }

  /**
   * Seleciona o melhor provedor para uma tarefa considerando
   * capacidade, custo e disponibilidade. Prioriza gratuitos e locais.
   */
  selectProvider(preferFree = true, options = {}) {
    const { taskHint, mode, vramUsableMB = 0 } = options;
    const providers = this.detectProviders();
    const candidates = [];
    
    for (const [id, p] of Object.entries(providers)) {
      if (!p.available) continue;
      
      let score = 50;
      if (p.isFree) score += preferFree ? 40 : 20;
      if (id === 'ollama') score += 30; // local é sempre preferível
      if (p.latencyMs) score += Math.max(0, 30 - p.latencyMs / 200);
      if (p.rateLimited) score -= 50;
      if (p.limited) score -= 100;
      
      // Task-specific scoring
      if (taskHint) {
        const specialties = this._getModelSpecialties(p.defaultModel);
        if (specialties.includes(taskHint)) score += 25;
      }
      
      candidates.push({ 
        provider: id, 
        model: p.defaultModel, 
        score, 
        isFree: p.isFree,
        latencyMs: p.latencyMs,
        limited: p.limited
      });
    }
    
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0] || null;
    
    auditLogger.log('PROVIDER_MGR', 'select', 'info', { 
      best: best ? `${best.provider}/${best.model}` : null, 
      candidates: candidates.length,
      preferFree,
      mode 
    });
    
    return best;
  }

  _getModelSpecialties(modelId) {
    // Map common models to specialties
    const specialtyMap = {
      'gpt-4o': ['code', 'gamedev', 'ui', 'planning', 'security'],
      'gpt-4o-mini': ['fast', 'code', 'research'],
      'gemini-flash-latest': ['fast', 'code', 'gamedev', 'research'],
      'gemini-3.8-flash': ['fast', 'code', 'research'],
      'claude-sonnet-4-6': ['code', 'ui', 'security', 'reasoning'],
      'deepseek-chat': ['code', 'reasoning', 'research'],
      'deepseek-reasoner': ['reasoning', 'security', 'planning'],
      'llama-3.3-70b-versatile': ['fast', 'code', 'research'],
      'llama-3.1-8b-instant': ['fast', 'research'],
      'qwen2.5-coder': ['code', 'gamedev'],
      'llama3.2': ['fast', 'code', 'research']
    };
    return specialtyMap[modelId] || ['code'];
  }

  setBudget({ maxTokensPerSession, maxCostUsd, maxRequestsPerMinute }) {
    if (maxTokensPerSession != null) this.budget.maxTokensPerSession = Number(maxTokensPerSession);
    if (maxCostUsd != null) this.budget.maxCostUsd = Number(maxCostUsd);
    if (maxRequestsPerMinute != null) this.budget.maxRequestsPerMinute = Number(maxRequestsPerMinute);
    auditLogger.log('PROVIDER_MGR', 'budget_updated', 'info', { ...this.budget });
    return this.budget;
  }

  /** Get detailed provider capabilities including model list */
  async getProviderCapabilities(providerId) {
    const cached = this.capabilitiesCache.get(providerId);
    if (cached && Date.now() - cached.timestamp < this.capabilitiesCacheTTL) {
      return cached.data;
    }
    
    if (!aiConnector.isConfigured(providerId)) {
      return { ok: false, reason: 'Provider not configured' };
    }
    
    try {
      const modelsResult = await aiConnector.listModels(providerId);
      const testResult = await aiConnector.testProvider(providerId);
      
      const capabilities = {
        ok: true,
        provider: providerId,
        models: modelsResult.models || [],
        defaultModel: aiConnector.getDefaultModel(providerId),
        testLatencyMs: testResult.latencyMs,
        testOk: testResult.ok,
        isFree: FREE_PROVIDERS.has(providerId),
        checkedAt: new Date().toISOString()
      };
      
      this.capabilitiesCache.set(providerId, { data: capabilities, timestamp: Date.now() });
      return capabilities;
    } catch (err) {
      return { ok: false, provider: providerId, error: err.message };
    }
  }

  /** Get all provider capabilities */
  async getAllProviderCapabilities() {
    const results = {};
    for (const id of Object.keys(PROVIDER_DEFS)) {
      results[id] = await this.getProviderCapabilities(id);
    }
    return results;
  }
}

export const providerManager = new ProviderManager();
export { FREE_MODELS, FREE_PROVIDERS };
export default providerManager;