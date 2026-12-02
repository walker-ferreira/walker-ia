import { isSafeRepoPath } from '../connectors/github_connector.js';

const PLAN_SCHEMA = `{
  "objective": "string (objetivo claro do comando)",
  "tasks": [
    {
      "id": "t1",
      "title": "string",
      "description": "string",
      "dependencies": ["t0"],
      "files": ["caminho/arquivo.ext"],
      "tools": ["node", "powershell", "git"],
      "model": "id-do-modelo-ou-auto",
      "acceptanceCriteria": ["critério verificável"],
      "expectedResult": "string"
    }
  ],
  "files": ["lista de arquivos envolvidos"],
  "tools": ["ferramentas necessárias"],
  "models": ["modelos responsáveis"],
  "completionCriteria": ["critérios de conclusão"],
  "expectedResults": ["resultados esperados"]
}`;

function validatePlan(plan) {
  const errors = [];
  if (!plan || typeof plan !== 'object' || Array.isArray(plan)) {
    return { valid: false, errors: ['Plano não é um objeto.'], normalized: null };
  }
  if (typeof plan.objective !== 'string' || !plan.objective.trim()) {
    errors.push('objective ausente ou inválido.');
  }
  if (!Array.isArray(plan.tasks) || plan.tasks.length === 0) {
    errors.push('tasks deve ser um array não vazio.');
  }
  const taskIds = new Set();
  if (Array.isArray(plan.tasks)) {
    plan.tasks.forEach((t, i) => {
      if (!t || typeof t !== 'object') { errors.push(`tasks[${i}] inválido.`); return; }
      if (typeof t.id !== 'string' || !t.id.trim()) errors.push(`tasks[${i}].id ausente.`);
      else taskIds.add(t.id);
      if (typeof t.title !== 'string' || !t.title.trim()) errors.push(`tasks[${i}].title ausente.`);
      if (typeof t.description !== 'string') errors.push(`tasks[${i}].description ausente.`);
      if (!Array.isArray(t.dependencies)) errors.push(`tasks[${i}].dependencies deve ser array.`);
      if (!Array.isArray(t.files)) errors.push(`tasks[${i}].files deve ser array.`);
      if (Array.isArray(t.files)) {
        for (const f of t.files) {
          if (typeof f !== 'string' || !isSafeRepoPath(f)) errors.push(`tasks[${i}] caminho inseguro: ${f}`);
        }
      }
      if (!Array.isArray(t.acceptanceCriteria)) errors.push(`tasks[${i}].acceptanceCriteria deve ser array.`);
    });
    // validate dependencies reference existing ids
    if (Array.isArray(plan.tasks)) {
      for (const t of plan.tasks) {
        if (Array.isArray(t?.dependencies)) {
          for (const d of t.dependencies) {
            if (!taskIds.has(d)) errors.push(`Dependência desconhecida '${d}' em ${t.id}.`);
          }
        }
      }
    }
  }
  if (!Array.isArray(plan.files)) errors.push('files deve ser array.');
  if (Array.isArray(plan.files)) {
    for (const f of plan.files) {
      if (typeof f !== 'string' || !isSafeRepoPath(f)) errors.push(`Caminho inseguro em files: ${f}`);
    }
  }
  if (!Array.isArray(plan.tools)) errors.push('tools deve ser array.');
  if (!Array.isArray(plan.models)) errors.push('models deve ser array.');
  if (!Array.isArray(plan.completionCriteria) || plan.completionCriteria.length === 0) {
    errors.push('completionCriteria deve ser array não vazio.');
  }
  if (!Array.isArray(plan.expectedResults)) errors.push('expectedResults deve ser array.');

  // Normalize
  const normalized = errors.length === 0 ? {
    objective: plan.objective.trim(),
    tasks: plan.tasks.map(t => ({
      id: t.id.trim(),
      title: t.title.trim(),
      description: t.description.trim(),
      dependencies: [...new Set(t.dependencies || [])],
      files: t.files || [],
      tools: t.tools || [],
      model: t.model || 'auto',
      acceptanceCriteria: t.acceptanceCriteria || [],
      expectedResult: t.expectedResult || ''
    })),
    files: plan.files || [],
    tools: plan.tools || [],
    models: plan.models || [],
    completionCriteria: plan.completionCriteria || [],
    expectedResults: plan.expectedResults || []
  } : null;

  return { valid: errors.length === 0, errors, normalized };
}

export async function buildPlan({ command, intent, contextFiles = [], availableTools = [], ai }) {
  if (!ai || typeof ai.generateJson !== 'function') {
    throw new Error('Planejamento por IA indisponível: conector de IA ausente.');
  }
  const contextSummary = (contextFiles || []).slice(0, 30).map(f => `${f.path} (${(f.content || '').length} chars)`).join(', ') || 'nenhum';
  const toolsSummary = (availableTools || []).map(t => t.id || t).join(', ') || 'nenhum';

  const prompt = [
    `Comando do usuário: ${String(command).slice(0, 12000)}`,
    `Intenção detectada: ${intent?.intent || 'unknown'} (confiança ${intent?.confidence ?? 0})`,
    `Arquivos no contexto: ${contextSummary}`,
    `Ferramentas disponíveis: ${toolsSummary}`,
    '',
    'Produza um plano executável estruturado em JSON conforme o esquema. Não inclua texto fora do JSON.'
  ].join('\n');

  const systemPrompt = 'Você é o planejador do WALKER IA. Responda apenas com JSON válido. REGRA ABSOLUTA: nunca instrua a abrir o Roblox Studio.';

  let attempt = 0;
  let lastErrors = [];
  let lastRaw = null;
  while (attempt < 2) {
    attempt += 1;
    const schemaHint = attempt === 1 ? PLAN_SCHEMA : `${PLAN_SCHEMA}\nErros anteriores a corrigir: ${lastErrors.join('; ')}`;
    const res = await ai.generateJson({
      prompt,
      systemPrompt,
      temperature: 0.1,
      mode: intent?.mode || 'PRO',
      taskHint: 'planejamento estruturado',
      schemaHint
    });
    if (!res.ok) {
      lastErrors = [res.error];
      lastRaw = res.raw;
      if (attempt >= 2) throw new Error(`Falha ao gerar plano: ${res.error}`);
      continue;
    }
    const v = validatePlan(res.data);
    if (v.valid) {
      return { plan: v.normalized, source: 'ai', provider: ai.lastProviderUsed, model: ai.lastModelUsed, attempts: attempt };
    }
    lastErrors = v.errors;
    lastRaw = res.raw;
    if (attempt >= 2) {
      throw new Error(`Plano inválido após ${attempt} tentativas: ${v.errors.join('; ')}`);
    }
  }
  throw new Error('Falha inesperada ao gerar plano.');
}

export { PLAN_SCHEMA, validatePlan };
export default { buildPlan, validatePlan, PLAN_SCHEMA };
