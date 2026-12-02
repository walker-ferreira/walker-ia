import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentPool, isRetryableProviderError } from '../core/agent_pool.js';

test('AgentPool: distribui por especialidade e menor carga', () => {
  const pool = new AgentPool({
    agents: [
      { name: 'coder', provider: 'openai', skills: ['code'], capacity: 1 },
      { name: 'reviewer', provider: 'gemini', skills: ['review'], capacity: 1 }
    ]
  });
  const { assignments, unassigned } = pool.distribute([
    { id: 't1', skill: 'code', priority: 5 },
    { id: 't2', skill: 'review', priority: 9 }
  ]);
  assert.equal(unassigned.length, 0);
  assert.equal(assignments.find(a => a.taskId === 't1').agent, 'coder');
  assert.equal(assignments.find(a => a.taskId === 't2').agent, 'reviewer');
});

test('AgentPool: sem agente disponível devolve unassigned (sem inventar)', () => {
  const pool = new AgentPool({ agents: [{ name: 'a', configured: false }] });
  const { assignments, unassigned } = pool.distribute([{ id: 't1' }]);
  assert.equal(assignments.length, 0);
  assert.equal(unassigned[0].taskId, 't1');
});

test('AgentPool: failover troca de provedor em erro recuperável preservando contexto', async () => {
  const pool = new AgentPool();
  const context = { prompt: 'mesmo prompt', history: ['a'] };
  const seen = [];
  const result = await pool.runWithFailover({
    providers: [{ name: 'openai' }, { name: 'gemini' }],
    context,
    run: async (provider, ctx) => {
      seen.push({ provider: provider.name, prompt: ctx.prompt, previous: ctx.previousError?.message || null });
      if (provider.name === 'openai') throw new Error('429 rate limit');
      return 'resposta';
    }
  });
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'gemini');
  assert.equal(result.failovers, 1);
  assert.equal(seen[0].prompt, 'mesmo prompt');
  assert.equal(seen[1].prompt, 'mesmo prompt');
  assert.match(seen[1].previous, /429/);
});

test('AgentPool: erro determinístico não queima outros provedores', async () => {
  const pool = new AgentPool();
  let calls = 0;
  const result = await pool.runWithFailover({
    providers: [{ name: 'a' }, { name: 'b' }],
    run: async () => { calls += 1; throw new Error('prompt inválido'); }
  });
  assert.equal(result.ok, false);
  assert.equal(calls, 1);
  assert.equal(result.stoppedEarly, true);
});

test('AgentPool: todos falham retorna erro real (sem sucesso fake)', async () => {
  const pool = new AgentPool();
  const result = await pool.runWithFailover({
    providers: [{ name: 'a' }, { name: 'b' }],
    run: async () => { throw new Error('503 server error'); }
  });
  assert.equal(result.ok, false);
  assert.equal(result.exhausted, true);
  assert.equal(result.attempts.length, 2);
});

test('AgentPool: revisão cruzada exige produtor != revisor', async () => {
  const pool = new AgentPool();
  await assert.rejects(
    () => pool.crossReview({ producer: 'a', reviewer: 'a', content: 'x', reviewFn: async () => ({ approved: true }) }),
    /diferentes/i
  );
});

test('AgentPool: revisão cruzada corrige e aprova dentro do limite', async () => {
  const pool = new AgentPool();
  let rounds = 0;
  const result = await pool.crossReview({
    producer: 'fixer',
    reviewer: 'reviewer',
    content: 'v1',
    reviewFn: async ({ content }) => {
      rounds += 1;
      return { approved: content.startsWith('v2'), feedback: content.startsWith('v2') ? '' : 'faltou tratamento de erro' };
    },
    fixFn: async ({ feedback }) => `v2:${feedback}`,
    maxRounds: 3
  });
  assert.equal(result.approved, true);
  assert.equal(result.rounds, 2);
  assert.equal(rounds, 2);
});

test('AgentPool: revisão cruzada não ultrapassa maxRounds', async () => {
  const pool = new AgentPool();
  const result = await pool.crossReview({
    producer: 'fixer',
    reviewer: 'reviewer',
    content: 'x',
    reviewFn: async () => ({ approved: false, feedback: 'nunca' }),
    fixFn: async ({ content }) => `${content}+`,
    maxRounds: 2
  });
  assert.equal(result.approved, false);
  assert.equal(result.rounds, 2);
});

test('isRetryableProviderError classifica corretamente', () => {
  assert.equal(isRetryableProviderError(new Error('429 Too Many Requests')), true);
  assert.equal(isRetryableProviderError(new Error('502 bad gateway')), true);
  assert.equal(isRetryableProviderError(new Error('sintaxe inválida no prompt')), false);
});
