import fs from 'node:fs';
import path from 'node:path';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatEvidenceNotes(notes) {
  if (!notes || !notes.length) return '';
  return notes.map(n => `- ${n}`).join('\n');
}

export function generateConsolidatedReports({
  rootDir = process.cwd(),
  audit,
  diagnostics,
  providers,
  benchmarks,
  performance,
  repair,
  score
}) {
  const latestDir = path.join(rootDir, 'reports', 'latest');
  const prevDir = path.join(rootDir, 'reports', 'previous');
  fs.mkdirSync(latestDir, { recursive: true });

  const prevJsonPath = path.join(latestDir, 'report.json');
  let previousReport = null;
  if (fs.existsSync(prevJsonPath)) {
    try {
      previousReport = JSON.parse(fs.readFileSync(prevJsonPath, 'utf-8'));
      fs.mkdirSync(prevDir, { recursive: true });
      fs.copyFileSync(prevJsonPath, path.join(prevDir, 'report.json'));
    } catch {}
  }

  const deltaScore = previousReport?.score?.totalScore !== undefined && score?.totalScore !== undefined
    ? Math.round((score.totalScore - previousReport.score.totalScore) * 10) / 10
    : null;

  // Prepare core validation summary for all reports
  const coreValidation = diagnostics?.coreValidation || {};
  const coreValidationSummary = Object.entries(coreValidation).map(([key, val]) => ({
    module: key,
    verified: val.verified === true,
    testsPassed: val.tests?.filter(t => t.verified).length || 0,
    testsTotal: val.tests?.length || 0,
    tests: val.tests || []
  }));

  const consolidated = {
    generatedAt: new Date().toISOString(),
    version: 'V10.2',
    deltaScore,
    score,
    audit,
    diagnostics,
    providers,
    benchmarks,
    performance,
    repair,
    coreValidationSummary
  };

  // 1. JSON - Complete consolidated report
  fs.writeFileSync(path.join(latestDir, 'report.json'), JSON.stringify(consolidated, null, 2), 'utf-8');

  // 2. Markdown - Human readable summary with evidence
  const mdLines = [
    '# WALKER IA V10.2 — Relatório Consolidado de Diagnóstico e Qualidade',
    '',
    `- **Gerado em:** ${consolidated.generatedAt}`,
    `- **Pontuação de Inteligência & Qualidade:** ${score?.totalScore ?? 0} / ${score?.maxScore ?? 100}${deltaScore !== null ? ` (delta vs anterior: ${deltaScore >= 0 ? '+' : ''}${deltaScore})` : ''}`,
    `- **Arquivos auditados:** ${audit?.summary?.filesScanned ?? 0}`,
    `- **Achados estáticos (não necessariamente bugs confirmados):** ${audit?.summary?.total ?? 0} (Críticos: ${audit?.summary?.critical ?? 0}, Altos: ${audit?.summary?.high ?? 0}, Médios: ${audit?.summary?.medium ?? 0}, Baixos: ${audit?.summary?.low ?? 0})`,
    '',
    '## Validação de Módulos Core (Evidência Real)',
    ...coreValidationSummary.map(c => 
      `- **${c.module}**: ${c.verified ? '✅ VERIFICADO' : '❌ FALHOU'} — ${c.testsPassed}/${c.testsTotal} testes passaram`
    ),
    '',
    '## Subsistemas (Diagnostic Engine)',
    ...((diagnostics?.subsystems || []).map(s => `- **${s.name}**: \`${s.status}\` — ${s.detail}${s.evidence?.tests ? ` (${s.evidence.tests.filter(t => t.verified).length}/${s.evidence.tests.length} testes)` : ''}`)),
    '',
    '## Pontuação por Categoria',
    ...Object.entries(score?.categories || {}).map(([k, v]) => `- **${k}**: ${v.earned} / ${v.max}${v.evidenceNotes?.length ? ` — ${v.evidenceNotes.join('; ')}` : ''}`),
    '',
    '## Evidências por Categoria',
    ...Object.entries(score?.categories || {}).map(([k, v]) => v.evidenceNotes?.length ? `### ${k}\n${formatEvidenceNotes(v.evidenceNotes)}` : '').filter(Boolean),
    '',
    '## Recursos e Desempenho',
    `- **Host:** ${performance?.host?.cpuModel || 'N/D'} (${performance?.host?.cpuThreads ?? 'N/D'} threads)`,
    `- **RAM Sistema:** ${performance?.host?.systemRamUsedPct ?? 'N/D'}% de ${performance?.host?.totalRamGB ?? 'N/D'} GB`,
    `- **RAM do processo de diagnóstico (RSS):** ${performance?.walkerProcess?.rssMB ?? 'N/D'} MB`,
    `- **Latência API:** ${performance?.apiLatencyMs !== null && performance?.apiLatencyMs !== undefined ? `${performance.apiLatencyMs} ms` : 'N/D (backend offline)'}`,
    '',
    '## Top Achados da Auditoria Estática',
    ...((audit?.findings || []).slice(0, 30).map(f => `- [${f.severity.toUpperCase()}] \`${f.file}:${f.line}\` (${f.category}): ${f.cause}`))
  ];
  fs.writeFileSync(path.join(latestDir, 'report.md'), mdLines.join('\n'), 'utf-8');

  // 3. HTML Dashboard (identidade grafite e roxa WALKER IA)
  const subsystemRows = (diagnostics?.subsystems || []).map(s => `
    <tr>
      <td><strong>${escapeHtml(s.name)}</strong></td>
      <td><span class="badge badge-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span></td>
      <td class="muted">${escapeHtml(s.detail)}${s.evidence?.tests ? ` <span class="evidence">(${s.evidence.tests.filter(t => t.verified).length}/${s.evidence.tests.length})</span>` : ''}</td>
    </tr>
  `).join('');

  const coreValidationRows = coreValidationSummary.map(c => `
    <tr class="${c.verified ? 'verified' : 'failed'}">
      <td><strong>${escapeHtml(c.module)}</strong></td>
      <td><span class="badge ${c.verified ? 'badge-success' : 'badge-error'}">${c.verified ? 'Verificado' : 'Falhou'}</span></td>
      <td class="mono">${c.testsPassed} / ${c.testsTotal}</td>
      <td class="muted">${c.tests?.map(t => `${escapeHtml(t.test)}: ${t.verified ? '✓' : '✗'}`).join(' | ') || 'Sem testes'}</td>
    </tr>
  `).join('');

  const findingRows = (audit?.findings || []).slice(0, 80).map(f => `
    <tr data-sev="${escapeHtml(f.severity)}">
      <td><span class="sev sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span></td>
      <td class="mono">${escapeHtml(f.file)}:${f.line}</td>
      <td>${escapeHtml(f.category)}</td>
      <td>${escapeHtml(f.cause)}<div class="hint">${escapeHtml(f.suggestion)}</div></td>
    </tr>
  `).join('');

  const scoreCards = Object.entries(score?.categories || {}).map(([k, v]) => `
    <div class="score-item">
      <div class="score-head"><span>${escapeHtml(k)}</span><strong>${v.earned} / ${v.max}</strong></div>
      <div class="bar"><div class="fill" style="width:${Math.min(100, (v.earned / Math.max(1, v.max)) * 100)}%"></div></div>
      ${v.evidenceNotes?.length ? `<div class="evidence-notes">${v.evidenceNotes.map(n => `<div>${escapeHtml(n)}</div>`).join('')}</div>` : ''}
    </div>
  `).join('');

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>WALKER IA V10.2 — Diagnostic & Quality Dashboard</title>
<style>
  :root { --deep:#0B0B10; --base:#14141C; --surface:#1B1B26; --elevated:#222230; --border:#2E2E40; --purple:#8B3DE9; --purple2:#A855F7; --soft:#C4B5FD; --text:#F5F5F5; --muted:#A1A1AA; --success:#22c55e; --error:#ef4444; --warning:#f59e0b; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:Inter,Segoe UI,system-ui,sans-serif; background:var(--deep); color:var(--text); padding:24px; }
  .wrap { max-width:1320px; margin:0 auto; }
  header { display:flex; align-items:center; justify-content:space-between; padding:18px 22px; background:var(--surface); border:1px solid var(--border); border-radius:14px; margin-bottom:20px; }
  .brand { display:flex; align-items:center; gap:14px; }
  .logo { width:40px; height:40px; border-radius:10px; background:linear-gradient(155deg,#A855F7,#8B3DE9 70%,#4C1D95); display:flex; align-items:center; justify-content:center; font-weight:900; font-size:20px; }
  h1 { margin:0; font-size:20px; letter-spacing:-0.02em; }
  .sub { color:var(--muted); font-size:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(210px,1fr)); gap:14px; margin-bottom:20px; }
  .card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:16px; }
  .kpi { font-size:28px; font-weight:800; color:var(--soft); margin-top:6px; }
  .panel { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:18px; margin-bottom:20px; }
  h2 { margin:0 0 12px; font-size:15px; color:var(--soft); }
  h3 { margin:0 0 8px; font-size:13px; color:var(--soft); }
  table { width:100%; border-collapse:collapse; font-size:12px; }
  th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { color:var(--muted); font-weight:600; }
  .mono { font-family:Consolas,monospace; color:var(--soft); }
  .muted { color:var(--muted); }
  .hint { color:var(--muted); font-size:11px; margin-top:3px; }
  .badge, .sev { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; }
  .badge-funcional { background:rgba(34,197,94,.15); color:#4ade80; }
  .badge-degradado { background:rgba(245,158,11,.15); color:#fbbf24; }
  .badge-indisponível, .badge-falha { background:rgba(239,68,68,.15); color:#f87171; }
  .badge-não\\ configurado, .badge-não\\ testado { background:rgba(161,161,170,.15); color:#d4d4d8; }
  .badge-success { background:rgba(34,197,94,.15); color:#4ade80; }
  .badge-error { background:rgba(239,68,68,.15); color:#f87171; }
  .badge-warning { background:rgba(245,158,11,.15); color:#fbbf24; }
  .badge-neutral { background:rgba(161,161,170,.15); color:#d4d4d8; }
  .sev-critical { background:rgba(239,68,68,.2); color:#fca5a5; }
  .sev-high { background:rgba(249,115,22,.2); color:#fdba74; }
  .sev-medium { background:rgba(245,158,11,.2); color:#fcd34d; }
  .sev-low { background:rgba(139,61,233,.2); color:#c4b5fd; }
  .score-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:12px; }
  .score-item { background:var(--elevated); padding:10px 12px; border-radius:8px; border:1px solid var(--border); }
  .score-head { display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px; text-transform:capitalize; }
  .bar { height:6px; background:var(--deep); border-radius:999px; overflow:hidden; }
  .fill { height:100%; background:linear-gradient(90deg,var(--purple),var(--purple2)); }
  .evidence-notes { margin-top:6px; font-size:10px; color:var(--muted); }
  .evidence-notes div { margin:2px 0; }
  .filters { display:flex; gap:8px; margin-bottom:10px; }
  button { background:var(--elevated); color:var(--text); border:1px solid var(--border); padding:6px 12px; border-radius:8px; cursor:pointer; font-size:12px; }
  button:hover { border-color:var(--purple2); }
  .verified { background:rgba(34,197,94,.05); }
  .failed { background:rgba(239,68,68,.05); }
  .evidence { font-size:10px; color:var(--success); margin-left:6px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">
      <div class="logo">W</div>
      <div>
        <h1>WALKER IA V10.2 — Diagnostic & Quality Dashboard</h1>
        <div class="sub">Gerado em ${escapeHtml(consolidated.generatedAt)} · Evidências reais (sem simulação)</div>
      </div>
    </div>
    <div class="sub">Score Geral: <strong style="color:#C4B5FD;font-size:16px">${score?.totalScore ?? 0}/100</strong></div>
  </header>

  <div class="grid">
    <div class="card"><div class="sub">Score de Evidência</div><div class="kpi">${score?.totalScore ?? 0}/100</div></div>
    <div class="card"><div class="sub">Arquivos Auditados</div><div class="kpi">${audit?.summary?.filesScanned ?? 0}</div></div>
    <div class="card"><div class="sub">Achados (Crít/Alt)</div><div class="kpi">${audit?.summary?.critical ?? 0} / ${audit?.summary?.high ?? 0}</div></div>
    <div class="card"><div class="sub">RAM Sistema</div><div class="kpi">${performance?.host?.systemRamUsedPct ?? 'N/D'}%</div></div>
  </div>

  <div class="panel">
    <h2>Validação de Módulos Core (Evidência Real)</h2>
    <table>
      <thead><tr><th>Módulo</th><th>Status</th><th>Testes</th><th>Detalhes</th></tr></thead>
      <tbody>${coreValidationRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Pontuação Objetiva (0–100)</h2>
    <div class="score-grid">${scoreCards}</div>
  </div>

  <div class="panel">
    <h2>Matriz de Subsistemas</h2>
    <table>
      <thead><tr><th>Subsistema</th><th>Status</th><th>Detalhe</th></tr></thead>
      <tbody>${subsystemRows}</tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Auditoria Estática (${audit?.summary?.total ?? 0} achados)</h2>
    <div class="filters">
      <button onclick="filterSev('all')">Todos</button>
      <button onclick="filterSev('critical')">Críticos</button>
      <button onclick="filterSev('high')">Altos</button>
      <button onclick="filterSev('medium')">Médios</button>
      <button onclick="filterSev('low')">Baixos</button>
    </div>
    <table id="findings-table">
      <thead><tr><th>Gravidade</th><th>Arquivo</th><th>Categoria</th><th>Causa e Sugestão</th></tr></thead>
      <tbody>${findingRows}</tbody>
    </table>
  </div>
</div>
<script>
function filterSev(sev) {
  document.querySelectorAll('#findings-table tbody tr').forEach(tr => {
    tr.style.display = (sev === 'all' || tr.dataset.sev === sev) ? '' : 'none';
  });
}
</script>
</body>
</html>`;

  fs.writeFileSync(path.join(latestDir, 'dashboard.html'), html, 'utf-8');
  return { ok: true, latestDir, files: ['report.json', 'report.md', 'dashboard.html'] };
}
