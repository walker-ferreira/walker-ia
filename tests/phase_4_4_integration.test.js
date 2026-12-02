import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { masterAgent } from '../agents/master_agent.js';
import { ContextBus } from '../core/context_bus.js';
import { orchestrator } from '../core/orchestrator.js';
import { TaskQueue } from '../core/task_queue.js';

test('Fase 4.4: MasterAgent distribui via AgentPool e libera cargas após pipeline', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'walker_44_master_'));
  try {
    const bus = new ContextBus();
    bus.setProject('local://skyhatch', 'SKY-HATCH-LEGENDS', 'roblox');
    bus.setFile('src/shared/Hello.luau', '--!strict\nlocal x: number = 1\nreturn x\n');

    const report = await masterAgent.executeCommand('Execute os testes do projeto', bus, {
      workspaceRoot: ws,
      skipGithubFetch: true,
      enableAiAnalysis: false,
      enableCodeGeneration: false,
      pushToGithub: false
    });

    assert.ok(report.agentPoolDistribution);
    assert.ok(report.agentPoolDistribution.assignments.length >= 3);
    assert.ok(masterAgent.agentPool.list().every(a => a.load === 0));
    assert.ok(Array.isArray(orchestrator.getSystemStatus().agentPool));
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});

test('Fase 4.4: TaskQueue recupera tarefas interrompidas e preserva histórico', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'walker_44_recover_'));
  try {
    const q1 = new TaskQueue(ws);
    const t = q1.create({ title: 'Build Rojo pendente', agent: 'qa' });
    t.status = 'running';
    q1._save();

    // Simula reinício do servidor carregando a mesma fila do disco
    const q2 = new TaskQueue(ws);
    assert.equal(q2.get(t.id).status, 'interrupted');
    const resumed = q2.resumeInterrupted();
    assert.ok(resumed.includes(t.id));
    assert.equal(q2.get(t.id).status, 'pending');
  } finally {
    fs.rmSync(ws, { recursive: true, force: true });
  }
});
