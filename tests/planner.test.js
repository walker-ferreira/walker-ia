import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, validatePlan } from '../core/planner.js';

const validPlan = {
  objective: 'Criar sistema de combate',
  tasks: [
    { id: 't1', title: 'Criar CombatService', description: 'Servidor', dependencies: [], files: ['src/server/CombatService.server.luau'], tools: ['node'], model: 'auto', acceptanceCriteria: ['arquivo criado'], expectedResult: 'ok' }
  ],
  files: ['src/server/CombatService.server.luau'],
  tools: ['node'],
  models: ['auto'],
  completionCriteria: ['arquivo existe'],
  expectedResults: ['serviço criado']
};

test('validatePlan aceita plano válido', () => {
  const v = validatePlan(validPlan);
  assert.equal(v.valid, true);
  assert.equal(v.errors.length, 0);
  assert.ok(v.normalized);
  assert.equal(v.normalized.tasks[0].id, 't1');
});

test('validatePlan rejeita plano sem objective', () => {
  const v = validatePlan({ ...validPlan, objective: '' });
  assert.equal(v.valid, false);
  assert.ok(v.errors.some(e => /objective/i.test(e)));
});

test('validatePlan rejeita dependência inexistente', () => {
  const p = JSON.parse(JSON.stringify(validPlan));
  p.tasks[0].dependencies = ['t999'];
  const v = validatePlan(p);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some(e => /Dependência/i.test(e)));
});

test('validatePlan rejeita caminho inseguro', () => {
  const p = JSON.parse(JSON.stringify(validPlan));
  p.files = ['../fora.txt'];
  p.tasks[0].files = ['../fora.txt'];
  const v = validatePlan(p);
  assert.equal(v.valid, false);
  assert.ok(v.errors.some(e => /inseguro/i.test(e)));
});

test('validatePlan rejeita array de tasks vazio', () => {
  const v = validatePlan({ ...validPlan, tasks: [] });
  assert.equal(v.valid, false);
});

test('buildPlan gera plano com IA mockada', async () => {
  const ai = {
    generateJson: async () => ({ ok: true, data: validPlan, raw: JSON.stringify(validPlan) }),
    lastProviderUsed: 'gemini',
    lastModelUsed: 'gemini-flash-latest'
  };
  const intent = { intent: 'game_dev', mode: 'GAME_DEV', confidence: 0.9 };
  const res = await buildPlan({ command: 'Crie combate', intent, contextFiles: [], availableTools: [], ai });
  assert.ok(res.plan);
  assert.equal(res.plan.objective, validPlan.objective);
  assert.equal(res.source, 'ai');
  assert.equal(res.provider, 'gemini');
});

test('buildPlan retenta e falha se plano inválido nas duas tentativas', async () => {
  let calls = 0;
  const ai = {
    generateJson: async () => {
      calls += 1;
      return { ok: true, data: { objective: '', tasks: [] }, raw: '{}' };
    },
    lastProviderUsed: 'openai',
    lastModelUsed: 'gpt-4o'
  };
  const intent = { intent: 'create_code', mode: 'PRO', confidence: 0.8 };
  await assert.rejects(() => buildPlan({ command: 'x', intent, contextFiles: [], availableTools: [], ai }), /inválido/);
  assert.equal(calls, 2);
});

test('buildPlan falha se generateJson retorna erro', async () => {
  const ai = {
    generateJson: async () => ({ ok: false, error: 'sem conexão', raw: '' }),
    lastProviderUsed: null,
    lastModelUsed: null
  };
  const intent = { intent: 'create_code', mode: 'PRO', confidence: 0.8 };
  await assert.rejects(() => buildPlan({ command: 'x', intent, contextFiles: [], availableTools: [], ai }), /Falha ao gerar plano/);
});

test('buildPlan lança se ai ausente', async () => {
  await assert.rejects(() => buildPlan({ command: 'x', intent: { intent: 'create_code', mode: 'PRO', confidence: 0.8 }, contextFiles: [], availableTools: [], ai: null }), /indisponível/);
});
