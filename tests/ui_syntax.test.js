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

test('switchTab esta definida no script inline', () => {
  const code = extractInlineScripts(HTML).join('\n');
  assert.match(code, /function\s+switchTab\s*\(/, 'switchTab deve existir');
});

test('todos os data-tab tem painel tab-<id> correspondente', () => {
  const tabs = [...HTML.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]);
  assert.ok(tabs.length >= 8, 'ao menos 8 abas');
  for (const t of tabs) {
    assert.ok(HTML.includes(`id="tab-${t}"`), `painel tab-${t} deve existir`);
  }
});