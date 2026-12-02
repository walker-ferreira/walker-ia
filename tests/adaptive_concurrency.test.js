import { test, describe } from 'node:test';
import assert from 'node:assert';
import os from 'node:os';
import { resilienceManager } from '../core/resilience.js';

describe('Adaptive Concurrency (Fase 5.0)', () => {
  test('retorna ao menos 1 (nunca 0)', () => {
    const c = resilienceManager.computeAdaptiveConcurrency(3);
    assert.ok(c >= 1, 'concorrência mínima é 1');
  });

  test('não excede a concorrência solicitada', () => {
    const c = resilienceManager.computeAdaptiveConcurrency(2);
    assert.ok(c <= 2, 'não excede o solicitado');
  });

  test('respeita teto por CPU (não excede cores/2 + 1)', () => {
    const cores = Math.max(1, os.cpus().length);
    const teto = Math.max(1, Math.floor(cores / 2) + 1);
    const c = resilienceManager.computeAdaptiveConcurrency(10);
    assert.ok(c <= teto, `concorrência ${c} deve respeitar teto ${teto}`);
  });

  test('com memória muito baixa reduz para 1', () => {
    // Força condição de baixa memória simulando usedPct alto via override de freemem
    const origFree = os.freemem;
    const origTotal = os.totalmem;
    try {
      os.freemem = () => origTotal() * 0.05; // 95% usado
      os.totalmem = () => 8 * 1024 * 1024 * 1024;
      const c = resilienceManager.computeAdaptiveConcurrency(3);
      assert.equal(c, 1, 'com >90% de RAM usada deve reduzir para 1');
    } finally {
      os.freemem = origFree;
      os.totalmem = origTotal;
    }
  });

  test('requestMemoryCleanup não lança', () => {
    assert.doesNotThrow(() => resilienceManager.requestMemoryCleanup());
  });
});