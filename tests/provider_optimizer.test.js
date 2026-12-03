import { test } from 'node:test';
import assert from 'node:assert';
import { modelRouter, INTELLIGENCE_MODES, MODEL_CATALOG } from '../core/model_router.js';
import {
  registerOpenAICompatible, listCustomProviders, isFreeProvider,
  markLimited, isLimited, detectLimitError, selectBestProvider
} from '../core/provider_optimizer.js';

test('AUTO FREE mode existe', () => {
  assert.ok(INTELLIGENCE_MODES.AUTOFREE);
});

test('modelos gratuitos tem flag free', () => {
  const free = MODEL_CATALOG.filter(m => m.free === true);
  assert.ok(free.length >= 5, 'ao menos 5 modelos free');
  assert.ok(free.every(m => ['freellm','groq','openrouter','cerebras','nvidia','ollama'].includes(m.provider)));
});

test('selectCandidates AUTOFREE retorna so gratuitos', () => {
  const status = { groq: { configured: true }, openai: { configured: true }, freellm: { configured: true } };
  const r = modelRouter.selectCandidates({ mode: 'AUTOFREE', taskHint: 'x', providerStatus: status });
  assert.equal(r.resolvedMode, 'AUTOFREE');
  assert.ok(r.candidates.every(c => c.free === true), 'todos free');
  assert.ok(!r.candidates.some(c => c.provider === 'openai'), 'openai (pago) excluido');
});

test('registerOpenAICompatible registra provedor', () => {
  const r = registerOpenAICompatible({ id: 'testep', label: 'Teste', baseUrl: 'https://exemplo.com/v1', apiKey: 'k', model: 'm' });
  assert.equal(r.ok, true);
  assert.ok(listCustomProviders().some(p => p.id === 'testep'));
});

test('isFreeProvider correto', () => {
  assert.equal(isFreeProvider('groq'), true);
  assert.equal(isFreeProvider('openai'), false);
});

test('markLimited + isLimited', () => {
  markLimited('nvidia', 'credits exhausted', 60000);
  assert.equal(isLimited('nvidia'), true);
});

test('detectLimitError identifica tipos', () => {
  assert.equal(detectLimitError(new Error('insufficient_quota')), 'credits');
  assert.equal(detectLimitError(new Error('429 too many requests')), 'rate');
  assert.equal(detectLimitError(new Error('exceeded daily usage limit')), 'usage');
  assert.equal(detectLimitError(new Error('outro erro')), null);
});

test('selectBestProvider respeita freeOnly e limites', () => {
  markLimited('groq', 'rate', 60000);
  const status = { groq: { configured: true, defaultModel: 'g', latencyMs: 100 }, freellm: { configured: true, defaultModel: 'f', latencyMs: 500 }, openai: { configured: true, defaultModel: 'o', latencyMs: 50 } };
  const best = selectBestProvider(status, { freeOnly: true, vramUsableMB: 4000 });
  assert.ok(best, 'retorna algum');
  assert.notEqual(best.provider, 'openai', 'pago excluido em freeOnly');
  assert.notEqual(best.provider, 'groq', 'limitado excluido');
});