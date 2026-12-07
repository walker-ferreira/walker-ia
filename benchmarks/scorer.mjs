export const SCORE_WEIGHTS = {
  inteligencia: 15,
  planejamento: 10,
  autonomia: 10,
  programacao: 15,
  multiagentes: 10,
  ferramentas: 10,
  seguranca: 10,
  estabilidade: 10,
  memoria: 5,
  desempenho: 5
};

const CATEGORY_MAP = {
  simple_chat: 'inteligencia',
  context_comprehension: 'inteligencia',
  long_prompt: 'inteligencia',
  multi_objective: 'planejamento',
  constraints: 'inteligencia',
  negative_instructions: 'inteligencia',
  planning: 'planejamento',
  tool_selection: 'ferramentas',
  file_creation: 'ferramentas',
  code_editing: 'programacao',
  web_dev: 'programacao',
  api_creation: 'programacao',
  luau_programming: 'programacao',
  modeling_3d: 'ferramentas',
  test_execution: 'estabilidade',
  bug_fixing: 'programacao',
  independent_review: 'seguranca',
  multi_agent: 'multiagentes',
  persistent_memory: 'memoria',
  failure_recovery: 'autonomia',
  cancellation: 'estabilidade'
};

/**
 * Calcula pontuacao objetiva de 0 a 100 baseada exclusivamente em evidencias reais.
 */
export function computeEvidenceScore({
  benchmarkResults = [],
  auditSummary = null,
  falseSuccessSummary = null,
  performanceSnapshot = null
} = {}) {
  const buckets = {};
  for (const k of Object.keys(SCORE_WEIGHTS)) {
    buckets[k] = { earned: 0, max: SCORE_WEIGHTS[k], passed: 0, total: 0, evidenceNotes: [] };
  }

  for (const r of benchmarkResults) {
    const cat = CATEGORY_MAP[r.id];
    if (!cat) continue;
    buckets[cat].total += 1;
    if (r.verified === true && r.falseSuccess !== true) {
      buckets[cat].passed += 1;
    } else if (r.falseSuccess === true) {
      buckets[cat].evidenceNotes.push(`Falso sucesso em ${r.id}`);
    }
  }

  // Pontuação proporcional para categorias avaliadas por benchmark
  for (const cat of ['inteligencia', 'planejamento', 'autonomia', 'programacao', 'multiagentes', 'ferramentas', 'memoria']) {
    const b = buckets[cat];
    if (b.total > 0) {
      b.earned = Math.round((b.passed / b.total) * b.max * 10) / 10;
    } else {
      b.earned = 0;
      b.evidenceNotes.push('Não testado em execução real');
    }
  }

  // Segurança (10 pts): combina auditoria estática + benchmark de revisão
  if (auditSummary) {
    const penalty = (auditSummary.critical || 0) * 4 + (auditSummary.high || 0) * 2 + (auditSummary.medium || 0) * 0.5;
    buckets.seguranca.earned = Math.max(0, Math.round((buckets.seguranca.max - penalty) * 10) / 10);
  } else {
    buckets.seguranca.earned = 0;
  }

  // Estabilidade (10 pts): combina benchmarks de estabilidade + penalidade por falsos sucessos
  const stab = buckets.estabilidade;
  if (stab.total > 0) {
    let base = (stab.passed / stab.total) * stab.max;
    if (falseSuccessSummary?.falseSuccessCount > 0) {
      base = Math.max(0, base - falseSuccessSummary.falseSuccessCount * 2);
      stab.evidenceNotes.push(`${falseSuccessSummary.falseSuccessCount} falso(s) sucesso(s) detectado(s)`);
    }
    stab.earned = Math.round(base * 10) / 10;
  } else {
    stab.earned = 0;
  }

  // Desempenho (5 pts): baseado em telemetria real de RAM e latência
  if (performanceSnapshot && typeof performanceSnapshot.apiLatencyMs === 'number') {
    const lat = performanceSnapshot.apiLatencyMs;
    const ramPct = performanceSnapshot.systemRamUsedPct ?? 80;
    let pts = 5;
    if (lat > 1500) pts -= 2;
    else if (lat > 500) pts -= 1;
    if (ramPct > 90) pts -= 2;
    else if (ramPct > 80) pts -= 1;
    buckets.desempenho.earned = Math.max(0, pts);
  } else {
    buckets.desempenho.earned = 0;
    buckets.desempenho.evidenceNotes.push('Latência ao vivo não medida (backend offline)');
  }

  const totalScore = Math.round(
    Object.values(buckets).reduce((sum, b) => sum + b.earned, 0) * 10
  ) / 10;

  return {
    totalScore,
    maxScore: 100,
    categories: buckets
  };
}
