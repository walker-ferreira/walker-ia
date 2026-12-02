import test from 'node:test';
import assert from 'node:assert/strict';
import { PullRequestReviewer } from '../core/pr_reviewer.js';

function fakeReview(overrides = {}) {
  return {
    number: 8,
    headSha: 'headsha',
    verdict: 'ready',
    conflicts: false,
    reasons: [],
    approvals: 1,
    ...overrides
  };
}

function makeReviewer({ reviewData = fakeReview(), mergeResult = { merged: true, sha: 'x' }, permissions = { 'git:pr': true, 'git:merge': true }, updateResult } = {}) {
  const calls = { review: 0, merge: 0, update: 0, autonomy: 0 };
  const connector = {
    async reviewPullRequest() { calls.review += 1; return reviewData; },
    async mergePullRequest(args) { calls.merge += 1; return mergeResult; },
    async updatePullRequestBranch() { calls.update += 1; return updateResult || { updated: true }; }
  };
  const authorization = {
    check(projectId, perm) {
      return { allowed: permissions[perm] === true };
    }
  };
  const autonomy = {
    async checkPermission() { calls.autonomy += 1; return { allowed: true }; }
  };
  const reviewer = new PullRequestReviewer({
    connector, authorization, autonomy,
    projectIdResolver: () => 'o/r'
  });
  return { reviewer, calls };
}

test('PullRequestReviewer: gate nega sem git:merge', () => {
  const { reviewer } = makeReviewer({ permissions: { 'git:pr': true } });
  const gate = reviewer.evaluateMergeGate({ owner: 'o', repo: 'r' });
  assert.equal(gate.allowed, false);
  assert.deepEqual(gate.missing, ['git:merge']);
});

test('PullRequestReviewer: gate falha fechado sem authorization', () => {
  const reviewer = new PullRequestReviewer({ connector: {}, authorization: null });
  const gate = reviewer.evaluateMergeGate({ owner: 'o', repo: 'r' });
  assert.equal(gate.allowed, false);
});

test('PullRequestReviewer: dryRun não chama merge mesmo com gate liberado', async () => {
  const { reviewer, calls } = makeReviewer();
  const result = await reviewer.reviewAndMerge({ owner: 'o', repo: 'r', number: 8, dryRun: true });
  assert.equal(result.dryRun, true);
  assert.equal(result.ready, true);
  assert.equal(calls.merge, 0);
});

test('PullRequestReviewer: gate negado impede chamada de merge', async () => {
  const { reviewer, calls } = makeReviewer({ permissions: {} });
  const result = await reviewer.reviewAndMerge({ owner: 'o', repo: 'r', number: 8 });
  assert.equal(result.merged, false);
  assert.equal(result.blocked, true);
  assert.equal(calls.merge, 0);
});

test('PullRequestReviewer: resolve conflitos e reporta resolução real', async () => {
  const conflicting = fakeReview({ conflicts: true, verdict: 'blocked' });
  let calls = 0;
  const connector = {
    async reviewPullRequest() {
      calls += 1;
      return calls === 1 ? conflicting : fakeReview({ conflicts: false });
    },
    async updatePullRequestBranch() { return { updated: true, pending: false }; },
    async mergePullRequest() { return { merged: false, blocked: true }; }
  };
  const reviewer = new PullRequestReviewer({
    connector,
    authorization: { check: () => ({ allowed: true }) },
    projectIdResolver: () => 'o/r'
  });
  const result = await reviewer.resolveConflicts({ owner: 'o', repo: 'r', number: 8 });
  assert.equal(result.attempted, true);
  assert.equal(result.resolved, true);
});

test('PullRequestReviewer: conflito não resolvido é reportado honestamente', async () => {
  const connector = {
    async reviewPullRequest() { return fakeReview({ conflicts: true, verdict: 'blocked' }); },
    async updatePullRequestBranch() { return { updated: false, message: 'conflito manual' }; }
  };
  const reviewer = new PullRequestReviewer({
    connector,
    authorization: { check: () => ({ allowed: true }) },
    projectIdResolver: () => 'o/r'
  });
  const result = await reviewer.resolveConflicts({ owner: 'o', repo: 'r', number: 8 });
  assert.equal(result.resolved, false);
  assert.equal(result.requiresManualResolution, true);
});
