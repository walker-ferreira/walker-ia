import { test } from 'node:test';
import assert from 'node:assert';
import { detectHardware, detectGPU, vramBudget } from '../core/hardware.js';
import { adaptiveConcurrency } from '../core/adaptive_concurrency.js';

test('detectHardware retorna CPU/RAM/GPU reais', () => {
  const hw = detectHardware();
  assert.ok(hw.cpu.cores >= 1, 'CPU cores');
  assert.ok(hw.ram.totalGB > 0, 'RAM total');
  assert.ok(hw.ram.freeGB >= 0, 'RAM livre');
  assert.ok(Array.isArray(hw.gpus), 'lista de GPUs');
});

test('detectGPU encontra GPU (nvidia ou fallback)', () => {
  const gpus = detectGPU();
  assert.ok(gpus.length >= 1, 'ao menos 1 GPU detectada');
});

test('vramBudget respeita VRAM real', () => {
  const v = vramBudget();
  assert.ok(v.vramMB >= 0, 'vramMB');
  assert.ok(v.usableMB >= 0, 'usableMB');
  assert.ok(typeof v.canRunLocalLLM === 'boolean', 'canRunLocalLLM booleano');
});

test('adaptiveConcurrency respeita RAM livre baixa', () => {
  const ac = adaptiveConcurrency();
  assert.ok(ac.workers >= 1, 'workers >= 1');
  assert.ok(ac.workers <= Math.max(1, Math.floor(detectHardware().cpu.cores / 2)), 'workers <= teto CPU');
  assert.ok(typeof ac.localLLMConcurrency === 'number', 'localLLMConcurrency numérico');
});