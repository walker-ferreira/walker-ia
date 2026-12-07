import { runStaticAudit } from '../../quality-engine/auditor.mjs';
import { runSystemDiagnostics } from '../../diagnostics/engine.mjs';
import { monitorFreeProviders } from '../../diagnostics/provider-monitor.mjs';
import { runBenchmarks } from '../../benchmarks/runner.mjs';
import { computeEvidenceScore } from '../../benchmarks/scorer.mjs';
import { collectPerformanceMetrics } from '../../performance/monitor.mjs';
import { runAutoRepair } from '../../recovery/auto-repair.mjs';
import { generateConsolidatedReports } from '../../reports/generator.mjs';

const rootDir = process.argv[2] || process.cwd();

console.log('[WALKER V10.2] 1/6 Executando auditoria estática inteligente...');
const audit = runStaticAudit(rootDir);

console.log('[WALKER V10.2] 2/6 Executando Automatic Diagnostic Engine...');
const diagnostics = await runSystemDiagnostics({ rootDir });

console.log('[WALKER V10.2] 3/6 Verificando provedores gratuitos...');
const providers = await monitorFreeProviders();

console.log('[WALKER V10.2] 4/6 Executando benchmarks reais...');
const benchmarks = await runBenchmarks({ rootDir });

console.log('[WALKER V10.2] 5/6 Coletando métricas de performance...');
const performance = await collectPerformanceMetrics({ rootDir });

console.log('[WALKER V10.2] 6/6 Inspecionando reparos operacionais...');
const repair = await runAutoRepair({ rootDir, applySafe: false, authorizeSensitive: false });

const score = computeEvidenceScore({
  benchmarkResults: benchmarks.results || [],
  auditSummary: audit.summary,
  falseSuccessSummary: {
    falseSuccessCount: (benchmarks.results || []).filter(r => r.falseSuccess).length
  },
  performanceSnapshot: {
    apiLatencyMs: performance.apiLatencyMs,
    systemRamUsedPct: performance.host?.systemRamUsedPct
  },
  diagnostics
});

const out = generateConsolidatedReports({
  rootDir,
  audit,
  diagnostics,
  providers,
  benchmarks,
  performance,
  repair,
  score
});

console.log(`[WALKER V10.2] Concluído! Score: ${score.totalScore}/100 | Achados: ${audit.summary.total} | Relatórios em ${out.latestDir}`);
