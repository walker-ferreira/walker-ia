import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GitHubConnector } from '../connectors/github_connector.js';

/**
 * Fase 4.3 — Proteção de branches:
 *  - NUNCA force push (force: true proibido)
 *  - Preserva branches existentes: se ocupada e não fast-forward, gera nome novo
 *  - Jamais escreve em main/master (branch isolada + PR)
 */

function makeConnector(handler) {
  const gh = new GitHubConnector();
  gh.token = 'fake-token-for-tests';
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    const method = options.method || 'GET';
    calls.push({ url: u, method, body: options.body ? JSON.parse(options.body) : null });
    return handler(u, method, options);
  };
  return { gh, calls, restore: () => { globalThis.fetch = originalFetch; } };
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

test('NENHUMA chamada PATCH de ref usa force:true (proibido force push)', async () => {
  const { gh, calls, restore } = makeConnector((u, method) => {
    if (method === 'GET' && u.includes('/git/ref/heads/')) return json({}, 404);
    if (method === 'POST' && u.endsWith('/git/refs')) return json({ ref: 'refs/heads/walker/auto-sync' }, 201);
    return json({});
  });
  try {
    await gh.createBranchFromSha('o', 'r', 'walker/auto-sync', 'sha1');
    const patchCalls = calls.filter(c => c.method === 'PATCH');
    for (const c of patchCalls) {
      assert.notEqual(c.body?.force, true, `PATCH ${c.url} não pode usar force:true`);
    }
    const pushForceTrue = calls.filter(c => c.body && c.body.force === true);
    assert.equal(pushForceTrue.length, 0, 'nenhum payload pode conter force:true');
  } finally {
    restore();
  }
});

test('Código-fonte do conector não contém force:true (guarda estática)', () => {
  const src = fs_read('connectors/github_connector.js');
  assert.equal(
    /force:\s*true/.test(src),
    false,
    'github_connector.js não deve conter force: true em lugar nenhum'
  );
});

test('Branch ocupada e não-fast-forward => cria nome alternativo, preservando a original', async () => {
  const existing = new Set(['walker/auto-sync']);
  const created = [];
  const { gh, calls, restore } = makeConnector((u, method, options) => {
    if (method === 'GET' && u.includes('/git/ref/heads/')) {
      const name = u.split('/git/ref/heads/')[1];
      return existing.has(name) ? json({ ref: `refs/heads/${name}` }) : json({}, 404);
    }
    if (method === 'GET' && u.includes('/compare/')) {
      // não é ancestral => status divergent
      return json({ status: 'diverged' });
    }
    if (method === 'POST' && u.endsWith('/git/refs')) {
      const ref = JSON.parse(options.body || '{}').ref;
      created.push(ref);
      existing.add(ref.replace('refs/heads/', ''));
      return json({ ref }, 201);
    }
    return json({});
  });
  try {
    const name = await gh.createBranchFromSha('o', 'r', 'walker/auto-sync', 'newsha');
    assert.notEqual(name, 'walker/auto-sync', 'não deve sobrescrever a branch ocupada');
    assert.ok(name.startsWith('walker/auto-sync-'), `gera nome alternativo, recebido: ${name}`);
    assert.ok(existing.has('walker/auto-sync'), 'branch original permanece intacta');
  } finally {
    restore();
  }
});

test('Branch ocupada E fast-forward => atualiza com force:false (sem perder commits)', async () => {
  const { gh, calls, restore } = makeConnector((u, method) => {
    if (method === 'GET' && u.includes('/git/ref/heads/')) return json({ ref: 'refs/heads/w' });
    if (method === 'GET' && u.includes('/compare/')) return json({ status: 'ahead' });
    if (method === 'PATCH') return json({ ref: 'refs/heads/w' });
    return json({});
  });
  try {
    const name = await gh.createBranchFromSha('o', 'r', 'walker/auto-sync', 'descendant');
    assert.equal(name, 'walker/auto-sync');
    const patch = calls.find(c => c.method === 'PATCH');
    assert.ok(patch, 'deve atualizar a ref');
    assert.equal(patch.body.force, false, 'atualização deve ser force:false');
  } finally {
    restore();
  }
});

test('Exaustão de nomes => erro explícito, sem tocar em nenhuma branch', async () => {
  const { gh, calls, restore } = makeConnector((u, method) => {
    if (method === 'GET' && u.includes('/git/ref/heads/')) return json({ ref: 'x' });
    if (method === 'GET' && u.includes('/compare/')) return json({ status: 'diverged' });
    return json({});
  });
  try {
    await assert.rejects(
      () => gh.createBranchFromSha('o', 'r', 'walker/auto-sync', 'sha'),
      /sem force push/,
      'deve falhar explicitamente em vez de forçar'
    );
    const patches = calls.filter(c => c.method === 'PATCH');
    assert.equal(patches.length, 0, 'nenhuma atualização de ref deve ocorrer');
  } finally {
    restore();
  }
});

test('commitAndPushFiles nunca escreve direto na branch base (main)', async () => {
  const { gh, calls, restore } = makeConnector((u, method) => {
    if (u.includes('/git/refs/heads/main') && method === 'GET') return json({ object: { sha: 'base-sha' } });
    if (u.includes('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree')) return json({ tree: [] });
    if (method === 'POST' && u.endsWith('/git/blobs')) return json({ sha: 'blob1' });
    if (method === 'POST' && u.endsWith('/git/trees')) return json({ sha: 'tree1' });
    if (method === 'POST' && u.endsWith('/git/commits')) return json({ sha: 'commit1' });
    if (method === 'GET' && u.includes('/git/ref/heads/')) return json({}, 404);
    if (method === 'POST' && u.endsWith('/git/refs')) return json({ ref: 'refs/heads/walker/auto-sync' }, 201);
    if (u.includes('/pulls?state=open')) return json([]);
    if (method === 'POST' && u.endsWith('/pulls')) return json({ number: 1, html_url: 'http://x/1' }, 201);
    return json({});
  });
  try {
    const res = await gh.commitAndPushFiles({
      owner: 'o', repo: 'r', branch: 'main',
      files: [{ path: 'src/a.luau', content: 'novo conteúdo' }],
      message: 'teste', taskId: 't1'
    });
    assert.equal(res.branch, 'walker/auto-sync', 'envio vai para branch isolada');
    // Nenhum PATCH/PUT pode atingir refs/heads/main
    const touchingMain = calls.filter(c =>
      (c.method === 'PATCH' || c.method === 'PUT') && c.url.includes('/git/refs/heads/main')
    );
    assert.equal(touchingMain.length, 0, 'main jamais deve ser atualizada');
  } finally {
    restore();
  }
});

function fs_read(p) {
  return fs.readFileSync(p, 'utf-8');
}
