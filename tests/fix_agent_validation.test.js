import test from 'node:test';
import assert from 'node:assert/strict';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';
import { fixAgent } from '../agents/fix_agent.js';
import { ContextBus } from '../core/context_bus.js';

/**
 * Fase 4.3 — "o agente não executa integralmente as correções solicitadas".
 * O fix_agent agora revalida com o compilador oficial e só marca como
 * resolvido o que realmente desapareceu.
 */

function makeBus(files, findings) {
  const store = new Map(Object.entries(files));
  return {
    findings,
    createCheckpoint() {},
    getFile: (p) => store.get(p) ?? null,
    setFile: (p, c) => store.set(p, c),
    recordFix: (r) => ({ ...r, id: `fix_${store.size}_${r.issueCode}` }),
    _store: store
  };
}

test('fix_agent corrige :connect e marca resolvido após revalidação', async () => {
  const bus = makeBus(
    { 'src/a.luau': 'Players.PlayerAdded:connect(function(p)\n    print(p.Name)\nend)\n' },
    [{ file: 'src/a.luau', code: 'ROBLOX_DEPRECATED_CONNECT', severity: 'warning', line: 1, message: 'connect obsoleto', resolved: false }]
  );

  const result = await fixAgent.fixFindings(bus);

  assert.equal(bus.findings[0].resolved, true);
  assert.equal(result.appliedFixesCount, 1);
  assert.ok(bus._store.get('src/a.luau').includes(':Connect('));
});

test('fix_agent NÃO marca resolvido quando a correção não elimina o problema', async () => {
  const bus = makeBus(
    { 'src/b.luau': 'foo = 1\nprint(foo)\n' },
    [{ file: 'src/b.luau', code: 'LUAU_GLOBAL_LEAK', severity: 'warning', line: 1, message: 'global sem local', resolved: false }]
  );

  const result = await fixAgent.fixFindings(bus);

  assert.equal(bus.findings[0].resolved, false, 'Apontamento não corrigido não pode ser dado como resolvido');
  assert.equal(result.appliedFixesCount, 0);
  assert.match(result.summary, /Nenhuma correção automática/);
});

test('balanceParens fecha parênteses em aberto', () => {
  const fixed = LuauAnalyzer.balanceParens('Players.PlayerAdded:Connect(function(p)\n    print(p.Name)\n');
  assert.ok(fixed.trimEnd().endsWith(')'));
});

test('balanceParens ignora parênteses dentro de strings e comentários', () => {
  const code = 'local s = "("\n-- comentário (\nlocal t = \'(\'\nprint(s, t)\n';
  assert.equal(LuauAnalyzer.balanceParens(code), code);
});

test('applyAutoFixes aplica sugestão oficial de LocalUnused (prefixo _)', () => {
  const code = 'local ReplicatedStorage = game:GetService("ReplicatedStorage")\nprint("ok")\n';
  const issues = [{
    code: 'OFFICIAL_LOCALUNUSED',
    severity: 'warning',
    line: 1,
    message: "[luau-analyze] Variable 'ReplicatedStorage' is never used; prefix with '_' to silence"
  }];
  const fixed = LuauAnalyzer.applyAutoFixes(code, issues);
  assert.ok(fixed.includes('local _ReplicatedStorage ='));
});

test('heurística não confunde chaves de tabela com atribuições globais', () => {
  const tableCode = 'local NetworkConfig = {}\nreturn {\n    SyncPlayerData = "SyncPlayerData",\n    PlayerAction = "PlayerAction"\n}\n';
  const tableResult = LuauAnalyzer.analyze(tableCode, 'NetworkConfig.luau');
  assert.equal(tableResult.issues.some(i => i.code === 'LUAU_GLOBAL_LEAK'), false);

  const realLeak = 'SyncPlayerData = "x"\nprint(SyncPlayerData)\n';
  const leakResult = LuauAnalyzer.analyze(realLeak, 'leak.luau');
  assert.equal(leakResult.issues.some(i => i.code === 'LUAU_GLOBAL_LEAK'), true);
});

test('findings idênticos são deduplicados (não inflam a contagem de correções)', () => {
  const bus = new ContextBus();
  const finding = { file: 'src/a.luau', code: 'OFFICIAL_LOCALUNUSED', line: 3, message: 'x', severity: 'warning', resolved: false };
  const a = bus.addFinding(finding);
  const b = bus.addFinding({ ...finding });
  assert.equal(a.id, b.id);
  assert.equal(bus.findings.length, 1);

  // Depois de resolvido, um novo apontamento igual pode ser registrado.
  a.resolved = true;
  bus.addFinding({ ...finding });
  assert.equal(bus.findings.length, 2);
});
