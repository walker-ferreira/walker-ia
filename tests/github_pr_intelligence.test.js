import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubConnector } from '../connectors/github_connector.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

function mockConnector(handler) {
  const gh = new GitHubConnector();
  gh.token = 'fake-token-tests';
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

const PR = {
  number: 8,
  title: 'PR teste',
  state: 'open',
  draft: false,
  mergeable: true,
  mergeable_state: 'clean',
  head: { ref: 'walker/task_1', sha: 'headsha' },
  base: { ref: 'main', sha: 'basesha' },
  commits: 1,
  changed_files: 1,
  additions: 10,
  deletions: 2,
  html_url: 'https://example/pr/8'
};

function baseHandler({ pr = PR, routes = {} } = {}) {
  return (u, method) => {
    for (const [pattern, value] of Object.entries(routes)) {
      if (new RegExp(pattern).test(u)) return typeof value === 'function' ? value(u, method) : value;
    }
    if (u.includes('/pulls/8/files')) return json([]);
    if (u.includes('/pulls/8/reviews')) return json([{ user: { login: 'alice' }, state: 'APPROVED', submitted_at: '2026-01-01' }]);
    if (u.includes('/pulls/8/comments')) return json([]);
    if (u.includes('/issues/8/comments')) return json([]);
    if (u.includes('/check-runs')) return json({ check_runs: [{ name: 'ci', status: 'completed', conclusion: 'success' }] });
    if (u.includes('/commits/headsha/status')) return json({ state: 'success', statuses: [] });
    if (/\/pulls\/8$/.test(u) && method === 'GET') return json(pr);
    return json({ message: 'not found' }, 404);
  };
}

test('reviewPullRequest: PR limpo com aprovação é ready', async () => {
  const { gh, restore } = mockConnector(baseHandler());
  try {
    const review = await gh.reviewPullRequest('o', 'r', 8);
    assert.equal(review.verdict, 'ready');
    assert.equal(review.approvals, 1);
    assert.equal(review.conflicts, false);
  } finally { restore(); }
});

test('reviewPullRequest: check falhando bloqueia e lista motivo', async () => {
  const { gh, restore } = mockConnector(baseHandler({
    routes: { 'check-runs': () => json({ check_runs: [{ name: 'ci', status: 'completed', conclusion: 'failure' }] }) }
  }));
  try {
    const review = await gh.reviewPullRequest('o', 'r', 8);
    assert.equal(review.verdict, 'blocked');
    assert.equal(review.checks.failing, 1);
    assert.ok(review.reasons.some(r => /falha/i.test(r)));
  } finally { restore(); }
});

test('reviewPullRequest: mergeable=false vira conflito bloqueado', async () => {
  const { gh, restore } = mockConnector(baseHandler({ pr: { ...PR, mergeable: false, mergeable_state: 'dirty' } }));
  try {
    const review = await gh.reviewPullRequest('o', 'r', 8);
    assert.equal(review.conflicts, true);
    assert.equal(review.verdict, 'blocked');
  } finally { restore(); }
});

test('mergePullRequest: recusa quando não está ready e NÃO chama endpoint de merge', async () => {
  const { gh, calls, restore } = mockConnector(baseHandler({
    routes: { '/pulls/8/reviews': () => json([]) }
  }));
  try {
    const result = await gh.mergePullRequest({ owner: 'o', repo: 'r', number: 8, requiredApprovals: 1 });
    assert.equal(result.merged, false);
    assert.equal(result.blocked, true);
    assert.equal(calls.some(c => c.url.includes('/merge')), false);
  } finally { restore(); }
});

test('mergePullRequest: PR ready faz merge com sha esperado e sem force', async () => {
  const { gh, calls, restore } = mockConnector(baseHandler({
    routes: { '/pulls/8/merge': () => json({ merged: true, sha: 'mergesha', message: 'ok' }) }
  }));
  try {
    const result = await gh.mergePullRequest({ owner: 'o', repo: 'r', number: 8, expectedHeadSha: 'headsha' });
    assert.equal(result.merged, true);
    const mergeCall = calls.find(c => c.url.includes('/pulls/8/merge'));
    assert.ok(mergeCall);
    assert.equal(mergeCall.body.sha, 'headsha');
    assert.equal(mergeCall.body.merge_method, 'squash');
    assert.ok(!('force' in mergeCall.body));
  } finally { restore(); }
});

test('mergePullRequest: head mudou desde a revisão aborta sem merge', async () => {
  const { gh, calls, restore } = mockConnector(baseHandler());
  try {
    const result = await gh.mergePullRequest({ owner: 'o', repo: 'r', number: 8, expectedHeadSha: 'outro' });
    assert.equal(result.merged, false);
    assert.match(result.reason, /head do PR mudou/i);
    assert.equal(calls.some(c => c.url.includes('/pulls/8/merge')), false);
  } finally { restore(); }
});

test('mergePullRequest: gate de autorização negado impede merge', async () => {
  const { gh, calls, restore } = mockConnector(baseHandler());
  try {
    const result = await gh.mergePullRequest({
      owner: 'o', repo: 'r', number: 8,
      authorize: async () => ({ allowed: false, reason: 'sem git:merge' })
    });
    assert.equal(result.merged, false);
    assert.match(result.reason, /git:merge/);
    assert.equal(calls.some(c => c.url.includes('/pulls/8/merge')), false);
  } finally { restore(); }
});

test('updatePullRequestBranch: usa PUT update-branch com expected head', async () => {
  const { gh, calls, restore } = mockConnector((u) => {
    if (u.includes('/update-branch')) return json({ message: 'updating' }, 202);
    return json({});
  });
  try {
    const result = await gh.updatePullRequestBranch({ owner: 'o', repo: 'r', number: 8, expectedHeadSha: 'headsha' });
    assert.equal(result.updated, true);
    const c = calls.find(x => x.url.includes('/update-branch'));
    assert.equal(c.method, 'PUT');
    assert.equal(c.body.expected_head_sha, 'headsha');
  } finally { restore(); }
});

test('commitToExistingBranch: cria commit com parent da head e force=false', async () => {
  const { gh, calls, restore } = mockConnector((u, method) => {
    if (u.includes('/git/ref/heads/')) return json({ object: { sha: 'oldhead' } });
    if (u.includes('/git/commits/oldhead')) return json({ tree: { sha: 'basetree' } });
    if (u.includes('/git/trees/basetree')) return json({ tree: [] });
    if (u.endsWith('/git/blobs')) return json({ sha: 'blobsha' });
    if (u.endsWith('/git/trees')) return json({ sha: 'newtree' });
    if (u.endsWith('/git/commits')) return json({ sha: 'newcommit' });
    if (u.includes('/git/refs/heads/')) return json({ object: { sha: 'newcommit' } });
    return json({});
  });
  try {
    const result = await gh.commitToExistingBranch({
      owner: 'o', repo: 'r', branch: 'walker/task_1',
      files: [{ path: 'src/a.luau', content: 'return {}' }],
      message: 'fix: correções'
    });
    assert.equal(result.changed, true);
    assert.equal(result.commitSha, 'newcommit');
    const commitCall = calls.find(c => c.url.endsWith('/git/commits') && c.method === 'POST');
    assert.deepEqual(commitCall.body.parents, ['oldhead']);
    const patch = calls.find(c => c.url.includes('/git/refs/heads/') && c.method === 'PATCH');
    assert.equal(patch.body.force, false);
  } finally { restore(); }
});

test('commitToExistingBranch: recusa escrever em main/master', async () => {
  const { gh, restore } = mockConnector(() => json({}));
  try {
    await assert.rejects(
      () => gh.commitToExistingBranch({ owner: 'o', repo: 'r', branch: 'main', files: [] }),
      /branch principal/i
    );
  } finally { restore(); }
});
