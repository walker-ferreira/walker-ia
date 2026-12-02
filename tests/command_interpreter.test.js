import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCommand, INTENTS } from '../core/command_interpreter.js';

const cases = [
  ['Crie um sistema de combate em Luau para Roblox', 'game_dev', true],
  ['Crie uma função em JavaScript que valide email', 'create_code', true],
  ['Edite o arquivo src/server/EconomyService.server.luau', 'edit_code', true],
  ['Corrija o erro de sintaxe no CombatService', 'fix_errors', true],
  ['Crie um mapa 3D com terreno e obstáculos', 'create_map', true],
  ['Crie uma interface HTML para o painel de inventário', 'create_ui', true],
  ['Execute os testes do projeto', 'run_tests', true],
  ['Revise meu projeto e audite a segurança', 'review_project', true],
  ['Publique as alterações no GitHub', 'publish', true],
  ['Como configuro a OPENAI_API_KEY?', 'question', false],
  ['Olá, tudo bem?', 'chat', false]
];

for (const [cmd, expectedIntent, expectedPipeline] of cases) {
  test(`classifyCommand: "${cmd.slice(0, 40)}..." -> ${expectedIntent}`, () => {
    const r = classifyCommand(cmd);
    assert.equal(r.intent, expectedIntent, `intent esperado ${expectedIntent}, obtido ${r.intent}`);
    assert.equal(r.requiresPipeline, expectedPipeline);
    assert.ok(typeof r.confidence === 'number' && r.confidence >= 0 && r.confidence <= 1);
    assert.ok(typeof r.mode === 'string' && r.mode.length > 0);
  });
}

test('classifyCommand retorna estrutura completa', () => {
  const r = classifyCommand('Crie um sistema de inventário em Luau');
  assert.ok(r.entities && Array.isArray(r.entities.features));
  assert.ok(r.entities.features.includes('inventory'));
  assert.ok(typeof r.rationale === 'string');
});

test('INTENTS não contém heurístico local', () => {
  assert.ok(!Object.values(INTENTS).includes('heuristic'));
});
