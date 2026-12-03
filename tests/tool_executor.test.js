import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { executeTool } from '../core/tool_executor.js';

test('executeTool model3d gera OBJ real', async () => {
  const r = await executeTool({ tool: 'model3d', args: { shape: 'cube' } });
  assert.equal(r.ok, true);
  assert.ok(fs.existsSync(r.out), 'OBJ existe');
  const txt = fs.readFileSync(r.out, 'utf-8');
  assert.ok(txt.includes('v ') && txt.includes('f '), 'OBJ tem vértices e faces');
  fs.unlinkSync(r.out);
});

test('executeTool tool desconhecida falha gracefully', async () => {
  const r = await executeTool({ tool: 'inexistente', args: {} });
  assert.equal(r.ok, false);
  assert.ok(r.error);
});

test('executeTool tts sem texto falha', async () => {
  const r = await executeTool({ tool: 'tts', args: {} });
  assert.equal(r.ok, false);
});