import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectCreativeTools, processImage, generate3DModel, AssetManager } from '../core/creative_studio.js';

const hasPillow = () => detectCreativeTools().pillow;

describe('Creative Studio (Fase 5.2)', () => {
  let tmp;
  before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'creative-')); });
  after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });

  test('detectCreativeTools retorna booleanos', () => {
    const t = detectCreativeTools();
    assert.equal(typeof t.python, 'boolean');
    assert.equal(typeof t.pillow, 'boolean');
  });

  test('gera gradiente real (PNG) quando Pillow disponível', () => {
    if (!hasPillow()) return; // skip honesto
    const out = path.join(tmp, 'grad.png');
    const r = processImage('gradient', null, out, { w: 48, h: 48 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(fs.existsSync(out) && fs.statSync(out).size > 0);
  });

  test('gera textura PBR procedural real', () => {
    if (!hasPillow()) return;
    const out = path.join(tmp, 'pbr.png');
    const r = processImage('pbr_texture', null, out, { size: 48 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(fs.statSync(out).size > 0);
  });

  test('op inválida retorna ok:false', () => {
    const r = processImage('inexistente', null, path.join(tmp, 'x.png'));
    assert.equal(r.ok, false);
  });

  test('AssetManager registra, lista por categoria e busca', () => {
    const file = path.join(tmp, 'grad.png');
    if (!fs.existsSync(file)) return;
    const am = new AssetManager();
    const entry = am.register({ path: file, category: 'textura', license: 'CC0', tags: ['wallpaper'] });
    assert.ok(entry.id);
    const cat = am.list({ category: 'textura' });
    assert.ok(cat.some(a => a.id === entry.id));
    const q = am.list({ query: 'wallpaper' });
    assert.ok(q.some(a => a.id === entry.id));
    am.remove(entry.id);
  });

  test('generate3DModel cria OBJ exportável real (procedural)', () => {
    for (const shape of ['cube', 'sphere', 'pyramid', 'dragon_egg']) {
      const out = path.join(tmp, shape + '.obj');
      const r = generate3DModel(shape, out);
      assert.equal(r.ok, true, JSON.stringify(r));
      assert.equal(r.method, 'procedural');
      assert.ok(r.vertices > 0 && r.faces > 0);
      const content = fs.readFileSync(out, 'utf-8');
      assert.match(content, /^v /m, 'deve ter vértices');
      assert.match(content, /^f /m, 'deve ter faces');
    }
  });

  test('generate3DModel rejeita shape desconhecido', () => {
    const r = generate3DModel('xyz', path.join(tmp, 'x.obj'));
    assert.equal(r.ok, false);
  });
});