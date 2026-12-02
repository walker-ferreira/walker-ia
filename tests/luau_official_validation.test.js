import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  LuauAnalyzer,
  runOfficialLuauAnalysis,
  resolveLuauAnalyzer
} from '../roblox/luau_analyzer.js';

// Código real extraído do bug apontado pelo CodeRabbit na PR #8
// (src/shared/EggSystemModule.luau): identificadores com acento não compilam.
const CODERAITH_BUG = `--!strict
local RARITY_CHANCES = {
\tComum = 50,
\tRaro = 30,
\tÉpico = 15,
\tLendário = 5,
}
return RARITY_CHANCES
`;

const VALID_CODE = `--!strict
local RARITY_CHANCES: { [string]: number } = {
\t["Comum"] = 50,
\t["Raro"] = 30,
\t["Épico"] = 15,
\t["Lendário"] = 5,
}
return RARITY_CHANCES
`;

const officialAvailable = (() => {
  try {
    const bin = resolveLuauAnalyzer();
    return fs.existsSync(bin) || bin === 'luau-analyze';
  } catch {
    return false;
  }
})();

test('Ferramenta oficial luau-analyze está instalada e é resolvível', () => {
  const bin = resolveLuauAnalyzer();
  assert.ok(bin, 'resolveLuauAnalyzer deve retornar um caminho');
  assert.ok(
    bin.includes('luau-analyze'),
    `Caminho deve referenciar luau-analyze, recebido: ${bin}`
  );
});

test('REGRESSÃO: erro de sintaxe real (acentos) é REJEITADO pela ferramenta oficial', async (t) => {
  if (!officialAvailable) return t.skip('luau-analyze indisponível neste ambiente');

  const result = await runOfficialLuauAnalysis(CODERAITH_BUG, 'EggSystemModule.luau');
  assert.equal(result.available, true, 'ferramenta oficial deve estar disponível');
  assert.equal(result.hasSyntaxError, true, 'deve detectar SyntaxError');
  assert.notEqual(result.exitCode, 0, 'exit code deve ser diferente de 0');
  assert.ok(
    result.issues.some(i => i.severity === 'error'),
    'deve haver ao menos um issue com severidade error'
  );
});

test('REGRESSÃO: o analisador heurístico SOZINHO aprovava esse mesmo código', () => {
  // Documenta a causa-raiz: a heurística não compila o código, apenas conta blocos.
  const heuristic = LuauAnalyzer.analyze(CODERAITH_BUG, 'EggSystemModule.luau');
  assert.equal(
    heuristic.valid,
    true,
    'A heurística aprova (é este o bug: aprova arquivo com erro de sintaxe)'
  );
});

test('analyzeOfficial Combinação: marca invalid quando o compilador oficial rejeita', async (t) => {
  if (!officialAvailable) return t.skip('luau-analyze indisponível neste ambiente');

  const combined = await LuauAnalyzer.analyzeOfficial(CODERAITH_BUG, 'EggSystemModule.luau');
  assert.equal(combined.valid, false, 'analyzeOfficial deve rejeitar');
  assert.equal(combined.officialAvailable, true);
  assert.equal(combined.source, 'official+heuristic');
  assert.ok(combined.errors.length > 0, 'deve acumular erros oficiais');
});

test('analyzeOfficial: aprova código Luau válido (sem falso positivo)', async (t) => {
  if (!officialAvailable) return t.skip('luau-analyze indisponível neste ambiente');

  const combined = await LuauAnalyzer.analyzeOfficial(VALID_CODE, 'ok.luau');
  assert.equal(combined.valid, true, 'código válido deve ser aprovado');
  assert.equal(combined.hasSyntaxError, false);
});

test('analyzeOfficial: fallback honesto quando a ferramenta oficial falta', async (t) => {
  const original = process.env.LUAU_ANALYZE_PATH;
  process.env.LUAU_ANALYZE_PATH = path.join(os.tmpdir(), 'nao-existe-luau-analyze.exe');
  try {
    // Força resolução para caminho inexistente; no Windows o fallback PATH
    // também não existirá neste teste se limparmos o PATH.
    const savedPath = process.env.PATH;
    process.env.PATH = '';
    try {
      const combined = await LuauAnalyzer.analyzeOfficial(VALID_CODE, 'x.luau');
      if (combined.officialAvailable === false) {
        assert.equal(combined.source, 'heuristic-only');
        assert.equal(typeof combined.officialReason, 'string');
      } else {
        // Ferramenta ainda resolvida de outra forma: garante que a fonte é declarada.
        assert.ok(combined.source.includes('official'));
      }
    } finally {
      process.env.PATH = savedPath;
    }
  } finally {
    if (original === undefined) delete process.env.LUAU_ANALYZE_PATH;
    else process.env.LUAU_ANALYZE_PATH = original;
  }
});

test('Arquivo temporário da análise oficial é removido (sem lixo em disco)', async (t) => {
  if (!officialAvailable) return t.skip('luau-analyze indisponível neste ambiente');

  // Isola o diretório temporário: outras suítes rodam em paralelo e podem
  // criar seus próprios arquivos walker_luau_* (falso negativo).
  const isolatedTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-tmpcheck-'));
  const savedTemp = process.env.TEMP;
  const savedTmp = process.env.TMP;
  process.env.TEMP = isolatedTmp;
  process.env.TMP = isolatedTmp;
  try {
    await runOfficialLuauAnalysis(VALID_CODE, 'tmp.luau');
    const remaining = fs.readdirSync(isolatedTmp).filter(f => f.startsWith('walker_luau_'));
    assert.deepEqual(remaining, [], 'nenhum arquivo temporário remanescente');
  } finally {
    if (savedTemp === undefined) delete process.env.TEMP; else process.env.TEMP = savedTemp;
    if (savedTmp === undefined) delete process.env.TMP; else process.env.TMP = savedTmp;
    try { fs.rmSync(isolatedTmp, { recursive: true, force: true }); } catch {}
  }
});

test('Análise oficial não altera o resultado da heurística pura (compatibilidade)', () => {
  const bad = LuauAnalyzer.analyze('while true do\n print(1)\nend\n', 'a.luau');
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some(e => e.code === 'LUAU_INFINITE_LOOP'));
});
