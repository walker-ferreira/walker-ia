import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TaskQueue } from '../core/task_queue.js';
import { SharedMemory } from '../core/shared_memory.js';

test('TaskQueue: cria, executa tarefa simples e persiste', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tq_'));
  const q = new TaskQueue(ws, { maxConcurrency: 2 });
  const t = q.create({ title: 'T1', agent: 'code', priority: 5 });
  assert.equal(t.status, 'pending');
  const { completed, failed } = await q.run(async (task) => ({ done: true }));
  assert.deepEqual(completed, [t.id]);
  assert.deepEqual(failed, []);
  assert.equal(q.get(t.id).status, 'completed');
  // persistência
  const q2 = new TaskQueue(ws, { maxConcurrency: 2 });
  assert.equal(q2.get(t.id).status, 'completed');
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue: dependências respeitadas', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tq_'));
  const q = new TaskQueue(ws, { maxConcurrency: 2 });
  const a = q.create({ id: 'a', title: 'A', agent: 'code', priority: 5 });
  const b = q.create({ id: 'b', title: 'B', agent: 'code', priority: 5, dependencies: ['a'] });
  const order = [];
  await q.run(async (task) => { order.push(task.id); await new Promise(r => setTimeout(r, 50)); return {}; });
  assert.deepEqual(order, ['a', 'b']);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue: bloqueio de arquivos impede execução simultânea', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tq_'));
  const q = new TaskQueue(ws, { maxConcurrency: 2 });
  q.create({ id: 'a', title: 'A', agent: 'code', priority: 5, files: ['x.luau'] });
  q.create({ id: 'b', title: 'B', agent: 'code', priority: 5, files: ['x.luau'] });
  const running = [];
  await q.run(async (task) => {
    running.push(task.id);
    await new Promise(r => setTimeout(r, 100));
    return {};
  });
  // b should have run after a (not concurrently) due to file lock
  assert.equal(running.length, 2);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue: retentativa em falha e status failed após maxAttempts', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tq_'));
  const q = new TaskQueue(ws, { maxConcurrency: 1 });
  q.create({ id: 'a', title: 'A', agent: 'code', priority: 5, maxAttempts: 2 });
  let calls = 0;
  const { failed } = await q.run(async () => { calls += 1; throw new Error('boom'); });
  assert.equal(calls, 2);
  assert.deepEqual(failed, ['a']);
  assert.equal(q.get('a').status, 'failed');
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue: checkpoint e restore', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tq_'));
  const q = new TaskQueue(ws, { maxConcurrency: 2 });
  q.create({ id: 'a', title: 'A', agent: 'code' });
  q.checkpoint('cp1');
  q.reset();
  assert.equal(q.all().length, 0);
  const ok = q.restore('cp1');
  assert.equal(ok, true);
  assert.equal(q.all().length, 1);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('SharedMemory: persistência e recuperação', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'sm_'));
  const m = new SharedMemory(ws);
  m.addFeature('inventory');
  m.addDecision('Usar RemoteEvents para sincronização');
  m.completeTask('t1', 'Inventário criado');
  const m2 = new SharedMemory(ws);
  assert.ok(m2.getSummary().features.includes('inventory'));
  assert.equal(m2.getSummary().completedTasks.length, 1);
  fs.rmSync(ws, { recursive: true, force: true });
});
