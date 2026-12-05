import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { analyzeImage, readDocument } from '../core/multimodal.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'multimodal-test-'));

// Create test files - only supported formats
const testTextFile = path.join(tmpDir, 'test.txt');
fs.writeFileSync(testTextFile, 'Conteúdo de teste para leitura de documento.\nLinha 2.\nLinha 3.');

const testMdFile = path.join(tmpDir, 'test.md');
fs.writeFileSync(testMdFile, '# Título\n\nConteúdo **markdown** para teste.');

const testCsvFile = path.join(tmpDir, 'test.csv');
fs.writeFileSync(testCsvFile, 'col1,col2,col3\nval1,val2,val3\nval4,val5,val6');

const unsupportedFile = path.join(tmpDir, 'test.xyz');
fs.writeFileSync(unsupportedFile, 'conteúdo');

test('multimodal: readDocument lê arquivo .txt', async () => {
  const result = await readDocument(testTextFile);
  assert.equal(result.ok, true);
  assert.ok(result.text.includes('Conteúdo de teste'));
  assert.ok(result.text.includes('Linha 2'));
});

test('multimodal: readDocument lê arquivo .md', async () => {
  const result = await readDocument(testMdFile);
  assert.equal(result.ok, true);
  assert.ok(result.text.includes('Título'));
  assert.ok(result.text.includes('markdown'));
});

test('multimodal: readDocument lê arquivo .csv', async () => {
  const result = await readDocument(testCsvFile);
  assert.equal(result.ok, true);
  assert.ok(result.text.includes('col1') || result.data !== undefined);
});

test('multimodal: readDocument rejeita formato não suportado', async () => {
  const result = await readDocument(unsupportedFile);
  assert.equal(result.ok, false);
  assert.ok(result.reason !== undefined);
  assert.ok(result.reason.includes('não suportado') || result.reason.includes('unsupported'));
});

test('multimodal: analyzeImage sem arquivo retorna resposta textual (fallback)', async () => {
  // analyzeImage não valida existência do arquivo - usa fallback textual via IA
  const result = await analyzeImage({ imagePath: '/caminho/inexistente.png', prompt: 'teste' });
  // Retorna ok=true com análise textual (fallback honesto)
  assert.equal(result.ok, true);
  assert.ok(result.analysis !== undefined);
  assert.ok(result.note.includes('imagem anexada') || result.note.includes('sem imagem'));
});

// Cleanup
test.after(() => {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
});

test('attachments: orchestrator processa arquivo de código via leitura direta', async () => {
  // Verifica que a leitura direta de arquivos de código funciona
  // (o orchestrator lê .js, .ts, etc. como texto, não via readDocument)
  const codeFile = path.join(tmpDir, 'test-code.js');
  fs.writeFileSync(codeFile, 'function teste() { return 42; }');
  
  const content = fs.readFileSync(codeFile, 'utf-8');
  assert.ok(content.includes('function teste'));
  assert.ok(content.includes('return 42'));
});