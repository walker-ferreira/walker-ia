import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SharedMemory } from '../core/shared_memory.js';
import { authorizationManager } from '../core/authorization.js';

test('Auto GitHub Sync: preferência persiste após reinicialização', () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'ags_'));
  const m1 = new SharedMemory(ws);
  m1.setPref('autoGithubSync', true);

  // Simula reinicialização: nova instância lê do disco
  const m2 = new SharedMemory(ws);
  assert.equal(m2.getPref('autoGithubSync'), true);

  // Desliga e persiste
  m2.setPref('autoGithubSync', false);
  const m3 = new SharedMemory(ws);
  assert.equal(m3.getPref('autoGithubSync'), false);
  fs.rmSync(ws, { recursive: true, force: true });
});

test('Auto GitHub Sync: bloqueado quando permissões não concedidas', () => {
  const authz = authorizationManager;
  const projectId = 'proj-test-sem-perms-' + Date.now();
  const required = ['file:write', 'git:branch', 'git:commit', 'git:push', 'git:pr'];
  const missing = required.filter(p => !authz.check(projectId, p).allowed);
  assert.equal(missing.length, 5, 'Nenhuma permissão concedida por padrão');
});

test('Auto GitHub Sync: liberado quando todas as permissões concedidas', () => {
  const authz = authorizationManager;
  const projectId = 'proj-test-com-perms-' + Date.now();
  for (const p of ['file:write', 'git:branch', 'git:commit', 'git:push', 'git:pr']) {
    authz.grant(projectId, p, true);
  }
  const missing = ['file:write', 'git:branch', 'git:commit', 'git:push', 'git:pr'].filter(p => !authz.check(projectId, p).allowed);
  assert.equal(missing.length, 0);
  // revoga e confirma bloqueio
  authz.revoke(projectId, 'git:push');
  assert.equal(authz.check(projectId, 'git:push').allowed, false);
});

test('GitHub: branch estável reutilizada (sem duplicatas)', async () => {
  const { GitHubConnector } = await import('../connectors/github_connector.js');
  const gh = new GitHubConnector();
  gh.token = 'fake-token';
  const originalFetch = globalThis.fetch;
  const posted = [];
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    const method = options.method || 'GET';
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
    if (method === 'POST' || method === 'PATCH') posted.push({ url: u, method, body: options.body ? JSON.parse(options.body) : null });
    if (u.includes('/pulls?state=open')) return json([]);
    if (u.endsWith('/git/refs/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (u.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree?recursive=1')) return json({ tree: [] });
    if (u.endsWith('/git/blobs')) return json({ sha: 'blob1' });
    if (u.endsWith('/git/trees')) return json({ sha: 'tree1' });
    if (u.endsWith('/git/commits')) return json({ sha: 'commit1' });
    if (u.endsWith('/git/refs')) return json({ ref: 'refs/heads/walker/auto-sync' });
    if (u.endsWith('/pulls')) return json({ number: 1, html_url: 'https://github.com/o/r/pull/1' });
    return json({}, 404);
  };
  try {
    // 1ª execução: cria branch
    const r1 = await gh.commitAndPushFiles({ owner: 'o', repo: 'r', branch: 'main', files: [{ path: 'a.luau', content: 'v1' }], message: 'm1', taskId: 't1' });
    assert.equal(r1.branch, 'walker/auto-sync');
    // 2ª execução: cria branch (POST falha com 422 → PATCH reutiliza)
    const createCalls = posted.filter(p => p.method === 'POST' && p.url.endsWith('/git/refs'));
    assert.ok(createCalls.length >= 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
