import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubConnector, computeGitBlobSha, isSafeRepoPath } from '../connectors/github_connector.js';

const ORIGINAL_TOKEN = process.env.GITHUB_TOKEN;
const ORIGINAL_GH_TOKEN = process.env.GH_TOKEN;

function withoutToken() {
  delete process.env.GITHUB_TOKEN;
  delete process.env.GH_TOKEN;
}

function restoreEnv() {
  if (ORIGINAL_TOKEN === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = ORIGINAL_TOKEN;
  if (ORIGINAL_GH_TOKEN === undefined) delete process.env.GH_TOKEN;
  else process.env.GH_TOKEN = ORIGINAL_GH_TOKEN;
}

test('computeGitBlobSha calcula o SHA de blob Git exatamente como o Git', () => {
  // Valor de referência: echo -n "hello" | git hash-object --stdin
  assert.equal(computeGitBlobSha('hello'), 'b6fc4c620b67d95f953a5c1c1230aaab5db5a1b0');
  assert.equal(computeGitBlobSha(''), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  assert.notEqual(computeGitBlobSha('a'), computeGitBlobSha('b'));
});

test('Sem token, o conector falha explicitamente e nunca simula commit', async () => {
  withoutToken();
  try {
    const gh = new GitHubConnector();
    assert.equal(gh.isConfigured(), false);

    await assert.rejects(
      () => gh.commitAndPushFiles({
        owner: 'owner', repo: 'repo', branch: 'main',
        files: [{ path: 'a.luau', content: 'print(1)' }],
        message: 'teste'
      }),
      /GitHub não configurado/
    );

    await assert.rejects(
      () => gh.createPullRequest({ owner: 'owner', repo: 'repo', title: 't', body: 'b', head: 'x' }),
      /GitHub não configurado/
    );
  } finally {
    restoreEnv();
  }
});

test('Diff real: conteúdo idêntico ao remoto não cria commit', async () => {
  const content = 'print("igual")';
  const calls = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), method: options.method || 'GET' });
    const u = String(url);
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });

    if (u.endsWith('/git/refs/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (u.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree?recursive=1')) {
      return json({ tree: [{ path: 'a.luau', type: 'blob', sha: computeGitBlobSha(content) }] });
    }
    return json({ message: 'não deveria ser chamado' }, 500);
  };

  try {
    const gh = new GitHubConnector();
    gh.token = 'fake-token-for-diff-test';
    const result = await gh.commitAndPushFiles({
      owner: 'owner', repo: 'repo', branch: 'main',
      files: [{ path: 'a.luau', content }],
      message: 'sem mudanças',
      taskId: 'task_1'
    });

    assert.equal(result.changed, false);
    assert.equal(result.mode, 'no_changes');
    assert.deepEqual(result.filesPushed, []);
    assert.equal(calls.some(c => c.method === 'POST'), false, 'Nenhum POST deve ocorrer sem alterações');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Alteração real gera commit em branch isolada e Pull Request', async () => {
  const originalFetch = globalThis.fetch;
  const posted = [];

  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    const method = options.method || 'GET';
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
    if (method === 'POST') posted.push({ url: u, body: options.body ? JSON.parse(options.body) : null });

    if (u.endsWith('/git/refs/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (u.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree?recursive=1')) {
      return json({ tree: [{ path: 'a.luau', type: 'blob', sha: computeGitBlobSha('conteudo antigo') }] });
    }
    if (u.endsWith('/git/blobs')) return json({ sha: 'novo-blob' });
    if (u.endsWith('/git/trees')) return json({ sha: 'nova-tree' });
    if (u.endsWith('/git/commits')) return json({ sha: 'novo-commit' });
    if (u.endsWith('/git/refs')) return json({ ref: 'refs/heads/walker/task_2' });
    if (u.endsWith('/pulls')) {
      return json({ number: 42, html_url: 'https://github.com/owner/repo/pull/42' });
    }
    return json({ message: 'rota inesperada' }, 500);
  };

  try {
    const gh = new GitHubConnector();
    gh.token = 'fake-token-for-push-test';
    const result = await gh.commitAndPushFiles({
      owner: 'owner', repo: 'repo', branch: 'main',
      files: [{ path: 'a.luau', content: 'conteudo novo' }],
      message: 'feat: teste real',
      taskId: 'task_2'
    });

    assert.equal(result.changed, true);
    assert.deepEqual(result.filesPushed, ['a.luau']);
    assert.equal(result.branch, 'walker/auto-sync');
    assert.equal(result.baseBranch, 'main');
    assert.equal(result.pullRequest.created, true);
    assert.equal(result.pullRequest.number, 42);

    // A branch principal nunca é atualizada diretamente (sem PATCH em refs/heads/main)
    const patchedMain = posted.some(p => p.method === 'PATCH' || p.url.includes('/git/refs/heads/main'));
    assert.equal(patchedMain, false, 'Não deve haver escrita direta na branch principal');

    const refPost = posted.find(p => p.url.endsWith('/git/refs'));
    assert.equal(refPost.body.ref, 'refs/heads/walker/auto-sync');
    assert.equal(refPost.body.sha, 'novo-commit');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('isSafeRepoPath bloqueia segredos, dados locais e travessia de diretório', () => {
  assert.equal(isSafeRepoPath('src/server/CombatService.server.luau'), true);
  assert.equal(isSafeRepoPath('.github/workflows/walker-ci.yml'), true);
  assert.equal(isSafeRepoPath('.env'), false);
  assert.equal(isSafeRepoPath('.env.production'), false);
  assert.equal(isSafeRepoPath('data/memory.json'), false);
  assert.equal(isSafeRepoPath('backups/v2/index.js'), false);
  assert.equal(isSafeRepoPath('node_modules/x/index.js'), false);
  assert.equal(isSafeRepoPath('../fora.txt'), false);
  assert.equal(isSafeRepoPath('src/../../fora.txt'), false);
  assert.equal(isSafeRepoPath('/etc/passwd'), false);
  assert.equal(isSafeRepoPath('C:\\Windows\\system.ini'), false);
  assert.equal(isSafeRepoPath('src\\server\\ok.luau'), true);
});

test('Push nunca envia segredos nem sobrescreve workflows existentes', async () => {
  const originalFetch = globalThis.fetch;
  const posted = [];

  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    const method = options.method || 'GET';
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
    if (method === 'POST') posted.push({ url: u, body: options.body ? JSON.parse(options.body) : null });

    if (u.endsWith('/git/refs/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (u.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree?recursive=1')) {
      return json({ tree: [
        { path: 'src/ok.luau', type: 'blob', sha: computeGitBlobSha('antigo') },
        { path: '.github/workflows/walker-ci.yml', type: 'blob', sha: computeGitBlobSha('CI ORIGINAL') }
      ] });
    }
    if (u.endsWith('/git/blobs')) return json({ sha: 'blob-novo' });
    if (u.endsWith('/git/trees')) return json({ sha: 'tree-nova' });
    if (u.endsWith('/git/commits')) return json({ sha: 'commit-novo' });
    if (u.endsWith('/git/refs')) return json({ ref: 'refs/heads/walker/seguranca' });
    if (u.endsWith('/pulls')) return json({ number: 7, html_url: 'https://github.com/owner/repo/pull/7' });
    return json({ message: 'rota inesperada' }, 500);
  };

  try {
    const gh = new GitHubConnector();
    gh.token = 'fake-token-for-protection-test';
    const result = await gh.commitAndPushFiles({
      owner: 'owner', repo: 'repo', branch: 'main',
      files: [
        { path: 'src/ok.luau', content: 'novo' },
        { path: '.env', content: 'GITHUB_TOKEN=segredo' },
        { path: '.github/workflows/walker-ci.yml', content: 'stub do agente' },
        { path: 'data/memory.json', content: '{}' },
        { path: '../fora.txt', content: 'x' }
      ],
      message: 'teste de proteção',
      taskId: 'seguranca'
    });

    assert.equal(result.changed, true);
    assert.deepEqual(result.filesPushed, ['src/ok.luau']);
    assert.ok(result.skippedProtected.includes('.env'));
    assert.ok(result.skippedProtected.includes('.github/workflows/walker-ci.yml'));
    assert.ok(result.skippedProtected.includes('data/memory.json'));
    assert.ok(result.skippedProtected.includes('../fora.txt'));

    // Nenhum blob de segredo/workflow foi criado
    const blobBodies = posted.filter(p => p.url.endsWith('/git/blobs')).map(p => p.body.content);
    assert.deepEqual(blobBodies, ['novo']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Se apenas arquivos protegidos mudaram, nenhum commit é criado', async () => {
  const originalFetch = globalThis.fetch;
  const posted = [];

  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    const method = options.method || 'GET';
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
    if (method === 'POST') posted.push({ url: u, body: options.body ? JSON.parse(options.body) : null });

    if (u.endsWith('/git/refs/heads/main')) return json({ object: { sha: 'base-sha' } });
    if (u.endsWith('/git/commits/base-sha')) return json({ tree: { sha: 'base-tree' } });
    if (u.includes('/git/trees/base-tree?recursive=1')) return json({ tree: [] });
    return json({ message: 'rota inesperada' }, 500);
  };

  try {
    const gh = new GitHubConnector();
    gh.token = 'fake-token-for-protection-test';
    const result = await gh.commitAndPushFiles({
      owner: 'owner', repo: 'repo', branch: 'main',
      files: [
        { path: '.env', content: 'segredo' },
        { path: '.github/workflows/walker-ci.yml', content: 'stub' }
      ],
      message: 'nada seguro',
      taskId: 'seguranca_2'
    });

    assert.equal(result.changed, false);
    assert.equal(result.mode, 'no_changes');
    assert.deepEqual(result.filesPushed, []);
    assert.equal(posted.length, 0, 'Nenhum POST deve ocorrer');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
