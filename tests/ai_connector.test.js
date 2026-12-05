import test from 'node:test';
import assert from 'node:assert/strict';
import { aiConnector } from '../connectors/ai_connector.js';
import { MODEL_CATALOG } from '../core/model_router.js';
import { modelRouter } from '../core/model_router.js';

const ORIG_FETCH = globalThis.fetch;

// FASE 5.0: cache de IA usa disco e prompts compartilhados; desativa neste
// arquivo (que mocka fetch) para garantir isolamento determinístico.
aiConnector.cacheEnabled = false;

function mockFetch(handler) {
  globalThis.fetch = async (url, options = {}) => handler(String(url), options);
}

test.afterEach(() => {
  globalThis.fetch = ORIG_FETCH;
  aiConnector.setApiKey('openai', '');
  aiConnector.setApiKey('gemini', '');
  aiConnector.setApiKey('anthropic', '');
  aiConnector.failedModels.clear();
  aiConnector.circuits = {};
  aiConnector.lastFallback = null;
  // Reset model_router circuit breakers
  modelRouter.circuitBreakers.clear();
});

test('generateText lança erro claro quando todos os provedores falham', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({ error: { message: 'server error' } }), { status: 500 }));
  await assert.rejects(() => aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' }), /Todos os provedores de IA falharam/);
});

test('OpenAI-compatível: parseia resposta e usage', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async (url) => {
    assert.match(url, /chat\/completions/);
    return new Response(JSON.stringify({
      model: 'gpt-4o-mini',
      choices: [{ message: { content: 'resposta openai' } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const out = await aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  assert.equal(out, 'resposta openai');
  assert.equal(aiConnector.lastProviderUsed, 'openai');
  assert.equal(aiConnector.lastModelUsed, 'gpt-4o-mini');
  assert.equal(aiConnector.getUsageStats().promptTokens, 10);
  assert.equal(aiConnector.getUsageStats().completionTokens, 5);
});

test('Gemini: parseia resposta e usageMetadata', async () => {
  aiConnector.setApiKey('gemini', 'gem-key');
  mockFetch(async (url) => {
    assert.match(url, /generateContent/);
    return new Response(JSON.stringify({
      modelVersion: 'gemini-flash-latest',
      candidates: [{ content: { parts: [{ text: 'resposta gemini' }] } }],
      usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3 }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const out = await aiConnector.generateText({ prompt: 'oi', preferredModel: 'gemini-flash-latest', mode: 'FAST' });
  assert.equal(out, 'resposta gemini');
  assert.equal(aiConnector.lastProviderUsed, 'gemini');
});

test('Anthropic: parseia resposta e usage', async () => {
  aiConnector.setApiKey('anthropic', 'ant-key');
  mockFetch(async (url) => {
    assert.match(url, /\/messages/);
    return new Response(JSON.stringify({
      model: 'claude-sonnet-4-6',
      content: [{ type: 'text', text: 'resposta anthropic' }],
      usage: { input_tokens: 12, output_tokens: 4 }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const out = await aiConnector.generateText({ prompt: 'oi', preferredModel: 'claude-sonnet-4-6', mode: 'FAST' });
  assert.equal(out, 'resposta anthropic');
  assert.equal(aiConnector.lastProviderUsed, 'anthropic');
});

test('Credenciais inválidas (401) não caem em heurística e lançam erro', async () => {
  aiConnector.setApiKey('openai', 'sk-bad');
  mockFetch(async () => new Response(JSON.stringify({ error: { message: 'Incorrect API key' } }), { status: 401 }));
  await assert.rejects(() => aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' }), /401|Incorrect API key|Todos os provedores/);
  const stats = aiConnector.getUsageStats();
  // lastModelUsed não deve ser heurístico
  assert.notEqual(stats.lastModelUsed, 'walker-local-heuristic');
});

test('Fallback: 429 no primeiro provedor tenta o segundo', async () => {
  aiConnector.setApiKey('openai', 'sk-a');
  aiConnector.setApiKey('gemini', 'gem-b');
  let calls = 0;
  mockFetch(async (url) => {
    calls += 1;
    if (url.includes('openai.com')) {
      return new Response(JSON.stringify({ error: { message: 'rate limit' } }), { status: 429 });
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'fallback gemini' }] } }],
      usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  const out = await aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  assert.equal(out, 'fallback gemini');
  assert.equal(aiConnector.lastProviderUsed, 'gemini');
  assert.equal(aiConnector.lastFallback.from, 'gpt-4o-mini');
});

test('Resposta vazia lança erro', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({
    choices: [{ message: { content: '' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  await assert.rejects(() => aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' }), /vazia|Todos os provedores/);
});

test('Modelo indisponível (404) lança erro sem heurística', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({ error: { message: 'model not found' } }), { status: 404 }));
  await assert.rejects(() => aiConnector.generateText({ prompt: 'oi', preferredModel: 'gpt-4o-mini', mode: 'FAST' }), /404|not found|Todos os provedores/);
});

test('generateJson parseia JSON e remove cercas markdown', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({
    choices: [{ message: { content: '```json\n{"ok": true, "n": 2}\n```' } }],
    usage: { prompt_tokens: 5, completion_tokens: 5 }
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r = await aiConnector.generateJson({ prompt: 'x', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  assert.equal(r.ok, true);
  assert.equal(r.data.ok, true);
  assert.equal(r.data.n, 2);
});

test('generateJson retorna ok:false para resposta não-JSON', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({
    choices: [{ message: { content: 'não é json' } }],
    usage: { prompt_tokens: 5, completion_tokens: 5 }
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  const r = await aiConnector.generateJson({ prompt: 'x', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  assert.equal(r.ok, false);
});

test('testProvider retorna ok:false para provedor não configurado', async () => {
  aiConnector.setApiKey('deepseek', '');
  const r = await aiConnector.testProvider('deepseek');
  assert.equal(r.ok, false);
  assert.match(r.error, /Não configurado/);
});

test('listModels retorna ok:false para provedor não configurado', async () => {
  aiConnector.setApiKey('groq', '');
  const r = await aiConnector.listModels('groq');
  assert.equal(r.ok, false);
});

test('callHistory registra sucesso e falha', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({
    choices: [{ message: { content: 'ok' } }],
    usage: { prompt_tokens: 1, completion_tokens: 1 }
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  await aiConnector.generateText({ prompt: 'x', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  const hist = aiConnector.getCallHistory(10);
  assert.ok(hist.some(h => h.type === 'success'));
});

test('getProviderStatus expõe todos os provedores suportados', () => {
  const status = aiConnector.getProviderStatus();
  for (const id of ['openai', 'gemini', 'anthropic', 'deepseek', 'glm', 'groq', 'openrouter', 'freellm', 'custom']) {
    assert.ok(status[id], `provedor ${id} ausente`);
    assert.ok(typeof status[id].configured === 'boolean');
    assert.ok(typeof status[id].defaultModel === 'string');
  }
});

test('Nenhum modelo heurístico local no catálogo', () => {
  assert.ok(!MODEL_CATALOG.some(m => m.provider === 'local' || m.id.includes('heuristic')));
});

// ===== FASE 2: Circuit Breaker Tests =====

test('Circuit breaker abre após falhas consecutivas no model_router', () => {
  const router = modelRouter;
  
  // Simula falhas para abrir circuit no router
  for (let i = 0; i < 5; i++) {
    router._recordFailure('openai');
  }
  assert.ok(router.isCircuitOpen('openai'), 'Circuit deve estar aberto após 5 falhas');
  assert.ok(router.isHalfOpen('openai') === false, 'Não deve estar half-open');
});

test('Circuit breaker transição para half-open baseada em tempo', () => {
  const router = modelRouter;
  
  // Simula falhas para abrir circuit
  for (let i = 0; i < 5; i++) {
    router._recordFailure('openai');
  }
  assert.ok(router.isCircuitOpen('openai'), 'Circuit deve estar aberto');
  
  // Manipula nextRetry para passado para forçar half-open
  const state = router._getCircuitState('openai');
  state.nextRetry = Date.now() - 1000; // Tempo no passado
  
  // Agora isCircuitOpen deve retornar false e mudar para half-open
  const isOpen = router.isCircuitOpen('openai');
  assert.equal(isOpen, false, 'Circuit deve permitir requisição de teste');
  assert.ok(router.isHalfOpen('openai'), 'Deve estar half-open após timeout');
});

test('recordSuccess fecha circuit breaker', () => {
  const router = modelRouter;
  
  // Simula falhas para abrir circuit no router
  for (let i = 0; i < 5; i++) {
    router._recordFailure('openai');
  }
  assert.ok(router.isCircuitOpen('openai'), 'Circuit deve estar aberto após 5 falhas');
  
  // Registra sucessos para fechar
  for (let i = 0; i < 3; i++) {
    router._recordSuccess('openai');
  }
  assert.ok(!router.isCircuitOpen('openai'), 'Circuit deve fechar após 3 sucessos');
  assert.ok(router.isHalfOpen('openai') === false, 'Não deve estar half-open');
});

// ===== FASE 3: Structured Error Classification Tests =====

test('classifyError categoriza erro de rate limit como retryable', () => {
  const err = new Error('429 rate limit exceeded');
  const classified = aiConnector.classifyError(err);
  assert.equal(classified.type, 'rate_limit');
  assert.equal(classified.retryable, true);
  assert.equal(classified.fatal, false);
  assert.ok(classified.userAction !== null);
});

test('classifyError categoriza erro de auth como fatal', () => {
  const err = new Error('401 Invalid API key');
  const classified = aiConnector.classifyError(err);
  assert.equal(classified.type, 'auth');
  assert.equal(classified.retryable, false);
  assert.equal(classified.fatal, true);
  assert.ok(classified.userAction !== null);
});

test('classifyError categoriza erro de modelo não encontrado como fatal', () => {
  const err = new Error('404 model not found');
  const classified = aiConnector.classifyError(err);
  assert.equal(classified.type, 'not_found');
  assert.equal(classified.retryable, false);
  assert.equal(classified.fatal, true);
});

test('classifyError categoriza erro de rede como retryable', () => {
  const err = new Error('ECONNREFUSED connection refused');
  err.code = 'ECONNREFUSED';
  const classified = aiConnector.classifyError(err);
  assert.equal(classified.type, 'network');
  assert.equal(classified.retryable, true);
  assert.equal(classified.fatal, false);
});

test('classifyError categoriza timeout como retryable', () => {
  const err = new Error('timeout of 45000ms exceeded');
  const classified = aiConnector.classifyError(err);
  assert.equal(classified.type, 'timeout');
  assert.equal(classified.retryable, true);
  assert.equal(classified.fatal, false);
});

test('generateText inclui classified error info nos attempts/history', async () => {
  aiConnector.setApiKey('openai', 'sk-test');
  mockFetch(async () => new Response(JSON.stringify({ error: { message: '429 rate limit' } }), { status: 429 }));
  
  try {
    await aiConnector.generateText({ prompt: 'test', preferredModel: 'gpt-4o-mini', mode: 'FAST' });
  } catch (e) {
    // Espera falha
  }
  
  const history = aiConnector.getCallHistory(1);
  assert.ok(history.length > 0);
  const lastCall = history[history.length - 1];
  // Verifica que errorType, retryable, fatal estão no histórico
  assert.ok(lastCall.errorType !== undefined, 'errorType deve estar presente no histórico');
  assert.equal(lastCall.errorType, 'rate_limit');
  assert.ok(lastCall.retryable !== undefined, 'retryable deve estar presente');
  assert.equal(lastCall.retryable, true);
  assert.ok(lastCall.fatal !== undefined, 'fatal deve estar presente');
  assert.equal(lastCall.fatal, false);
});
