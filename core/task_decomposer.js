/**
 * Task Decomposer (Fase 4.5)
 *
 * Divide comandos complexos em subtarefas independentes, cada uma com
 * agente especializado, dependências e arquivos-alvo. Usa heurísticas
 * determinísticas (sem IA) para garantir reprodutibilidade e evitar
 * consumo desnecessário de tokens.
 */

const SUBTASK_PATTERNS = [
  {
    id: 'combat',
    pattern: /\b(combate|combat|ataque|dano|damage|kill|inimigo)\b/i,
    agent: 'gamedev',
    title: 'Sistema de Combate',
    files: ['src/server/CombatService.server.luau'],
    priority: 8
  },
  {
    id: 'inventory',
    pattern: /\b(invent[aá]rio|inventory|itens|items|equipamento)\b/i,
    agent: 'gamedev',
    title: 'Sistema de Inventário',
    files: ['src/shared/InventoryModule.luau'],
    priority: 7
  },
  {
    id: 'economy',
    pattern: /\b(moeda|coin|gold|dinheiro|economia|economy|gemas|gems|loja|shop)\b/i,
    agent: 'code',
    title: 'Sistema de Economia',
    files: ['src/server/EconomyService.server.luau'],
    priority: 7
  },
  {
    id: 'npc',
    pattern: /\b(npc|inimigo|ia do inimigo|enemy ai|fsm)\b/i,
    agent: 'gamedev',
    title: 'Sistema de NPC (FSM)',
    files: ['src/server/SmartNpcController.server.luau'],
    priority: 6
  },
  {
    id: 'ui',
    pattern: /\b(interface|ui|hud|menu|tela|screen|painel|button|botão)\b/i,
    agent: 'code',
    title: 'Interface do Usuário',
    files: ['src/client/UIController.client.luau'],
    priority: 7
  },
  {
    id: 'egg',
    pattern: /\b(ovo|egg|incuba|hatch|dragão|dragon)\b/i,
    agent: 'gamedev',
    title: 'Sistema de Ovos/Incubação',
    files: ['src/shared/EggSystemModule.luau', 'src/server/IncubationService.server.luau'],
    priority: 7
  },
  {
    id: 'network',
    pattern: /\b(rede|network|remote|event|comunica|sync|sincroniz)\b/i,
    agent: 'api',
    title: 'Configuração de Rede',
    files: ['src/shared/NetworkConfig.luau'],
    priority: 5
  },
  {
    id: 'security',
    pattern: /\b(seguran|security|exploit|prote|anti.?cheat|valid)\b/i,
    agent: 'review',
    title: 'Auditoria de Segurança',
    files: [],
    priority: 6
  },
  {
    id: 'test',
    pattern: /\b(teste|test|valid|verifica|check|qa)\b/i,
    agent: 'test',
    title: 'Testes e Validação',
    files: [],
    priority: 6
  },
  {
    id: 'data',
    pattern: /\b(database|data.?store|persist|save|load|armazen)\b/i,
    agent: 'code',
    title: 'Persistência de Dados',
    files: ['src/server/DataService.server.luau'],
    priority: 6
  }
];

/**
 * Divide um comando em subtarefas.
 * @param {string} command - Comando do usuário
 * @param {object} context - Contexto do projeto (arquivos existentes, tipo)
 * @returns {{ subtasks: Array, totalEstimated: number }}
 */
export function decomposeCommand(command, context = {}) {
  const subtasks = [];
  const seenIds = new Set();

  for (const sp of SUBTASK_PATTERNS) {
    if (sp.pattern.test(command) && !seenIds.has(sp.id)) {
      seenIds.add(sp.id);
      const existingFiles = (context.existingFiles || []).filter(f => sp.files.includes(f));
      subtasks.push({
        id: sp.id,
        title: sp.title,
        agent: sp.agent,
        priority: sp.priority,
        files: sp.files,
        filesExist: existingFiles.length,
        dependencies: sp.id === 'security' || sp.id === 'test' ? ['__all__'] : []
      });
    }
  }

  // Se nenhum padrão corresponde, cria uma subtarefa genérica de código
  if (subtasks.length === 0) {
    subtasks.push({
      id: 'generic',
      title: 'Implementação Principal',
      agent: 'code',
      priority: 7,
      files: [],
      filesExist: 0,
      dependencies: []
    });
  }

  // Garante que sempre haja review e test ao final
  if (!seenIds.has('security')) {
    subtasks.push({ id: 'security', title: 'Auditoria de Segurança', agent: 'review', priority: 6, files: [], filesExist: 0, dependencies: ['__all__'] });
  }
  if (!seenIds.has('test')) {
    subtasks.push({ id: 'test', title: 'Testes e Validação', agent: 'test', priority: 6, files: [], filesExist: 0, dependencies: ['__all__'] });
  }

  const totalEstimated = subtasks.reduce((sum, s) => sum + s.priority, 0);

  return { subtasks, totalEstimated };
}

/**
 * Resolve dependências "__all__" em IDs reais de subtarefas.
 */
export function resolveDependencies(subtasks) {
  const allIds = subtasks.filter(s => s.id !== 'security' && s.id !== 'test').map(s => s.id);
  return subtasks.map(s => ({
    ...s,
    dependencies: s.dependencies.includes('__all__') ? allIds : s.dependencies
  }));
}