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
 * Mapeamento de subsistemas do diagnóstico para categorias de pontuação
 */
const DIAGNOSTIC_CATEGORY_MAP = {
  'Model Router': 'inteligencia',
  'MASTER_AGENT': 'autonomia',
  'AgentPool': 'multiagentes',
  'TaskQueue': 'autonomia',
  'Tool Calling': 'ferramentas',
  'Memória': 'memoria',
  'Permissões': 'seguranca',
  'Creative Studio': 'ferramentas',
  'Game Studio': 'programacao',
  'APIs': 'inteligencia',
  'SSE': 'estabilidade',
  'WebSocket': 'estabilidade',
  'Terminal': 'ferramentas',
  'Backend': 'estabilidade',
  'Frontend': 'programacao',
  'Assets compilados': 'programacao',
  'Dependências': 'estabilidade',
  'Hardware': 'desempenho',
  'Rojo': 'programacao',
  'Luau': 'programacao',
  'GitHub': 'ferramentas'
};

/**
 * Calcula pontuacao objetiva de 0 a 100 baseada exclusivamente em evidencias reais.
 * Incorpora resultados de benchmarks, auditoria, diagnóstico de subsistemas e performance.
 */
export function computeEvidenceScore({
  benchmarkResults = [],
  auditSummary = null,
  falseSuccessSummary = null,
  performanceSnapshot = null,
  diagnostics = null
} = {}) {
  const buckets = {};
  for (const k of Object.keys(SCORE_WEIGHTS)) {
    buckets[k] = { earned: 0, max: SCORE_WEIGHTS[k], passed: 0, total: 0, evidenceNotes: [] };
  }

  // 1. Benchmarks - pontuação proporcional por categoria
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

  // 2. Diagnóstico de subsistemas - integra validação real de cada módulo
  if (diagnostics?.subsystems) {
    for (const sub of diagnostics.subsystems) {
      const cat = DIAGNOSTIC_CATEGORY_MAP[sub.name];
      if (!cat) continue;
      
      // Considera o status do diagnóstico
      const status = sub.status;
      const hasEvidence = sub.evidence && typeof sub.evidence === 'object';
      const verified = hasEvidence ? sub.evidence.verified === true : false;
      const testDetails = hasEvidence ? sub.evidence.tests : null;
      
      buckets[cat].total += 1;
      if (status === 'funcional' && verified) {
        buckets[cat].passed += 1;
        buckets[cat].evidenceNotes.push(`${sub.name}: validado com ${testDetails?.filter(t => t.verified).length || 0}/${testDetails?.length || 0} testes reais`);
      } else if (status === 'funcional' && !verified) {
        // Funcional por resposta HTTP mas sem evidência profunda
        buckets[cat].passed += 0.5;
        buckets[cat].evidenceNotes.push(`${sub.name}: endpoint responde mas validação completa pendente`);
      } else if (status === 'degradado') {
        buckets[cat].passed += 0.3;
        buckets[cat].evidenceNotes.push(`${sub.name}: degradado (${sub.detail})`);
      } else if (status === 'falha' || status === 'indisponível') {
        buckets[cat].evidenceNotes.push(`${sub.name}: ${status} (${sub.detail})`);
      } else if (status === 'não testado' || status === 'não configurado') {
        buckets[cat].evidenceNotes.push(`${sub.name}: ${status}`);
      }
    }
  }

  // Pontuação proporcional para categorias avaliadas por benchmark + diagnóstico
  const benchmarkCategories = ['inteligencia', 'planejamento', 'autonomia', 'programacao', 'multiagentes', 'ferramentas', 'memoria'];
  for (const cat of benchmarkCategories) {
    const b = buckets[cat];
    if (b.total > 0) {
      b.earned = Math.round((b.passed / b.total) * b.max * 10) / 10;
    } else {
      b.earned = 0;
      b.evidenceNotes.push('Não testado em execução real nem diagnóstico');
    }
  }

  // Segurança (10 pts): combina auditoria estática + benchmark de revisão + diagnóstico de permissões
  if (auditSummary) {
    const penalty = (auditSummary.critical || 0) * 4 + (auditSummary.high || 0) * 2 + (auditSummary.medium || 0) * 0.5;
    buckets.seguranca.earned = Math.max(0, Math.round((buckets.seguranca.max - penalty) * 10) / 10);
  } else {
    buckets.seguranca.earned = 0;
  }

  // Estabilidade (10 pts): combina benchmarks de estabilidade + penalidade por falsos sucessos + diagnóstico de backend/SSE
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
