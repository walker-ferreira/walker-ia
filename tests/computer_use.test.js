import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import computerUse, { computerUseAvailable, emergencyStop, clearEmergency, isEmergencyActive } from '../core/computer_use.js';

describe('Computer Use (Fase 6.5)', () => {
  afterEach(() => { clearEmergency(); });

  test('computerUseAvailable retorna booleano', () => {
    assert.equal(typeof computerUseAvailable(), 'boolean');
  });

  test('emergency stop bloqueia ações', () => {
    emergencyStop();
    assert.equal(isEmergencyActive(), true);
    const r = computerUse.info();
    assert.equal(r.ok, false);
    assert.match(r.reason, /EMERGENCY|STOP/i);
    clearEmergency();
    assert.equal(isEmergencyActive(), false);
  });

  test('info retorna dados reais da tela (quando disponível)', () => {
    if (!computerUseAvailable()) return; // skip honesto
    const r = computerUse.info();
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(Array.isArray(r.screen) && r.screen[0] > 0);
  });

  test('screenshot gera arquivo real (quando disponível)', () => {
    if (!computerUseAvailable()) return;
    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cu-')), 's.png');
    const r = computerUse.screenshot(out);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(fs.existsSync(out) && fs.statSync(out).size > 0);
    try { fs.rmSync(path.dirname(out), { recursive: true, force: true }); } catch {}
  });
});