/**
 * AI Tool Planner (Fase 8.1 — Walker funcional)
 *
 * Em vez de depender só de palavras-chave, pede ao modelo de IA que
 * selecione as ferramentas, defina parâmetros e encadeie tarefas.
 * Usa generateJson (schema) do ai_connector. Fallback: tool_router por keyword.
 * Agora inclui TODAS as ferramentas do ToolRegistry + ferramentas criativas.
 * 
 * Melhorias avançadas:
 * - Planejamento iterativo com análise de resultados
 * - Seleção inteligente de ferramentas pelo modelo
 * - Contexto preservado entre chamadas
 * - Autocorreção e revisão de planos
 * - Orquestração multi-agente
 */
import { ToolRegistry } from './tool_registry.js';
import { detectToolIntent } from './tool_router.js';

const CREATIVE_TOOLS = [
  'tts', 'screenshot', 'click', 'move', 'type', 'model3d', 'image'
];

const FILE_TOOLS = [
  'read_file', 'write_file', 'edit_file', 'list_directory', 'search_code',
  'apply_patch', 'run_command', 'run_tests', 'git_status', 'git_diff',
  'git_commit', 'git_log', 'git_branch', 'github_read', 'github_create_branch',
  'github_create_pull_request', 'file_exists', 'file_info', 'copy_file',
  'move_file', 'delete_file', 'mkdir', 'find_files', 'read_json', 'write_json'
];

const ALL_TOOLS = [...FILE_TOOLS, ...CREATIVE_TOOLS];

const TOOL_DESCRIPTIONS = {
  read_file: 'Lê um arquivo do workspace. Retorna conteúdo e tamanho.',
  write_file: 'Cria ou sobrescreve um arquivo no workspace. Retorna path e bytes escritos.',
  edit_file: 'Substitui uma ocorrência exata de texto em um arquivo. Use replaceAll para múltiplas.',
  list_directory: 'Lista arquivos e diretórios de um caminho. Retorna entries com name, type, path.',
  search_code: 'Busca texto em arquivos do workspace. Retorna matches com file, line, preview.',
  apply_patch: 'Aplica um patch unificado a um arquivo.',
  run_command: 'Executa comando no workspace (com segurança). Retorna stdout, stderr, exitCode.',
  run_tests: 'Executa os testes do projeto (npm test / node --test).',
  git_status: 'Status do git no workspace.',
  git_diff: 'Diff do git no workspace.',
  git_commit: 'Commit local (sem push).',
  git_log: 'Histórico de commits do git.',
  git_branch: 'Lista branches do git.',
  github_read: 'Lê um arquivo do GitHub.',
  github_create_branch: 'Cria branch no GitHub.',
  github_create_pull_request: 'Cria Pull Request no GitHub.',
  file_exists: 'Verifica se um arquivo existe.',
  file_info: 'Obtém informações detalhadas de um arquivo.',
  copy_file: 'Copia um arquivo dentro do workspace.',
  move_file: 'Move/renomeia um arquivo dentro do workspace.',
  delete_file: 'Exclui um arquivo do workspace.',
  mkdir: 'Cria diretório.',
  find_files: 'Encontra arquivos por padrão glob.',
  read_json: 'Lê e parseia um arquivo JSON.',
  write_json: 'Escreve um objeto como JSON formatado.',
  tts: 'Síntese de fala (text-to-speech) para arquivo WAV.',
  screenshot: 'Captura de tela via computer use.',
  click: 'Clique do mouse em coordenadas via computer use.',
  move: 'Move mouse para coordenadas via computer use.',
  type: 'Digita texto via computer use.',
  model3d: 'Gera modelo 3D (OBJ) de formas básicas.',
  image: 'Gera imagem via IA (DALL-E 3).'
};

function buildSchema() {
  const toolEnum = ALL_TOOLS.map(t => `"${t}"`).join(', ');
  return JSON.stringify({
    type: 'object',
    properties: {
      needsTools: { type: 'boolean' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            tool: { type: 'string', enum: ALL_TOOLS },
            args: { type: 'object' },
            rationale: { type: 'string' },
            dependsOn: { type: 'array', items: { type: 'integer' }, description: 'Índices de steps anteriores dos quais este depende' },
            expectedOutput: { type: 'string', description: 'O que se espera obter deste step' }
          },
          required: ['tool', 'args', 'rationale']
        }
      },
      finalAnswer: { type: 'string' },
      planRationale: { type: 'string', description: 'Explicação geral do plano' }
    },
    required: ['needsTools', 'steps']
  });
}

/**
 * Analisa resultados de execução de ferramentas e determina próxima ação.
 * Permite que o modelo revise o plano baseado em resultados reais.
 */
export async function analyzeToolResults(ai, originalPlan, results, userMessage, opts = {}) {
  const mode = opts.mode || 'FAST';
  
  const prompt = [
    `Mensagem original do usuário: "${String(userMessage)}"`,
    `Plano original: ${JSON.stringify(originalPlan, null, 2)}`,
    `Resultados da execução: ${JSON.stringify(results, null, 2)}`,
    '',
    'Analise os resultados e determine:',
    '1. O plano foi bem-sucedido? (success: boolean)',
    '2. Precisa de steps adicionais? (needsMoreSteps: boolean)',
    '3. Se sim, quais steps adicionais? (additionalSteps: array)',
    '4. Resposta final para o usuário (finalAnswer: string)',
    '5. Algum erro precisa de correção automática? (needsFix: boolean, fixAction: object)',
    '',
    'Responda APENAS JSON:',
    '{"success": true/false, "needsMoreSteps": true/false, "additionalSteps": [...], "finalAnswer": "...", "needsFix": true/false, "fixAction": {...}}'
  ].join('\n');

  try {
    const r = await ai.generateJson({
      prompt,
      systemPrompt: 'Você é o analisador de resultados do WALKER IA. Avalie execução real e determine próximos passos. Responda só JSON.',
      temperature: 0,
      mode,
      taskHint: 'análise de resultados de ferramentas',
      schemaHint: JSON.stringify({
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          needsMoreSteps: { type: 'boolean' },
          additionalSteps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tool: { type: 'string', enum: ALL_TOOLS },
                args: { type: 'object' },
                rationale: { type: 'string' }
              },
              required: ['tool', 'args', 'rationale']
            }
          },
          finalAnswer: { type: 'string' },
          needsFix: { type: 'boolean' },
          fixAction: { type: 'object' }
        },
        required: ['success', 'needsMoreSteps', 'finalAnswer']
      })
    });
    if (r.ok && r.data) return r.data;
  } catch { /* IA indisponível */ }
  
  return { success: results.length > 0 && results.every(r => r.ok === true), needsMoreSteps: false, finalAnswer: null, needsFix: false };
}

export async function planTools(ai, message, opts = {}) {
  const workspaceRoot = opts.workspaceRoot || process.cwd();
  const toolRegistry = new ToolRegistry(workspaceRoot);

  // 1) Keyword primeiro: instantâneo e determinístico (cobre comandos comuns)
  const quick = detectToolIntent(message);
  if (quick) {
    return { source: 'keyword', needsTools: true, steps: [{ tool: quick.tool, args: quick.args, rationale: 'keyword' }], finalAnswer: null };
  }

  // 2) Sem match keyword: pede à IA para casos ambíguos/encadeados
  const schema = buildSchema();

  const toolList = ALL_TOOLS.map(t => `${t}: ${TOOL_DESCRIPTIONS[t] || ''}`).join('\n');

  const context = opts.context || '';
  
  const prompt = [
    `O usuário pediu: "${String(message)}"`,
    context ? `Contexto relevante:\n${context}` : '',
    `Ferramentas disponíveis:\n${toolList}`,
    '',
    'INSTRUÇÕES:',
    '- Decida se precisa usar ferramentas. Se sim, liste os passos em ordem (encadeie se necessário).',
    '- Use dependsOn para indicar dependências entre steps (índices 0-based).',
    '- Use expectedOutput para descrever o que cada step deve produzir.',
    '- Se não precisar de ferramentas, retorne needsTools=false e steps=[]',
    '- Forneça planRationale explicando sua estratégia geral.',
    '- Responda APENAS JSON conforme o esquema.'
  ].filter(Boolean).join('\n');

  try {
    const r = await ai.generateJson({
      prompt,
      systemPrompt: 'Você é o planejador de ferramentas do WALKER IA. Selecione ferramentas reais e encadeie tarefas. Responda só JSON.',
      temperature: 0,
      mode: opts.mode || 'FAST',
      taskHint: 'planejamento de ferramentas por IA',
      schemaHint: schema
    });
    if (r.ok && r.data && Array.isArray(r.data.steps) && r.data.steps.length > 0) {
      return { 
        source: 'ai', 
        needsTools: true, 
        steps: r.data.steps, 
        finalAnswer: r.data.finalAnswer || null,
        planRationale: r.data.planRationale || null
      };
    }
  } catch { /* IA indisponível */ }

  // Nenhuma ferramenta detectada
  return { source: 'keyword', needsTools: false, steps: [], finalAnswer: null };
}

export default { planTools, analyzeToolResults };