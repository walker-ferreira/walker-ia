import { test } from 'node:test';
import assert from 'node:assert';
import { detectToolIntent } from '../core/tool_router.js';

test('detecta intenção TTS', () => {
  const r = detectToolIntent('fale olá mundo');
  assert.equal(r.tool, 'tts');
  assert.equal(r.args.text, 'olá mundo');
});

test('detecta intenção screenshot', () => {
  const r = detectToolIntent('tire um screenshot');
  assert.equal(r.tool, 'screenshot');
});

test('detecta intenção click com coordenadas', () => {
  const r = detectToolIntent('clique em 100, 200');
  assert.equal(r.tool, 'click');
  assert.equal(r.args.x, 100);
  assert.equal(r.args.y, 200);
});

test('detecta intenção model3d com shape', () => {
  const r = detectToolIntent('crie um modelo 3d esfera');
  assert.equal(r.tool, 'model3d');
  assert.ok(['sphere', 'esfera'].includes(r.args.shape));
});

test('detecta intenção type', () => {
  const r = detectToolIntent('digite hello world');
  assert.equal(r.tool, 'type');
  assert.equal(r.args.text, 'hello world');
});

test('retorna null para texto normal', () => {
  assert.equal(detectToolIntent('qual a capital do Brasil?'), null);
});