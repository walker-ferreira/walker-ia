import { test, describe } from 'node:test';
import assert from 'node:assert';
import { getCapabilities, getCapabilitiesSummary } from '../core/studio_capabilities.js';

describe('Studio Capabilities (Fase 6.1)', () => {
  test('getCapabilities retorna todas as categorias', () => {
    const c = getCapabilities();
    for (const k of ['game', 'creative', 'browser', 'fullstack', 'intelligence', 'multimodal']) {
      assert.ok(c[k], `categoria ${k} ausente`);
    }
  });

  test('status usa apenas real/experimental/template/pending', () => {
    const flat = getCapabilitiesSummary();
    assert.ok(flat.length > 0);
    const valid = new Set(['real', 'experimental', 'template', 'pending']);
    for (const f of flat) assert.ok(valid.has(f.status), `status inválido: ${f.status}`);
  });

  test('fullstack e intelligence são real', () => {
    const c = getCapabilities();
    assert.equal(c.fullstack.status, 'real');
    assert.equal(c.intelligence.status, 'real');
  });

  test('stt/tts são pending (honesto)', () => {
    const c = getCapabilities();
    assert.equal(c.multimodal.stt, 'pending');
    assert.equal(c.multimodal.tts, 'pending');
    assert.equal(c.multimodal.pdf, 'real');
  });
});