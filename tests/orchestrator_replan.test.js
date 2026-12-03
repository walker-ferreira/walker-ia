import { test, describe } from 'node:test';
import assert from 'node:assert';
import { orchestrator } from '../core/orchestrator.js';

describe('Orchestrator Real Replan (Fase 5.5)', () => {
  test('replaneja quando criticalEvaluation.replanNeeded (limitado)', async () => {
    const orig = orchestrator.masterAgent.executeCommand.bind(orchestrator.masterAgent);
    let calls = 0;
    // Stub determinístico: 1ª execução falha pedindo replan; 2ª (replano) sucede.
    orchestrator.masterAgent.executeCommand = async (cmd, ctx, opts) => {
      calls += 1;
      if (calls === 1) {
        return {
          finalStatus: 'failed', intent: opts.intent, steps: [], durationMs: 1,
          criticalEvaluation: { replanNeeded: true, replanStrategy: 'regerar com escopo menor' }
        };
      }
      return {
        finalStatus: 'success', intent: opts.intent, steps: [], durationMs: 1,
        criticalEvaluation: { replanNeeded: false, replanStrategy: null }, replans: []
      };
    };
    try {
      const result = await orchestrator.runCommand('Crie um módulo de combate', {
        intent: { intent: 'create_code', mode: 'SMART', requiresCodeChanges: true, requiresPipeline: true },
        maxReplans: 1
      });
      assert.ok(Array.isArray(result.replans), 'replans deve existir');
      assert.equal(result.replans.length, 1, 'deve ter feito 1 replano');
      assert.equal(result.finalStatus, 'success', 'replano deve ter sucedido');
      assert.ok(calls >= 2, 'masterAgent chamado ao menos 2x');
    } finally {
      orchestrator.masterAgent.executeCommand = orig;
    }
  });

  test('respeita maxReplans=0 (não replaneja)', async () => {
    const orig = orchestrator.masterAgent.executeCommand.bind(orchestrator.masterAgent);
    orchestrator.masterAgent.executeCommand = async (cmd, ctx, opts) => ({
      finalStatus: 'failed', intent: opts.intent, steps: [], durationMs: 1,
      criticalEvaluation: { replanNeeded: true, replanStrategy: 'x' }
    });
    try {
      const result = await orchestrator.runCommand('teste', {
        intent: { intent: 'create_code', mode: 'FAST', requiresCodeChanges: true },
        maxReplans: 0
      });
      assert.equal(result.replans.length, 0);
    } finally {
      orchestrator.masterAgent.executeCommand = orig;
    }
  });
});