const INTENTS = {
  CREATE_CODE: 'create_code',
  EDIT_CODE: 'edit_code',
  FIX_ERRORS: 'fix_errors',
  GAME_DEV: 'game_dev',
  CREATE_MAP: 'create_map',
  CREATE_UI: 'create_ui',
  RUN_TESTS: 'run_tests',
  REVIEW_PROJECT: 'review_project',
  PUBLISH: 'publish',
  QUESTION: 'question',
  CHAT: 'chat'
};

const MODE_BY_INTENT = {
  create_code: 'PRO',
  edit_code: 'PRO',
  fix_errors: 'PRO',
  game_dev: 'GAME_DEV',
  create_map: 'GAME_DEV',
  create_ui: 'PRO',
  run_tests: 'FAST',
  review_project: 'ULTRA',
  publish: 'AUTONOMOUS',
  question: 'FAST',
  chat: 'FAST'
};

const PIPELINE_INTENTS = new Set([
  'create_code', 'edit_code', 'fix_errors', 'game_dev', 'create_map',
  'create_ui', 'run_tests', 'review_project', 'publish'
]);

function scoreIntent(text) {
  const t = String(text || '').toLowerCase();
  const scores = Object.fromEntries(Object.values(INTENTS).map(i => [i, 0]));
  const add = (intent, weight, regex) => { if (regex.test(t)) scores[intent] += weight; };

  // Publish
  add('publish', 5, /\b(publique|publish|commit|push|deploy|publicar|enviar\s+ao\s+github)\b/);
  // Tests
  add('run_tests', 5, /\b(teste|testes|testar|validar|validação|rodar\s+testes)\b/);
  // Fix
  add('fix_errors', 5, /\b(corrig|fix|bug|erro|defeito|consert)\b/);
  // Game dev / map
  add('game_dev', 6, /\b(roblox|unity|unreal|godot|npc|invent[aá]rio|combate|jogo|game)\b/);
  add('game_dev', 4, /\bluau\b(?!\.)/);
  add('game_dev', 4, /\brojo\b/);
  add('create_map', 6, /\b(mapa|map|nível|level|terreno|cenário|world|fase)\b/);
  // UI
  add('create_ui', 5, /\b(interface)\b/);
  add('create_ui', 5, /\b(ui)\b/);
  add('create_ui', 5, /\b(html)\b/);
  add('create_ui', 5, /\b(css)\b/);
  add('create_ui', 5, /\b(layout)\b/);
  add('create_ui', 5, /\b(tela)\b/);
  add('create_ui', 5, /\b(painel)\b/);
  add('create_ui', 5, /\b(dashboard)\b/);
  add('create_ui', 5, /\b(frontend)\b/);
  // Code creation
  add('create_code', 5, /\b(crie|criar|gere|gerar|implemente|implementar|desenvolva|desenvolver|faça|fazer)\b/);
  add('create_code', 3, /\b(código|função|script|sistema|serviço|api|backend|classe|módulo)\b/);
  // Edit
  add('edit_code', 5, /\b(edite|editar|modifique|modificar|altere|alterar|refatore|refatorar|mude|mudar)\b/);
  // Review
  add('review_project', 5, /\b(revise|revisar|audite|auditar|analise|analisar|review|inspecione|inspecionar)\b/);
  // Question
  add('question', 4, /^(como|o que|qual|quais|por que|porque|quando|onde|explique|explique-me|dúvida|duvida)\b/);
  add('question', 2, /\?\s*$/);
  // Chat
  add('chat', 1, /.*/);

  // Boost create_code if game_dev keywords present with creation verbs
  if (scores.game_dev > 0 && scores.create_code > 0) scores.game_dev += 2;

  // Determine winner
  let best = 'chat';
  let bestScore = scores.chat;
  for (const [intent, sc] of Object.entries(scores)) {
    if (intent === 'chat') continue;
    if (sc > bestScore) { best = intent; bestScore = sc; }
  }

  // Desambiguação por contexto: UI/mapa não devem ser engolidos por game_dev
  const hasEngine = /\b(roblox|luau|jogo|game|unity|unreal|godot)\b/.test(t);
  const hasUi = /\b(interface|html|css|painel|tela|dashboard|frontend)\b/.test(t);
  const hasMap = /\b(mapa|map|terreno|cenário|world|fase)\b/.test(t);
  if (hasUi && !hasEngine && scores.create_ui > 0 && scores.create_ui >= bestScore - 2) {
    best = 'create_ui'; bestScore = scores.create_ui;
  } else if (hasMap && !hasEngine && scores.create_map > 0 && scores.create_map >= bestScore - 2) {
    best = 'create_map'; bestScore = scores.create_map;
  }

  // Confidence: normalized by max possible (rough)
  const total = Object.values(scores).reduce((a, b) => a + b, 0) || 1;
  const confidence = Math.min(0.99, bestScore / Math.max(1, total * 0.35));

  // If no strong signal and short message, treat as question/chat
  const lower = t.trim();
  if (bestScore < 4 && lower.length < 60) {
    if (/\?/.test(lower) && !/^(olá|ola|oi|hey|hi|hello|bom dia|boa tarde|boa noite|tudo bem)/.test(lower)) best = 'question';
    else best = 'chat';
    bestScore = Math.max(bestScore, 2);
  }

  const intent = best;
  const mode = MODE_BY_INTENT[intent] || 'SMART';
  const requiresPipeline = PIPELINE_INTENTS.has(intent);
  const requiresCodeChanges = ['create_code', 'edit_code', 'fix_errors', 'game_dev', 'create_map', 'create_ui'].includes(intent);

  const entities = {
    game: (t.match(/\b(roblox|unity|unreal|godot)\b/) || [])[0] || null,
    features: [],
    files: []
  };
  if (/\bcombate\b/.test(t)) entities.features.push('combat');
  if (/\binvent[aá]rio\b/.test(t)) entities.features.push('inventory');
  if (/\bnpc\b/.test(t)) entities.features.push('npc');
  if (/\bmapa\b/.test(t)) entities.features.push('map');
  if (/\bui|interface\b/.test(t)) entities.features.push('ui');

  return {
    intent,
    confidence: Number(confidence.toFixed(2)),
    mode,
    requiresPipeline,
    requiresCodeChanges,
    entities,
    rationale: `Intent '${intent}' selecionado por pontuação ${bestScore}.`
  };
}

export { INTENTS, MODE_BY_INTENT, PIPELINE_INTENTS };
export function classifyCommand(text) {
  return scoreIntent(text);
}

export async function interpretCommand(text, ai = null) {
  const base = scoreIntent(text);
  // Optional AI refinement if available and confidence low
  if (ai && typeof ai.classifyIntent === 'function' && base.confidence < 0.6) {
    try {
      const aiResult = await ai.classifyIntent(text);
      if (aiResult && aiResult.intent && Object.values(INTENTS).includes(aiResult.intent)) {
        return {
          ...base,
          intent: aiResult.intent,
          confidence: Math.max(base.confidence, Number(aiResult.confidence) || base.confidence),
          mode: aiResult.mode && MODE_BY_INTENT[aiResult.intent] ? aiResult.mode : MODE_BY_INTENT[aiResult.intent],
          requiresPipeline: PIPELINE_INTENTS.has(aiResult.intent),
          requiresCodeChanges: ['create_code', 'edit_code', 'fix_errors', 'game_dev', 'create_map', 'create_ui'].includes(aiResult.intent),
          rationale: `Refinado por IA: ${aiResult.rationale || ''}`
        };
      }
    } catch {
      // keep rule-based
    }
  }
  return base;
}
export default { classifyCommand, interpretCommand, INTENTS, MODE_BY_INTENT, PIPELINE_INTENTS };
