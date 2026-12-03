import { test } from 'node:test';
import assert from 'node:assert';
import { getResourceSnapshot, listHeavyProcesses, canStartHeavy } from '../core/resource_monitor.js';

test('getResourceSnapshot retorna RAM/CPU/GPU', () => {
  const s = getResourceSnapshot();
  assert.ok(s.ram.totalGB > 0, 'RAM total');
  assert.ok(s.cpu.cores >= 1, 'CPU cores');
  assert.ok(['low', 'medium', 'high'].includes(s.pressure), 'pressure');
});

test('listHeavyProcesses retorna array', () => {
  const p = listHeavyProcesses();
  assert.ok(Array.isArray(p));
});

test('canStartHeavy respeita RAM livre', () => {
  const r = canStartHeavy();
  assert.ok(typeof r.ok === 'boolean');
  assert.ok(r.reason);
});