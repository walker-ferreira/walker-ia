import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TaskQueue } from '../core/task_queue.js';

function tmpWs() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tq_recover_'));
}

test('TaskQueue 4.4: tarefa running vira interrupted ao reiniciar', () => {
  const ws = tmpWs();
  const q1 = new TaskQueue(ws);
  q1.create({ id: 'a', title: 'A' });
  // Simula crash: estado salvo como running
  const file = path.join(ws, 'data', 'task_queue.json');
  const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
  raw.tasks[0].status = 'running';
  fs.writeFileSync(file, JSON.stringify(raw));

  const q2 = new TaskQueue(ws);
  assert.equal(q2.get('a').status, 'interrupted');
  assert.ok(q2.get('a').interruptedAt);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue 4.4: resumeInterrupted recoloca na fila e garante tentativa', () => {
  const ws = tmpWs();
  const q = new TaskQueue(ws);
  q.create({ id: 'a', title: 'A', maxAttempts: 1 });
  q.get('a').status = 'interrupted';
  q.get('a').attempts = 1;
  const resumed = q.resumeInterrupted();
  assert.deepEqual(resumed, ['a']);
  assert.equal(q.get('a').status, 'pending');
  assert.ok(q.get('a').maxAttempts > q.get('a').attempts);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue 4.4: tarefa retomada realmente executa no run()', async () => {
  const ws = tmpWs();
  const q1 = new TaskQueue(ws);
  q1.create({ id: 'a', title: 'A' });
  q1.get('a').status = 'running';
  q1._save();

  const q2 = new TaskQueue(ws);
  q2.resumeInterrupted();
  const { completed } = await q2.run(async () => ({ ok: true }));
  assert.deepEqual(completed, ['a']);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue 4.4: rollback restaura checkpoint e cria checkpoint de segurança', () => {
  const ws = tmpWs();
  const q = new TaskQueue(ws);
  q.create({ id: 'a', title: 'A' });
  q.checkpoint('cp');
  q.create({ id: 'b', title: 'B' });
  q.checkpoint('pre_existing');
  q.create({ id: 'c', title: 'C' });

  const result = q.rollback('pre_existing');
  assert.equal(result.success, true);
  assert.ok(result.safetyCheckpoint.startsWith('pre_rollback_'));
  assert.equal(q.get('c'), undefined);
  assert.ok(q.get('b'));
  const names = q.listCheckpoints().map(c => c.name);
  assert.ok(names.includes('pre_existing'));
  assert.ok(names.includes(result.safetyCheckpoint));
  fs.rmSync(ws, { recursive: true, force: true });
});

test('TaskQueue 4.4: rollback inexistente não altera estado', () => {
  const ws = tmpWs();
  const q = new TaskQueue(ws);
  q.create({ id: 'a', title: 'A' });
  const result = q.rollback('nao_existe');
  assert.equal(result.success, false);
  assert.equal(q.all().length, 1);
  fs.rmSync(ws, { recursive: true, force: true });
});
