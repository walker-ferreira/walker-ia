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
 * - Descoberta real de estrutura de projeto antes de planejar
 * - Detecção automática de arquitetura (Roblox/Luau/Rojo, Node.js, Python, etc.)
 * - Fallback inteligente quando arquivos não existem
 * - Integração com git_log, git_status, git_diff como ferramentas de consulta
 */
import { ToolRegistry } from './tool_registry.js';
import { detectToolIntent } from './tool_router.js';
import { MegaPromptBuilder } from './mega_prompts.js';
import { getProjectContext, discoverProjectStructure } from './project_detector.js';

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
  write_file: 'Cria ou sobrescreve um arquivo no workspace. Retorna path e bytes escritos. USE PARA CRIAR ARQUIVOS DE TESTE (.test.js, .spec.js, test_*.lua, etc.).',
  edit_file: 'Substitui uma ocorrência exata de texto em um arquivo. Use replaceAll para múltiplas.',
  list_directory: 'Lista arquivos e diretórios de um caminho. Retorna entries com name, type, path.',
  search_code: 'Busca texto em arquivos do workspace. Retorna matches com file, line, preview.',
  apply_patch: 'Aplica um patch unificado a um arquivo.',
  run_command: 'Executa comando no workspace (com segurança). Retorna stdout, stderr, exitCode.',
  run_tests: 'EXECUTA testes do projeto (npm test / node --test). NÃO cria arquivos de teste — use write_file/edit_file para CRIAR testes.',
  git_status: 'Status do git no workspace (arquivos modificados, staged, untracked).',
  git_diff: 'Diff do git no workspace (mudanças não commitadas).',
  git_commit: 'Commit local (sem push). Requer message.',
  git_log: 'Histórico de commits do git. Args: count (default 20).',
  git_branch: 'Lista branches do git (locais e remotos).',
  github_read: 'Lê um arquivo do GitHub. Args: owner, repo, path, ref.',
  github_create_branch: 'Cria branch no GitHub. Args: owner, repo, branchName, base.',
  github_create_pull_request: 'Cria Pull Request no GitHub. Args: owner, repo, title, body, head, base.',
  file_exists: 'Verifica se um arquivo existe. Retorna exists, isFile, isDir.',
  file_info: 'Obtém informações detalhadas de um arquivo (tamanho, datas, tipo).',
  copy_file: 'Copia um arquivo dentro do workspace. Args: source, dest.',
  move_file: 'Move/renomeia um arquivo dentro do workspace. Args: source, dest.',
  delete_file: 'Exclui um arquivo do workspace. Args: path.',
  mkdir: 'Cria diretório. Args: path.',
  find_files: 'Encontra arquivos por padrão glob. Args: pattern, path.',
  read_json: 'Lê e parseia um arquivo JSON. Args: path.',
  write_json: 'Escreve um objeto como JSON formatado. Args: path, data, indent.',
  tts: 'Síntese de fala (text-to-speech) para arquivo WAV. Args: text.',
  screenshot: 'Captura de tela via computer use.',
  click: 'Clique do mouse em coordenadas via computer use. Args: x, y.',
  move: 'Move mouse para coordenadas via computer use. Args: x, y.',
  type: 'Digita texto via computer use. Args: text.',
  model3d: 'Gera modelo 3D (OBJ) de formas básicas. Args: shape (sphere/cube/pyramid/dragon_egg).',
  image: 'Gera imagem via IA (DALL-E 3). Args: prompt.'
};

const GIT_TOOLS = ['git_status', 'git_diff', 'git_log', 'git_branch', 'git_commit'];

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

function sanitizeArgs(args) {
  if (!args || typeof args !== 'object') return {};
  const sanitized = {};
  const sensitiveKeys = ['token', 'password', 'secret', 'key', 'auth', 'credential', 'api_key', 'apikey'];
  for (const [k, v] of Object.entries(args)) {
    if (sensitiveKeys.some(s => k.toLowerCase().includes(s))) {
      sanitized[k] = '***REDACTED***';
    } else if (typeof v === 'string' && v.length > 200) {
      sanitized[k] = v.slice(0, 200) + '...';
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
}

function getFileToolsForProject(projectType) {
  const baseTools = [...FILE_TOOLS];
  if (projectType === 'roblox') {
    return baseTools; // All file tools apply
  }
  return baseTools;
}

async function discoverAndFilterFiles(workspaceRoot, projectContext, maxFiles = 50) {
  const structure = await discoverProjectStructure(workspaceRoot);
  const relevantFiles = [];
  
  // Prioritize entry points and config files
  for (const entry of structure.entryPoints) {
    if (relevantFiles.length < maxFiles) relevantFiles.push({ path: entry, type: 'entry' });
  }
  for (const config of structure.configFiles) {
    if (relevantFiles.length < maxFiles) relevantFiles.push({ path: config, type: 'config' });
  }
  for (const srcDir of structure.sourceDirs) {
    if (relevantFiles.length >= maxFiles) break;
    try {
      const toolRegistry = new ToolRegistry(workspaceRoot);
      const result = await toolRegistry.execute('list_directory', { path: srcDir });
      if (result.ok && result.result.entries) {
        for (const entry of result.result.entries.slice(0, 20)) {
          if (relevantFiles.length >= maxFiles) break;
          if (entry.type === 'file' && /\.(js|ts|tsx|jsx|py|lua|luau|rs|go|java|cs|php|rb|json|yaml|yml|md)$/i.test(entry.name)) {
            relevantFiles.push({ path: entry.path, type: 'source' });
          }
        }
      }
    } catch {}
  }
  
  return {
    structure: {
      directories: structure.directories.slice(0, 30),
      entryPoints: structure.entryPoints,
      configFiles: structure.configFiles,
      sourceDirs: structure.sourceDirs,
      testDirs: structure.testDirs,
      hasGit: structure.hasGit
    },
    relevantFiles: relevantFiles.slice(0, maxFiles)
  };
}

/**
 * Analisa resultados de execução de ferramentas e determina próxima ação.
 * Permite que o modelo revise o plano baseado em resultados reais.
 * Inclui recuperação inteligente quando ferramentas falham.
 */
export async function analyzeToolResults(ai, originalPlan, results, userMessage, opts = {}) {
  const mode = opts.mode || 'FAST';
  const workspaceRoot = opts.workspaceRoot || process.cwd();
  
  // Check for failed tools that need recovery
  const failedSteps = results.filter((r, i) => !r.ok && !r.skipped);
  let recoveryHint = '';
  
  if (failedSteps.length > 0) {
    recoveryHint = '\n\nFALHAS DETECTADAS - RECUPERAÇÃO NECESSÁRIA:\n';
    for (const fail of failedSteps) {
      recoveryHint += `- ${fail.tool}: ${fail.error}\n`;
      // Suggest alternatives based on error type
      if (fail.error?.includes('não encontrado') || fail.error?.includes('not found')) {
        recoveryHint += `  → SUGESTÃO: Use find_files ou list_directory para localizar o caminho correto antes de tentar novamente.\n`;
      } else if (fail.error?.includes('permissão') || fail.error?.includes('permission') || fail.error?.includes('autorizada')) {
        recoveryHint += `  → SUGESTÃO: Verifique autorizações do projeto ou use ferramenta alternativa permitida.\n`;
      } else if (fail.error?.includes('oldString não encontrado') || fail.error?.includes('oldString occurs')) {
        recoveryHint += `  → SUGESTÃO: Use read_file primeiro para ver o conteúdo exato, depois edite com contexto correto.\n`;
      }
    }
  }
  
  const prompt = [
    `Mensagem original do usuário: "${String(userMessage)}"`,
    `Plano original: ${JSON.stringify(originalPlan, null, 2)}`,
    `Resultados da execução: ${JSON.stringify(results.map(r => ({ tool: r.tool, ok: r.ok, error: r.error, result: r.result ? 'OK' : undefined })), null, 2)}`,
    recoveryHint,
    '',
    'Analise os resultados e determine:',
    '1. O plano foi bem-sucedido? (success: boolean)',
    '2. Precisa de steps adicionais? (needsMoreSteps: boolean)',
    '3. Se sim, quais steps adicionais? (additionalSteps: array) - Use ferramentas de descoberta (find_files, list_directory, file_exists) para corrigir caminhos.',
    '4. Resposta final para o usuário (finalAnswer: string)',
    '5. Algum erro precisa de correção automática? (needsFix: boolean, fixAction: object)',
    '',
    'REGRAS DE RECUPERAÇÃO:',
    '- Se arquivo não encontrado: NÃO tente o mesmo caminho. Use find_files/list_directory primeiro.',
    '- Se permissão negada: NÃO repita. Use ferramenta alternativa ou peça autorização.',
    '- Se edição falhou: Leia o arquivo primeiro (read_file) para obter contexto exato.',
    '- Se comando falhou: Verifique git_status/git_diff para entender o estado.',
    'Responda APENAS JSON:',
    '{"success": true/false, "needsMoreSteps": true/false, "additionalSteps": [...], "finalAnswer": "...", "needsFix": true/false, "fixAction": {...}}'
  ].join('\n');

  try {
    const r = await ai.generateJson({
      prompt,
      systemPrompt: MegaPromptBuilder.forToolAnalysis(opts.mode || 'FAST'),
      temperature: 0,
      mode: opts.mode || 'FAST',
      taskHint: 'análise de resultados de ferramentas com recuperação',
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
  
  // 1) DETECTAR ARQUITETURA E ESTRUTURA REAL DO PROJETO
  const projectContext = await getProjectContext(workspaceRoot);
  const discovery = await discoverAndFilterFiles(workspaceRoot, projectContext);
  
  // 2) Keyword primeiro: instantâneo e determinístico (cobre comandos comuns)
  const quick = detectToolIntent(message);
  if (quick) {
    return { 
      source: 'keyword', 
      needsTools: true, 
      steps: [{ tool: quick.tool, args: quick.args, rationale: 'keyword' }], 
      finalAnswer: null,
      projectContext: projectContext.summary
    };
  }

  // 3) Sem match keyword: pede à IA para casos ambíguos/encadeados
  const schema = buildSchema();
  const toolList = ALL_TOOLS.map(t => `${t}: ${TOOL_DESCRIPTIONS[t] || ''}`).join('\n');
  const context = opts.context || '';
  
  const prompt = [
    `O usuário pediu: "${String(message)}"`,
    '',
    `=== CONTEXTO DO PROJETO (DETECTADO AUTOMATICAMENTE) ===`,
    projectContext.summary,
    '',
    `=== ESTRUTURA REAL DESCOBERTA ===`,
    `Diretórios principais: ${discovery.structure.directories.join(', ') || 'nenhum'}`,
    `Pontos de entrada: ${discovery.structure.entryPoints.join(', ') || 'não detectados'}`,
    `Arquivos de config: ${discovery.structure.configFiles.join(', ') || 'nenhum'}`,
    `Dirs de fonte: ${discovery.structure.sourceDirs.join(', ') || 'não detectados'}`,
    `Dirs de teste: ${discovery.structure.testDirs.join(', ') || 'não detectados'}`,
    `Git: ${discovery.structure.hasGit ? 'sim' : 'não'}`,
    '',
    `=== ARQUIVOS RELEVANTES ENCONTRADOS (amostra) ===`,
    discovery.relevantFiles.map(f => `${f.path} [${f.type}]`).join('\n') || 'nenhum',
    '',
    context ? `Contexto adicional:\n${context}` : '',
    `Ferramentas disponíveis:\n${toolList}`,
    '',
    'INSTRUÇÕES CRÍTICAS:',
    '- SEMPRE use caminhos que EXISTEM na estrutura descoberta acima.',
    '- NÃO assuma package.json, src/index.js, main.py, etc. sem evidência na lista de arquivos.',
    '- Para projetos Roblox/Luau: procure default.project.json, src/, *.luau, *.lua.',
    '- Para Node.js: procure package.json, tsconfig.json, src/ ou lib/.',
    '- Para Python: procure requirements.txt, pyproject.toml, src/ ou módulo principal.',
    '- SE arquivo não existir na lista: use find_files ou list_directory ANTES de read_file/edit_file.',
    '- Use git_status/git_diff/git_log como ferramentas de CONSULTA para entender estado do repo.',
    '- Respeite autorizações: ferramentas de escrita (write_file, edit_file, etc.) precisam permissão file:write.',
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
      systemPrompt: MegaPromptBuilder.forToolPlanning(opts.mode || 'FAST'),
      temperature: 0,
      mode: opts.mode || 'FAST',
      taskHint: 'planejamento de ferramentas por IA com descoberta real',
      schemaHint: schema
    });
    if (r.ok && r.data && Array.isArray(r.data.steps) && r.data.steps.length > 0) {
      // Validate and sanitize paths in args
      const validatedSteps = r.data.steps.map(step => ({
        ...step,
        args: sanitizeArgs(step.args)
      }));
      return { 
        source: 'ai', 
        needsTools: true, 
        steps: validatedSteps, 
        finalAnswer: r.data.finalAnswer || null,
        planRationale: r.data.planRationale || null,
        projectContext: projectContext.summary,
        discovery: discovery.structure
      };
    }
  } catch { /* IA indisponível */ }

  // Nenhuma ferramenta detectada
  return { source: 'keyword', needsTools: false, steps: [], finalAnswer: null, projectContext: projectContext.summary };
}

export { sanitizeArgs, getProjectContext, discoverAndFilterFiles, TOOL_DESCRIPTIONS, ALL_TOOLS, GIT_TOOLS };
export default { planTools, analyzeToolResults, sanitizeArgs, getProjectContext, discoverAndFilterFiles };