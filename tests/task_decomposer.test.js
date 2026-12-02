import { test, describe } from 'node:test';
import assert from 'node:assert';
import { decomposeCommand, resolveDependencies } from '../core/task_decomposer.js';
import { FailureRecoveryManager } from '../core/failure_recovery.js';

describe('Task Decomposer (Fase 4.5)', () => {
  test('divide comando complexo em múltiplas subtarefas', () => {
    const { subtasks } = decomposeCommand('Crie um sistema de combate, inventário, economia e interface para meu jogo');
    const ids = subtasks.map(s => s.id);
    assert.ok(ids.includes('combat'), 'Deve detectar combate');
    assert.ok(ids.includes('inventory'), 'Deve detectar inventário');
    assert.ok(ids.includes('economy'), 'Deve detectar economia');
    assert.ok(ids.includes('ui'), 'Deve detectar UI');
    assert.ok(ids.includes('security'), 'Sempre inclui segurança');
    assert.ok(ids.includes('test'), 'Sempre inclui testes');
  });

  test('comando genérico gera subtarefa única + review/test', () => {
    const { subtasks } = decomposeCommand('Olá mundo');
    assert.ok(subtasks.length >= 2, 'Deve ter ao menos generic + security/test');
    assert.ok(subtasks.some(s => s.id === 'generic'));
  });

  test('resolveDependencies substitui __all__ por IDs reais', () => {
    const { subtasks } = decomposeCommand('Crie combate e inventário');
    const resolved = resolveDependencies(subtasks);
    const secTask = resolved.find(s => s.id === 'security');
    assert.ok(!secTask.dependencies.includes('__all__'), '__all__ deve ser resolvido');
    assert.ok(secTask.dependencies.includes('combat'), 'Security depende de combat');
  });

  test('subtarefas têm agente especializado definido', () => {
    const { subtasks } = decomposeCommand('Crie um sistema de combate');
    for (const s of subtasks) {
      assert.ok(s.agent, `Subtarefa ${s.id} deve ter agente`);
      assert.ok(s.priority > 0, `Subtarefa ${s.id} deve ter prioridade`);
    }
  });
});

describe('Failure Recovery (Fase 4.5)', () => {
  test('detecta loop infinito após MAX_REPETITIONS', () => {
    const fm = new FailureRecoveryManager();
    let result;
    for (let i = 0; i < 3; i++) {
      result = fm.recordFailure({ agent: 'test', action: 'loop', error: 'err', taskId: 't1' });
    }
    assert.equal(result.action, 'abort', 'Deve abortar após 3 repetições');
    assert.ok(fm.isCircuitOpen('test'), 'Circuito deve estar aberto');
  });

  test('detecta cascata de falhas', () => {
    const fm = new FailureRecoveryManager();
    let result;
    for (let i = 0; i < 5; i++) {
      result = fm.recordFailure({ agent: 'a' + i, action: 'act' + i, error: 'err', taskId: 't1' });
    }
    assert.equal(result.action, 'rollback', 'Deve recomendar rollback após 5 falhas');
  });

  test('sucesso reseta contadores', () => {
    const fm = new FailureRecoveryManager();
    fm.recordFailure({ agent: 'x', action: 'y', error: 'e', taskId: 't' });
    fm.recordSuccess({ agent: 'x', action: 'y' });
    const status = fm.getStatus();
    assert.equal(status.repetitionCounters['x:y'], 0, 'Contador deve ser resetado');
  });

  test('circuito fecha após cooldown', () => {
    const fm = new FailureRecoveryManager();
    for (let i = 0; i < 3; i++) fm.recordFailure({ agent: 'z', action: 'w', error: 'e', taskId: 't' });
    assert.ok(fm.isCircuitOpen('z'));
    // Força cooldown
    fm.circuits.get('z').openedAt = Date.now() - 120_000;
    assert.ok(!fm.isCircuitOpen('z'), 'Circuito deve fechar após cooldown');
  });
});