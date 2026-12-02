import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ToolRegistry } from '../core/tool_registry.js';

test('ToolRegistry: write/read/list/search/edit', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tr_'));
  const tr = new ToolRegistry(ws);

  const w = await tr.execute('write_file', { path: 'src/hello.luau', content: '--!strict\nlocal x = 1\nprint(x)\n' });
  assert.equal(w.ok, true);

  const r = await tr.execute('read_file', { path: 'src/hello.luau' });
  assert.equal(r.ok, true);
  assert.match(r.result.content, /local x = 1/);

  const l = await tr.execute('list_directory', { path: 'src' });
  assert.equal(l.ok, true);
  assert.ok(l.result.entries.some(e => e.name === 'hello.luau'));

  const s = await tr.execute('search_code', { query: 'print' });
  assert.equal(s.ok, true);
  assert.ok(s.result.matches.length >= 1);

  const e = await tr.execute('edit_file', { path: 'src/hello.luau', oldString: 'local x = 1', newString: 'local x = 2' });
  assert.equal(e.ok, true);
  const r2 = await tr.execute('read_file', { path: 'src/hello.luau' });
  assert.match(r2.result.content, /local x = 2/);

  // path traversal blocked
  const bad = await tr.execute('read_file', { path: '../outside.txt' });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /inválido|workspace|travessia/i);

  // unknown tool
  const u = await tr.execute('nope', {});
  assert.equal(u.ok, false);

  fs.rmSync(ws, { recursive: true, force: true });
});

test('ToolRegistry: write_file valida argumentos', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'tr2_'));
  const tr = new ToolRegistry(ws);
  const r = await tr.execute('write_file', { path: 'a.txt' });
  assert.equal(r.ok, false);
  fs.rmSync(ws, { recursive: true, force: true });
});
