import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runStaticAudit } from '../../quality-engine/auditor.mjs';
import {
  verifyFileCreationClaim,
  verify3DModelClaim,
  verifyAgentExecutionClaim,
  verifyCodeFixClaim,
  verifyTestClaim,
  verifyProviderClaim,
  verifyFinalResponseClaim,
  evaluateFalseSuccessBatch
} from '../../quality-engine/false-success-detector.mjs';
import { runSystemDiagnostics } from '../../diagnostics/engine.mjs';
import { computeEvidenceScore } from '../../benchmarks/scorer.mjs';
import { collectPerformanceMetrics } from '../../performance/monitor.mjs';
import {
  sanitizeEnvContent,
  createBackup,
  verifyBackupIntegrity,
  compareWithBackup,
  rollbackFromBackup
} from '../../recovery/backup.mjs';
import { inspectOperationalIssues, runAutoRepair } from '../../recovery/auto-repair.mjs';
import { generateConsolidatedReports } from '../../reports/generator.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('Auditor estático identifica falhas reais em diretório temporário sem falsos positivos', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-audit-'));
  try {
    fs.writeFileSync(path.join(tmp, 'bad.js'), "import x from './missing.js';\neval('1+1');\nsetInterval(() => {}, 1000);\n", 'utf-8');
    const report = runStaticAudit(tmp);
    assert.ok(report.summary.total >= 3);
    assert.ok(report.findings.some(f => f.category === 'missing-import'));
    assert.ok(report.findings.some(f => f.category === 'security-eval'));
    assert.ok(report.findings.some(f => f.category === 'timer-leak'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Detector de falsos sucessos captura todas as 7 categorias de inconsistência', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-fsd-'));
  try {
    const missingFile = verifyFileCreationClaim({ claimedSuccess: true, filePath: path.join(tmp, 'nope.txt') });
    assert.equal(missingFile.falseSuccess, true);

    const badObj = path.join(tmp, 'bad.obj');
    fs.writeFileSync(badObj, 'not a valid obj mesh content here', 'utf-8');
    const bad3d = verify3DModelClaim({ claimedSuccess: true, modelPath: badObj });
    assert.equal(bad3d.falseSuccess, true);

    const idleAgent = verifyAgentExecutionClaim({ agentStatus: 'completed', executedTasks: [], logs: [] });
    assert.equal(idleAgent.falseSuccess, true);

    const fakeFix = verifyCodeFixClaim({ claimedFixed: true, beforeContent: 'a=1', afterContent: 'a=1', filePath: 'a.js' });
    assert.equal(fakeFix.falseSuccess, true);

    const fakeTest = verifyTestClaim({ declaredPassed: true, testsRun: 0, assertions: 0 });
    assert.equal(fakeTest.falseSuccess, true);

    const deadProvider = verifyProviderClaim({ listedAvailable: true, callAttempts: 3, callSuccesses: 0 });
    assert.equal(deadProvider.falseSuccess, true);

    const emptyEnd = verifyFinalResponseClaim({ executionEnded: true, finalResponse: '   ' });
    assert.equal(emptyEnd.falseSuccess, true);

    const batch = evaluateFalseSuccessBatch([missingFile, bad3d, idleAgent, fakeFix, fakeTest, deadProvider, emptyEnd]);
    assert.equal(batch.falseSuccessCount, 7);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Sistema de pontuação penaliza ausência de evidências e falsos sucessos', () => {
  const emptyScore = computeEvidenceScore({ benchmarkResults: [] });
  assert.equal(emptyScore.totalScore, 0);

  const partial = computeEvidenceScore({
    benchmarkResults: [
      { id: 'simple_chat', verified: true, falseSuccess: false },
      { id: 'test_execution', verified: true, falseSuccess: false }
    ],
    auditSummary: { critical: 0, high: 0, medium: 0 },
    falseSuccessSummary: { falseSuccessCount: 1 },
    performanceSnapshot: { apiLatencyMs: 50, systemRamUsedPct: 60 }
  });
  assert.ok(partial.totalScore > 0 && partial.totalScore < 100);
});

test('Diagnostic Engine classifica subsistemas sem inventar status online quando offline', async () => {
  const diag = await runSystemDiagnostics({ rootDir: ROOT_DIR, baseUrl: 'http://127.0.0.1:59999' });
  assert.equal(diag.backendOnline, false);
  assert.ok(diag.subsystems.length >= 20);
  const backend = diag.subsystems.find(s => s.name === 'Backend');
  assert.equal(backend.status, 'indisponível');
});

test('Performance Engine coleta métricas reais de hardware e processo', async () => {
  const perf = await collectPerformanceMetrics({ rootDir: ROOT_DIR, baseUrl: 'http://127.0.0.1:59999' });
  assert.ok(perf.host.totalRamGB > 0);
  assert.ok(perf.walkerProcess.rssMB > 0);
  assert.equal(perf.apiLatencyMs, null);
});

test('Sistema de backup mascara segredos, verifica SHA-256 e realiza rollback seguro', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-bkp-'));
  try {
    fs.writeFileSync(path.join(tmp, '.env'), 'GROQ_API_KEY=super_secret_123456\nPORT=3000\n', 'utf-8');
    fs.writeFileSync(path.join(tmp, 'app.js'), 'export const v = 1;\n', 'utf-8');

    const redacted = sanitizeEnvContent(fs.readFileSync(path.join(tmp, '.env'), 'utf-8'));
    assert.ok(redacted.includes('GROQ_API_KEY=[REDACTED]'));
    assert.ok(redacted.includes('PORT=3000'));

    const bkp = createBackup({ rootDir: tmp, label: 'unit' });
    assert.equal(bkp.ok, true);
    const integrity = verifyBackupIntegrity(bkp.backupDir);
    assert.equal(integrity.ok, true);

    fs.writeFileSync(path.join(tmp, 'app.js'), 'export const v = 2;\n', 'utf-8');
    const diff = compareWithBackup({ rootDir: tmp, backupDir: bkp.backupDir });
    assert.deepEqual(diff.modified, ['app.js']);

    const blocked = rollbackFromBackup({ rootDir: tmp, backupDir: bkp.backupDir, confirm: false });
    assert.equal(blocked.requiresAuthorization, true);

    const rolled = rollbackFromBackup({ rootDir: tmp, backupDir: bkp.backupDir, confirm: true });
    assert.equal(rolled.ok, true);
    assert.equal(fs.readFileSync(path.join(tmp, 'app.js'), 'utf-8'), 'export const v = 1;\n');
    assert.ok(fs.readFileSync(path.join(tmp, '.env'), 'utf-8').includes('super_secret_123456'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Auto-repair limpa apenas temporários seguros quando autorizado com applySafe', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-rep-'));
  try {
    fs.mkdirSync(path.join(tmp, '.walker_bench_tmp'), { recursive: true });
    const insp = await inspectOperationalIssues({ rootDir: tmp });
    assert.ok(insp.issues.some(i => i.id === 'orphan-bench-tmp'));

    const res = await runAutoRepair({ rootDir: tmp, applySafe: true, authorizeSensitive: false });
    assert.equal(res.productionCodeModified, false);
    assert.equal(fs.existsSync(path.join(tmp, '.walker_bench_tmp')), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Gerador de relatórios cria JSON, Markdown e Dashboard HTML válidos', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-repgen-'));
  try {
    const out = generateConsolidatedReports({
      rootDir: tmp,
      audit: { summary: { filesScanned: 1, total: 0, critical: 0, high: 0, medium: 0, low: 0 }, findings: [] },
      diagnostics: { subsystems: [{ name: 'Backend', status: 'indisponível', detail: 'offline' }] },
      providers: { providers: [] },
      benchmarks: { results: [] },
      performance: { host: { systemRamUsedPct: 50, totalRamGB: 8 }, walkerProcess: { rssMB: 30 }, apiLatencyMs: null },
      repair: { actions: [] },
      score: computeEvidenceScore({ benchmarkResults: [] })
    });
    assert.equal(out.ok, true);
    assert.ok(fs.existsSync(path.join(out.latestDir, 'report.json')));
    assert.ok(fs.existsSync(path.join(out.latestDir, 'report.md')));
    assert.ok(fs.existsSync(path.join(out.latestDir, 'dashboard.html')));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});


test('Backup rejeita manifesto com path traversal e não sobrescreve arquivo externo', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-bkp-safe-'));
  try {
    const root = path.join(tmp, 'project'); fs.mkdirSync(root);
    fs.writeFileSync(path.join(root, 'app.js'), 'old');
    fs.writeFileSync(path.join(tmp, 'outside.txt'), 'unchanged');
    const b = createBackup({ rootDir: root });
    const manifestPath = path.join(b.backupDir, 'manifest.json');
    const meta = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    meta.manifest[0].path = '../outside.txt';
    fs.writeFileSync(manifestPath, JSON.stringify(meta));
    assert.equal(verifyBackupIntegrity(b.backupDir).ok, false);
    assert.equal(rollbackFromBackup({ rootDir: root, backupDir: b.backupDir, confirm: true }).ok, false);
    assert.equal(fs.readFileSync(path.join(tmp, 'outside.txt'), 'utf8'), 'unchanged');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Backup rejeita destino de rollback com symlink para fora da raiz', { skip: process.platform === 'win32' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-bkp-link-'));
  try {
    const root = path.join(tmp, 'project'); fs.mkdirSync(root);
    fs.writeFileSync(path.join(root, 'app.js'), 'old');
    const outside = path.join(tmp, 'outside.txt'); fs.writeFileSync(outside, 'unchanged');
    const b = createBackup({ rootDir: root });
    fs.unlinkSync(path.join(root, 'app.js')); fs.symlinkSync(outside, path.join(root, 'app.js'));
    assert.equal(rollbackFromBackup({ rootDir: root, backupDir: b.backupDir, confirm: true }).ok, false);
    assert.equal(fs.readFileSync(outside, 'utf8'), 'unchanged');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Benchmark não dispara comandos em workspace não registrado', async () => {
  const { runBenchmarks } = await import('../../benchmarks/runner.mjs');
  const res = await runBenchmarks({ baseUrl: 'http://127.0.0.1:59999' });
  assert.equal(res.executed, false);
  assert.ok(res.results.every(r => r.verified === false && r.status === 'não testado'));
});
