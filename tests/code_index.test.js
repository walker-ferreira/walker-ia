import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodeIndex, buildIndexFromDir } from '../core/code_index.js';

describe('Code Index (Fase 5.5)', () => {
  test('indexa e busca por relevância TF-IDF', () => {
    const idx = new CodeIndex();
    idx.build({
      'a.js': 'function combatSystem() { return damage; }',
      'b.js': 'function inventorySystem() { return items; }',
      'c.js': 'function economy() { return coins; }'
    });
    assert.equal(idx.size(), 3);
    const r = idx.search('combat damage');
    assert.ok(r.length > 0);
    assert.equal(r[0].path, 'a.js');
  });

  test('query sem tokens retorna vazio', () => {
    const idx = new CodeIndex();
    idx.build({ 'a.js': 'code' });
    assert.deepEqual(idx.search('the a an'), []);
  });

  test('buildIndexFromDir indexa diretório real', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idx-'));
    try {
      fs.writeFileSync(path.join(tmp, 'x.js'), 'function alpha() { return 42; }');
      fs.writeFileSync(path.join(tmp, 'y.py'), 'def beta():\n    return 7\n');
      const idx = buildIndexFromDir(tmp);
      assert.ok(idx.size() >= 2);
      const r = idx.search('alpha');
      assert.ok(r.some(x => x.path === 'x.js'));
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
    }
  });

  test('ignora node_modules e .git', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idx2-'));
    try {
      fs.mkdirSync(path.join(tmp, 'node_modules'));
      fs.writeFileSync(path.join(tmp, 'node_modules', 'z.js'), 'ignored');
      fs.writeFileSync(path.join(tmp, 'keep.js'), 'function keep(){}');
      const idx = buildIndexFromDir(tmp);
      assert.ok(!idx.docs.some(d => d.path.includes('node_modules')));
    } finally {
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
    }
  });
});