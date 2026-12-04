import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const PUBLIC = path.join(process.cwd(), 'control_center/public');
const LEGACY = fs.readFileSync(path.join(PUBLIC, 'index.legacy.html'), 'utf-8');
const INDEX = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf-8');

function extractInlineScripts(html) {
  const blocks = [];
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) blocks.push(m[1]);
  return blocks;
}

test('fallback legado (index.legacy.html) tem script inline', () => {
  const blocks = extractInlineScripts(LEGACY);
  assert.ok(blocks.length >= 1, 'ao menos 1 bloco <script> no legado');
});

test('script inline do legado nao tem erro de sintaxe', () => {
  for (const code of extractInlineScripts(LEGACY)) {
    assert.doesNotThrow(() => new vm.Script(code, { filename: 'legacy-inline.js' }),
      'script inline do legado deve compilar sem SyntaxError');
  }
});

test('legado define switchView e views', () => {
  const code = extractInlineScripts(LEGACY).join('\n');
  assert.match(code, /function\s+switchView\s*\(/, 'switchView deve existir no legado');
  const tabs = [...LEGACY.matchAll(/data-view="([a-z0-9]+)"/g)].map(m => m[1]);
  const uniq = [...new Set(tabs)];
  assert.ok(uniq.length >= 6, 'ao menos 6 views no legado');
});

test('index.html (React) carrega bundle e tem root + token', () => {
  assert.ok(INDEX.includes('id="root"'), 'root div deve existir');
  assert.ok(INDEX.includes('walker-token'), 'meta walker-token deve existir');
  const src = (INDEX.match(/src="([^"]+\.js)"/) || [])[1];
  assert.ok(src, 'bundle JS referenciado');
  const asset = path.join(PUBLIC, src.replace(/^\//, ''));
  assert.ok(fs.existsSync(asset), 'bundle JS existe em public');
});

test('build React existe e nao e vazio', () => {
  const assetsDir = path.join(PUBLIC, 'assets');
  assert.ok(fs.existsSync(assetsDir), 'pasta assets existe');
  const jsFiles = fs.readdirSync(assetsDir).filter(f => f.endsWith('.js'));
  assert.ok(jsFiles.length > 0, 'ha bundles .js');
  // Verifica se o bundle principal (index-*.js) é > 10KB
  const mainBundle = jsFiles.find(f => f.startsWith('index-'));
  assert.ok(mainBundle, 'bundle principal index-*.js existe');
  assert.ok(fs.statSync(path.join(assetsDir, mainBundle)).size > 10000, 'bundle principal > 10KB');
});