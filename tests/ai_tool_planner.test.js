import { test } from 'node:test';
import assert from 'node:assert';
import { planTools } from '../core/ai_tool_planner.js';

// Fake AI que sempre falha o generateJson -> força fallback keyword
const fakeAIFail = { generateJson: async () => ({ ok: false, error: 'no ai' }) };

test('fallback keyword detecta model3d', async () => {
  const plan = await planTools(fakeAIFail, 'crie um modelo 3d esfera');
  assert.equal(plan.source, 'keyword');
  assert.equal(plan.needsTools, true);
  assert.equal(plan.steps[0].tool, 'model3d');
});

test('fallback keyword sem intent => needsTools false', async () => {
  const plan = await planTools(fakeAIFail, 'qual a capital do Brasil?');
  assert.equal(plan.needsTools, false);
  assert.equal(plan.steps.length, 0);
});

test('AI path válido é respeitado (sem keyword)', async () => {
  const fakeAIOk = { generateJson: async () => ({ ok: true, data: { needsTools: true, steps: [{ tool: 'tts', args: { text: 'oi' } }], finalAnswer: 'ok' } }) };
  const plan = await planTools(fakeAIOk, 'ajude com uma tarefa complexa');
  assert.equal(plan.source, 'ai');
  assert.equal(plan.steps[0].tool, 'tts');
  assert.equal(plan.finalAnswer, 'ok');
});

test('keyword tem prioridade (instantaneo)', async () => {
  const fakeAIOk = { generateJson: async () => ({ ok: true, data: { needsTools: true, steps: [], finalAnswer: 'x' } }) };
  const plan = await planTools(fakeAIOk, 'fale oi');
  assert.equal(plan.source, 'keyword');
  assert.equal(plan.steps[0].tool, 'tts');
});