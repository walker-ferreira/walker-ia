import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveProjectId,
  evaluateAutoSyncGate,
  REQUIRED_AUTO_SYNC_PERMISSIONS
} from '../core/authorization.js';

/**
 * Fase 4.3 — causa raiz do "Auto GitHub Sync não envia":
 * o pipeline usava `contextBus.projectName` (instável: "Untitled Project"
 * antes de carregar o repo, nome do repo depois), então a permissão concedida
 * na UI era gravada em um ID e verificada em outro. Estes testes fixam o
 * contrato do projectId canônico e do gate de push.
 */

test('projectId canônico é owner/repo explícito', () => {
  assert.equal(resolveProjectId({ owner: 'acme', repo: 'game' }), 'acme/game');
  assert.equal(resolveProjectId({ owner: 'walker-ferreira', repo: 'SKY-HATCH-LEGENDS' }), 'walker-ferreira/SKY-HATCH-LEGENDS');
});

test('projectId canônico usa o ambiente quando não há override', () => {
  const oldOwner = process.env.GITHUB_OWNER;
  const oldRepo = process.env.GITHUB_DEFAULT_REPO;
  try {
    process.env.GITHUB_OWNER = 'env-owner';
    process.env.GITHUB_DEFAULT_REPO = 'env-repo';
    assert.equal(resolveProjectId(), 'env-owner/env-repo');
    // O mesmo ID é usado pela rota da UI e pelo pipeline: independente do
    // estado do contextBus (não recebe projectName).
    assert.equal(resolveProjectId({ owner: 'env-owner', repo: 'env-repo' }), resolveProjectId());
  } finally {
    if (oldOwner === undefined) delete process.env.GITHUB_OWNER; else process.env.GITHUB_OWNER = oldOwner;
    if (oldRepo === undefined) delete process.env.GITHUB_DEFAULT_REPO; else process.env.GITHUB_DEFAULT_REPO = oldRepo;
  }
});

function makeCheck(granted) {
  return (projectId, permission) => ({ allowed: granted.includes(permission) });
}

test('gate libera Auto GitHub Sync com preferência + autonomia + 5 permissões', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: true,
    autonomyLevel: 'high',
    projectId: 'owner/repo',
    manualPush: false,
    check: makeCheck(REQUIRED_AUTO_SYNC_PERMISSIONS)
  });
  assert.equal(gate.permsOk, true);
  assert.deepEqual(gate.missing, []);
  assert.equal(gate.autoPush, true);
  assert.equal(gate.pushRequested, true);
});

test('gate bloqueia Auto GitHub Sync sem preferência persistida', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: false,
    autonomyLevel: 'high',
    projectId: 'owner/repo',
    manualPush: false,
    check: makeCheck(REQUIRED_AUTO_SYNC_PERMISSIONS)
  });
  assert.equal(gate.autoPush, false);
  assert.equal(gate.pushRequested, false);
});

test('gate reporta as permissões faltantes (não envia sem autorização)', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: true,
    autonomyLevel: 'high',
    projectId: 'owner/repo',
    manualPush: false,
    check: makeCheck(['file:write', 'git:branch', 'git:commit', 'git:pr'])
  });
  assert.equal(gate.autoPush, false);
  assert.equal(gate.pushRequested, false);
  assert.deepEqual(gate.missing, ['git:push']);
});

test('gate respeita autonomia restrita (pede aprovação, não envia)', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: true,
    autonomyLevel: 'restricted',
    projectId: 'owner/repo',
    manualPush: false,
    check: makeCheck(REQUIRED_AUTO_SYNC_PERMISSIONS)
  });
  assert.equal(gate.autonomyAllows, false);
  assert.equal(gate.autoPush, false);
});

test('push manual é autorização explícita e desliga o modo automático', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: true,
    autonomyLevel: 'high',
    projectId: 'owner/repo',
    manualPush: true,
    check: makeCheck([]) // sem permissões persistentes
  });
  assert.equal(gate.autoPush, false);
  assert.equal(gate.pushRequested, true);
});

test('Auto GitHub Sync sem token configurado é bloqueado (não estoura erro)', () => {
  const gate = evaluateAutoSyncGate({
    autoSyncPref: true,
    autonomyLevel: 'high',
    projectId: 'owner/repo',
    manualPush: false,
    githubConfigured: false,
    check: makeCheck(REQUIRED_AUTO_SYNC_PERMISSIONS)
  });
  assert.equal(gate.permsOk, true);
  assert.equal(gate.githubConfigured, false);
  assert.equal(gate.autoPush, false);
  assert.equal(gate.pushRequested, false);
});
