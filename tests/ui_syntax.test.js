import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const PUBLIC = path.join(process.cwd(), 'control_center/public');
const INDEX = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf-8');

function extractInlineScripts(html) {
  const blocks = [];
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) blocks.push(m[1]);
  return blocks;
}

test('index.html (React) tem root div e meta walker-token', () => {
  assert.ok(INDEX.includes('id="root"'), 'root div deve existir');
  assert.ok(INDEX.includes('walker-token'), 'meta walker-token deve existir');
  const srcMatch = INDEX.match(/src="([^"]+\.js)"/);
  assert.ok(srcMatch, 'bundle JS referenciado');
  const src = srcMatch[1];
  const asset = path.join(PUBLIC, src.replace(/^\//, ''));
  assert.ok(fs.existsSync(asset), 'bundle JS existe em public');
});

test('build React existe e nao e vazio', () => {
  const assetsDir = path.join(PUBLIC, 'assets');
  assert.ok(fs.existsSync(assetsDir), 'pasta assets existe');
  const files = fs.readdirSync(assetsDir);
  assert.ok(files.length > 0, 'deve haver assets compilados');
  for (const f of files) {
    const stat = fs.statSync(path.join(assetsDir, f));
    assert.ok(stat.size > 0, `asset ${f} nao deve ser vazio`);
  }
});

test('index.html carrega modulos ES e estilos', () => {
  assert.ok(INDEX.includes('type="module"'), 'deve usar ES modules');
  assert.ok(INDEX.includes('rel="stylesheet"'), 'deve referenciar CSS');
  assert.ok(INDEX.includes('modulepreload'), 'deve ter modulepreload para vendors');
});

test('bundle principal nao tem erro de sintaxe (verificacao basica)', () => {
  const srcMatch = INDEX.match(/src="([^"]+\.js)"/);
  if (!srcMatch) return;
  const src = srcMatch[1];
  const asset = path.join(PUBLIC, src.replace(/^\//, ''));
  const code = fs.readFileSync(asset, 'utf-8');
  // Verificacao basica: nao deve ser vazio e deve ter estrutura de modulo
  assert.ok(code.length > 100, 'bundle deve ter conteudo substancial');
  assert.ok(code.includes('export') || code.includes('import'), 'deve ser modulo ES');
});

test('assets incluem React, Lucide, Markdown vendors', () => {
  const assetsDir = path.join(PUBLIC, 'assets');
  const files = fs.readdirSync(assetsDir);
  const hasReact = files.some(f => f.startsWith('vendor-react-') && f.endsWith('.js'));
  const hasLucide = files.some(f => f.startsWith('vendor-lucide-') && f.endsWith('.js'));
  const hasMarkdown = files.some(f => f.startsWith('vendor-markdown-') && f.endsWith('.js'));
  const hasThree = files.some(f => f.startsWith('vendor-three-') && f.endsWith('.js'));
  const hasXterm = files.some(f => f.startsWith('vendor-xterm-') && f.endsWith('.js'));
  assert.ok(hasReact, 'vendor React deve existir');
  assert.ok(hasLucide, 'vendor Lucide deve existir');
  assert.ok(hasMarkdown, 'vendor Markdown deve existir');
  assert.ok(hasThree, 'vendor Three.js deve existir');
  assert.ok(hasXterm, 'vendor xterm deve existir');
});

test('CSS principal existe e nao e vazio', () => {
  const cssMatch = INDEX.match(/href="([^"]+\.css)"/);
  assert.ok(cssMatch, 'CSS deve ser referenciado');
  const cssPath = path.join(PUBLIC, cssMatch[1].replace(/^\//, ''));
  assert.ok(fs.existsSync(cssPath), 'CSS deve existir');
  const css = fs.readFileSync(cssPath, 'utf-8');
  assert.ok(css.length > 100, 'CSS deve ter conteudo');
});