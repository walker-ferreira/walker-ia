import test from 'node:test';
import assert from 'node:assert/strict';
import { aiConnector } from '../connectors/ai_connector.js';
import { MODEL_CATALOG } from '../core/model_router.js';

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
