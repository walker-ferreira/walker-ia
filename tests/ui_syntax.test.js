import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const HTML = fs.readFileSync(path.join(process.cwd(), 'control_center/public/index.html'), 'utf-8');

function extractInlineScripts(html) {
  const blocks = [];
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) blocks.push(m[1]);
  return blocks;
}

test('index.html tem script inline', () => {
  const blocks = extractInlineScripts(HTML);
  assert.ok(blocks.length >= 1, 'ao menos 1 bloco <script>');
});

test('script inline do index.html nao tem erro de sintaxe', () => {
  const blocks = extractInlineScripts(HTML);
  for (const code of blocks) {
    // Compila sem executar: detecta SyntaxError (ex: missing ) after argument list)
    assert.doesNotThrow(() => new vm.Script(code, { filename: 'index-inline.js' }),
      'script inline deve compilar sem SyntaxError');
  }
});

test('switchTab/switchView esta definida no script inline', () => {
  const code = extractInlineScripts(HTML).join('\n');
  assert.match(code, /function\s+switchView\s*\(/, 'switchView deve existir');
});

test('todos os data-view tem painel view-<id> correspondente', () => {
  const tabs = [...HTML.matchAll(/data-view="([a-z0-9]+)"/g)].map(m => m[1]);
  const uniq = [...new Set(tabs)];
  assert.ok(uniq.length >= 6, 'ao menos 6 views');
  for (const t of uniq) {
    assert.ok(HTML.includes(`id="view-${t}"`), `painel view-${t} deve existir`);
  }
});