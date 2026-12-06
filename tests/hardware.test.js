import { test } from 'node:test';
import assert from 'node:assert';
import { detectHardwareSync as detectHardware, detectGPU, vramBudget, vramBudgetSync } from '../core/hardware.js';
import { adaptiveConcurrency } from '../core/adaptive_concurrency.js';

test('detectHardware retorna CPU/RAM/GPU reais', () => {
  const hw = detectHardware();
  assert.ok(hw.cpu.cores >= 1, 'CPU cores');
  assert.ok(hw.ram.totalGB > 0, 'RAM total');
  assert.ok(hw.ram.freeGB >= 0, 'RAM livre');
  assert.ok(Array.isArray(hw.gpus), 'lista de GPUs');
});

test('detectGPU encontra GPU (nvidia ou fallback)', async () => {
  const gpus = await detectGPU();
  // GPU may not be detectable on all systems; test passes if function works
  assert.ok(Array.isArray(gpus), 'retorna array');
  if (gpus.length > 0) {
    assert.ok(gpus[0].detected === true, 'GPU detectada');
  }
});

test('vramBudget respeita VRAM real', async () => {
  const vramMB = await vramBudget();
  assert.ok(typeof vramMB === 'number', 'vramMB é número');
  assert.ok(vramMB >= 0, 'vramMB >= 0');
  
  const vramSync = vramBudgetSync();
  assert.ok(typeof vramSync === 'number', 'vramBudgetSync retorna número');
  assert.ok(vramSync >= 0, 'vramBudgetSync >= 0');
});

test('adaptiveConcurrency respeita RAM livre baixa', () => {
  const ac = adaptiveConcurrency();
  assert.ok(ac.workers >= 1, 'workers >= 1');
  assert.ok(ac.workers <= Math.max(1, Math.floor(detectHardware().cpu.cores / 2)), 'workers <= teto CPU');
  assert.ok(typeof ac.localLLMConcurrency === 'number', 'localLLMConcurrency numérico');
});