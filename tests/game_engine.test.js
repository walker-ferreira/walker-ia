import { test, describe } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { detectGameTools, detectEngines, generateGameSystem, GAME_SYSTEMS } from '../core/game_engine.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

function hasTool(t) {
  try { execSync(process.platform === 'win32' ? `where ${t}` : `command -v ${t}`, { stdio: 'ignore', timeout: 4000 }); return true; }
  catch { return false; }
}

describe('Game Engine (Fase 5.1)', () => {
  test('detectGameTools retorna booleanos', () => {
    const t = detectGameTools();
    assert.equal(typeof t.rojo, 'boolean');
    assert.equal(typeof t.node, 'boolean');
  });

  test('Roblox só é verified com rojo + luau-analyze instalados', () => {
    const tools = detectGameTools();
    const engines = detectEngines(tools);
    if (tools.rojo && tools['luau-analyze']) {
      assert.equal(engines.roblox.status, 'verified');
    } else {
      assert.equal(engines.roblox.status, 'template_only');
    }
  });

  test('engines não instaladas nunca são verified', () => {
    const engines = detectEngines({ node: true, rojo: true, 'luau-analyze': true });
    // godot/unity/unreal não fornecidos => template_only
    assert.equal(engines.godot.status, 'template_only');
    assert.equal(engines.unreal.status, 'template_only');
  });

  test('gera 10 sistemas de jogo', () => {
    assert.ok(GAME_SYSTEMS.length >= 10);
    for (const id of GAME_SYSTEMS) {
      const g = generateGameSystem(id);
      assert.ok(g.code.length > 50, `${id} deve gerar código real`);
      assert.ok(g.path.endsWith('.luau'));
    }
  });

  test('sistema desconhecido lança erro', () => {
    assert.throws(() => generateGameSystem('inexistente'), /desconhecido/);
  });

  test('código gerado é válido no compilador oficial (quando disponível)', async () => {
    if (!hasTool('luau-analyze')) return; // skip honesto
    for (const id of GAME_SYSTEMS) {
      const g = generateGameSystem(id);
      const res = await LuauAnalyzer.analyzeOfficial(g.code, g.path);
      const errors = (res.issues || res.errors || []).filter(i => (i.severity || i.type) === 'error' || i.isError);
      assert.equal(errors.length, 0, `${id} deve ter sintaxe válida: ${JSON.stringify(errors).slice(0, 160)}`);
    }
  });
});