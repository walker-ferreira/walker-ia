/**
 * Agent Registry (Fase 4.6)
 *
 * Registro de agentes especializados. O Master Agent seleciona
 * APENAS os agentes necessários conforme o comando, sem executar
 * todos desnecessariamente.
 */

export const SPECIALIZED_AGENTS = {
  architect: {
    name: 'ARCHITECT', role: 'Arquitetura de Software',
    skills: ['architect', 'planning', 'structure', 'compatibility'],
    patterns: /\b(arquitetura|architecture|estrutura|structure|refactor|refator|organiza|design pattern)\b/i
  },
  frontend: {
    name: 'FRONTEND', role: 'Desenvolvimento Frontend',
    skills: ['frontend', 'ui', 'html', 'css', 'react', 'vue'],
    patterns: /\b(frontend|interface|ui|hud|menu|tela|screen|html|css|react|vue|botão|button)\b/i
  },
  backend: {
    name: 'BACKEND', role: 'Desenvolvimento Backend',
    skills: ['backend', 'api', 'server', 'endpoint', 'service'],
    patterns: /\b(backend|servidor|server|api|endpoint|serviço|service|rest|graphql)\b/i
  },
  security: {
    name: 'SECURITY', role: 'Segurança',
    skills: ['security', 'audit', 'exploit', 'vulnerability'],
    patterns: /\b(seguran|security|exploit|vulnerab|anti.?cheat|ataque|injeção|injection)\b/i
  },
  database: {
    name: 'DATABASE', role: 'Banco de Dados',
    skills: ['database', 'sql', 'datastore', 'persistence'],
    patterns: /\b(banco|database|sql|datastore|data.?store|persist|armazen|query|modelo de dados)\b/i
  },
  roblox: {
    name: 'ROBLOX', role: 'Roblox e Luau',
    skills: ['roblox', 'luau', 'rojo', 'instance'],
    patterns: /\b(roblox|luau|rojo|instance|part|humanoid|workspace|game:GetService)\b/i
  },
  gamedev: {
    name: 'GAMEDEV', role: 'Desenvolvimento de Jogos',
    skills: ['gamedev', 'combat', 'npc', 'inventory', 'egg', 'dragon'],
    patterns: /\b(jogo|game|combate|combat|npc|inventário|inventory|ovo|egg|dragão|dragon|incuba|hatch)\b/i
  },
  qa: {
    name: 'QA', role: 'Testes e Qualidade',
    skills: ['qa', 'test', 'validation', 'quality'],
    patterns: /\b(teste|test|valid|verifica|check|qa|qualidade|quality)\b/i
  },
  github: {
    name: 'GITHUB', role: 'GitHub e Publicação',
    skills: ['github', 'git', 'commit', 'push', 'pr', 'publish'],
    patterns: /\b(github|git|commit|push|pull request|pr|publica|publish|branch|merge)\b/i
  },
  design: {
    name: 'DESIGN', role: 'Design de Interfaces',
    skills: ['design', 'theme', 'color', 'layout', 'ux'],
    patterns: /\b(design|tema|theme|cor|color|layout|ux|ui design|visual|estilo)\b/i
  },
  performance: {
    name: 'PERFORMANCE', role: 'Otimização de Desempenho',
    skills: ['performance', 'optimization', 'profiling', 'memory'],
    patterns: /\b(performance|otimiza|optimization|profiling|memória|memory|latência|latency|lento|slow|fps)\b/i
  }
};

/**
 * Seleciona os agentes necessários para um comando.
 * Sempre inclui 'architect' e 'qa' como base; adiciona especialistas
 * conforme o conteúdo do comando.
 * @param {string} command
 * @returns {{ agents: string[], primary: string }}
 */
export function selectAgents(command) {
  const selected = new Set(['architect', 'qa']); // base obrigatória
  let primary = 'backend';

  for (const [id, def] of Object.entries(SPECIALIZED_AGENTS)) {
    if (def.patterns.test(command)) {
      selected.add(id);
      if (primary === 'backend' && id !== 'architect' && id !== 'qa') primary = id;
    }
  }

  return { agents: [...selected], primary };
}

export default { SPECIALIZED_AGENTS, selectAgents };