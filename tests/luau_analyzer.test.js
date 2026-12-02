import test from 'node:test';
import assert from 'node:assert/strict';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

test('LuauAnalyzer detecta e corrige loop infinito sem yield', () => {
  const badCode = `
while true do
    print("tick")
end
`;
  const result = LuauAnalyzer.analyze(badCode, 'test.luau');
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.code === 'LUAU_INFINITE_LOOP'));

  const fixed = LuauAnalyzer.applyAutoFixes(badCode, result.issues);
  const reCheck = LuauAnalyzer.analyze(fixed, 'test.luau');
  assert.equal(reCheck.errors.some(e => e.code === 'LUAU_INFINITE_LOOP'), false);
});

test('LuauAnalyzer detecta e corrige API obsoleta :connect', () => {
  const legacyCode = `
Players.PlayerAdded:connect(function(p)
    print(p.Name)
end)
`;
  const result = LuauAnalyzer.analyze(legacyCode, 'legacy.luau');
  assert.ok(result.warnings.some(w => w.code === 'ROBLOX_DEPRECATED_CONNECT'));

  const fixed = LuauAnalyzer.applyAutoFixes(legacyCode, result.issues);
  assert.ok(fixed.includes(':Connect('));
});

test('LuauAnalyzer detecta bloco aberto sem end', () => {
  const brokenCode = `
local function calculateScore()
    local x = 10
    return x * 2
`;
  const result = LuauAnalyzer.analyze(brokenCode, 'broken.luau');
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(e => e.code === 'LUAU_UNCLOSED_BLOCK'));

  const fixed = LuauAnalyzer.applyAutoFixes(brokenCode, result.issues);
  const reCheck = LuauAnalyzer.analyze(fixed, 'broken.luau');
  assert.equal(reCheck.errors.some(e => e.code === 'LUAU_UNCLOSED_BLOCK'), false);
});
