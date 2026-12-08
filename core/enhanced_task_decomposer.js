/**
 * Enhanced Task Decomposer (Phase 3)
 *
 * Advanced hierarchical task decomposition with:
 * - Intent-driven phase planning
 * - Dependency graph analysis
 * - Risk-aware task splitting
 * - Parallel execution optimization
 * - Resource estimation
 */

import { eventBus } from './events.js';
import { aiConnector } from '../connectors/ai_connector.js';

const DECOMPOSITION_SCHEMA = `{
  "phases": [
    {
      "id": "phase_1",
      "name": "string",
      "objective": "string",
      "description": "string",
      "tasks": [
        {
          "id": "t1",
          "title": "string",
          "description": "string",
          "agent": "code|gamedev|roblox|review|test|fix|security|architect|api|github|deploy",
          "priority": 1-10,
          "dependencies": ["t0"],
          "files": ["string"],
          "tools": ["string"],
          "acceptanceCriteria": ["string"],
          "risk": "low|medium|high",
          "estimatedDurationMs": 0,
          "fallbackStrategy": "retry_with_fix|reduce_scope|alternative_approach|manual_intervention",
          "parallelizable": false,
          "requiredCapabilities": ["string"]
        }
      ],
      "dependencies": ["phase_0"],
      "parallelizable": false,
      "successCriteria": ["string"],
      "rollbackPoint": true
    }
  ],
  "overallObjective": "string",
  "totalEstimatedDurationMs": 0,
  "criticalPath": ["t1", "t2"],
  "resourceRequirements": {
    "models": ["model_id"],
    "tools": ["tool_name"],
    "estimatedTokens": 0,
    "estimatedCostUsd": 0
  }
}`;

const AGENT_CAPABILITIES = {
  code: { skills: ['code', 'refactor', 'edit', 'api', 'backend', 'frontend'], maxConcurrency: 2 },
  gamedev: { skills: ['gamedev', 'combat', 'npc', 'inventory', 'egg', 'dragon', 'luau'], maxConcurrency: 2 },
  roblox: { skills: ['roblox', 'luau', 'rojo', 'instance', 'datastore'], maxConcurrency: 2 },
  review: { skills: ['security', 'review', 'audit', 'code_review'], maxConcurrency: 2 },
  test: { skills: ['qa', 'test', 'validation', 'luau_analyze'], maxConcurrency: 2 },
  fix: { skills: ['fix', 'patch', 'debug', 'auto_fix'], maxConcurrency: 2 },
  security: { skills: ['security', 'audit', 'vulnerability', 'compliance'], maxConcurrency: 1 },
  architect: { skills: ['architect', 'planning', 'structure', 'compatibility', 'design_patterns'], maxConcurrency: 1 },
  api: { skills: ['api', 'rest', 'graphql', 'websocket', 'server'], maxConcurrency: 2 },
  github: { skills: ['github', 'git', 'pr', 'commit', 'push', 'merge'], maxConcurrency: 1 },
  deploy: { skills: ['deploy', 'publish', 'ci', 'rojo', 'open_cloud'], maxConcurrency: 1 }
};

export class EnhancedTaskDecomposer {
  constructor() {
    this.decompositionCache = new Map();
    this.maxCacheSize = 50;
  }

  async decomposeCommand(command, context = {}) {
    const cacheKey = this._generateCacheKey(command, context);
    if (this.decompositionCache.has(cacheKey)) {
      return this.decompositionCache.get(cacheKey);
    }

    try {
      const decomposition = await this._performDecomposition(command, context);
      this._cacheResult(cacheKey, decomposition);
      return decomposition;
    } catch (err) {
      // Fallback to deterministic decomposition
      return this._deterministicDecomposition(command, context);
    }
  }

  async _performDecomposition(command, context) {
    const existingFiles = context.existingFiles || [];
    const projectType = context.projectType || 'unknown';
    const mode = context.mode || 'AUTO';

    const prompt = [
      `Decomponha o comando em fases e tarefas hierárquicas executáveis.`,
      `Comando: ${String(command).slice(0, 8000)}`,
      `Tipo de projeto: ${projectType}`,
      `Modo: ${mode}`,
      `Arquivos existentes: ${existingFiles.slice(0, 30).join(', ') || 'nenhum'}`,
      `Capacidades dos agentes: ${JSON.stringify(AGENT_CAPABILITIES, null, 2)}`,
      ``,
      `Crie um plano com fases ordenadas, cada uma contendo tarefas atômicas.`,
      `Inclua: dependências, critérios de aceitação, riscos, estratégias de fallback,`,
      `pontos de rollback, estimativa de duração e requisitos de recursos.`,
      `Produza JSON estruturado. Não inclua texto fora do JSON.`
    ].join('\n');

    const systemPrompt = `Você é um decompositor de tarefas avançado. Crie planos hierárquicos executáveis, rastreáveis e com gestão de riscos. Responda APENAS JSON válido.`;

    const res = await aiConnector.generateJson({
      prompt,
      systemPrompt,
      temperature: 0.15,
      mode: 'PRO',
      taskHint: 'decomposição hierárquica avançada',
      schemaHint: DECOMPOSITION_SCHEMA,
      maxTokens: 8192
    });

    if (!res.ok) {
      throw new Error(`Falha na decomposição por IA: ${res.error}`);
    }

    return this._validateAndEnrich(res.data, context);
  }

  _deterministicDecomposition(command, context) {
    const lower = String(command).toLowerCase();
    const phases = [];

    // Phase 1: Analysis & Planning
    phases.push({
      id: 'phase_analysis',
      name: 'Análise e Planejamento',
      objective: 'Entender requisitos e criar plano técnico',
      tasks: [{
        id: 't_analyze',
        title: 'Analisar requisitos e contexto',
        description: 'Examinar comando, arquivos existentes e definir abordagem',
        agent: 'architect',
        priority: 8,
        dependencies: [],
        files: [],
        tools: ['read_file', 'list_directory'],
        acceptanceCriteria: ['Requisitos documentados', 'Abordagem definida'],
        risk: 'low',
        estimatedDurationMs: 10000,
        fallbackStrategy: 'retry_with_fix',
        parallelizable: false,
        requiredCapabilities: ['planning', 'analysis']
      }],
      dependencies: [],
      parallelizable: false,
      successCriteria: ['Plano técnico aprovado'],
      rollbackPoint: true
    });

    // Detect specific domains and create phases
    const detectedDomains = this._detectDomains(lower);
    let taskCounter = 1;

    for (const domain of detectedDomains) {
      const domainPhases = this._createDomainPhases(domain, taskCounter, context);
      phases.push(...domainPhases);
      taskCounter += domainPhases.reduce((sum, p) => sum + p.tasks.length, 0);
    }

    // Phase: Review & Security (always)
    phases.push({
      id: 'phase_review',
      name: 'Revisão e Segurança',
      objective: 'Validar qualidade, segurança e conformidade',
      tasks: [
        {
          id: `t_security_${taskCounter++}`,
          title: 'Auditoria de Segurança',
          description: 'Verificar vulnerabilidades, secrets, path traversal',
          agent: 'security',
          priority: 7,
          dependencies: [`t_analyze`],
          files: [],
          tools: ['read_file', 'search_code'],
          acceptanceCriteria: ['Nenhuma vulnerabilidade crítica', 'Secrets não expostos'],
          risk: 'high',
          estimatedDurationMs: 15000,
          fallbackStrategy: 'retry_with_fix',
          parallelizable: true,
          requiredCapabilities: ['security', 'audit']
        },
        {
          id: `t_test_${taskCounter++}`,
          title: 'Testes e Validação',
          description: 'Executar testes unitários, lint, typecheck',
          agent: 'test',
          priority: 7,
          dependencies: [`t_analyze`],
          files: [],
          tools: ['run_command', 'run_tests'],
          acceptanceCriteria: ['Todos os testes passam', 'Lint sem erros'],
          risk: 'medium',
          estimatedDurationMs: 30000,
          fallbackStrategy: 'retry_with_fix',
          parallelizable: true,
          requiredCapabilities: ['test', 'validation']
        }
      ],
      dependencies: phases.map(p => p.id).filter(id => id !== 'phase_analysis'),
      parallelizable: true,
      successCriteria: ['Security audit limpo', 'Testes passando'],
      rollbackPoint: true
    });

    // Phase: Deploy/Publish (if needed)
    if (/\b(publi|deploy|github|push|commit)\b/i.test(lower)) {
      phases.push({
        id: 'phase_deploy',
        name: 'Publicação e Deploy',
        objective: 'Publicar alterações no GitHub/deploy',
        tasks: [{
          id: `t_deploy_${taskCounter++}`,
          title: 'Commit e Push',
          description: 'Criar commit, push para branch, abrir PR se necessário',
          agent: 'github',
          priority: 6,
          dependencies: [`t_security_${taskCounter-2}`, `t_test_${taskCounter-1}`],
          files: [],
          tools: ['git_commit', 'git_push', 'github_pr'],
          acceptanceCriteria: ['Commit criado', 'Push realizado', 'PR aberta se aplicável'],
          risk: 'medium',
          estimatedDurationMs: 20000,
          fallbackStrategy: 'manual_intervention',
          parallelizable: false,
          requiredCapabilities: ['github', 'git']
        }],
        dependencies: ['phase_review'],
        parallelizable: false,
        successCriteria: ['Alterações publicadas'],
        rollbackPoint: false
      });
    }

    const totalDuration = phases.reduce((sum, p) => sum + p.tasks.reduce((s, t) => s + t.estimatedDurationMs, 0), 0);
    const criticalPath = this._calculateCriticalPath(phases);

    // Flatten all tasks from all phases for backward compatibility
    const subtasks = phases.flatMap(phase => 
      phase.tasks.map(task => ({
        id: task.id,
        title: task.title,
        description: task.description,
        agent: task.agent,
        priority: task.priority,
        dependencies: task.dependencies,
        files: task.files,
        tools: task.tools,
        acceptanceCriteria: task.acceptanceCriteria,
        risk: task.risk,
        estimatedDurationMs: task.estimatedDurationMs,
        fallbackStrategy: task.fallbackStrategy,
        parallelizable: task.parallelizable,
        requiredCapabilities: task.requiredCapabilities,
        phase: phase.id
      }))
    );

    return {
      subtasks, // Backward compatibility with original decomposeCommand
      phases,
      overallObjective: String(command).slice(0, 200),
      totalEstimatedDurationMs: totalDuration,
      criticalPath,
      resourceRequirements: {
        models: ['auto'],
        tools: [...new Set(phases.flatMap(p => p.tasks.flatMap(t => t.tools || [])))],
        estimatedTokens: Math.round(totalDuration / 100),
        estimatedCostUsd: 0
      }
    };
  }

  _detectDomains(command) {
    const domains = [];
    const patterns = {
      code: /\b(crie|implemente|desenvolva|edite|refatore|corrija|fun[cç][aã]o|classe|m[oó]dulo|api|backend|script)\b/i,
      gamedev: /\b(jogo|game|combate|combat|npc|invent[aá]rio|inventory|ovo|egg|drag[aã]o|dragon|miss[aã]o|quest|sistema de jogo)\b/i,
      roblox: /\b(roblox|luau|rojo|datastore|remote|event|instance|part|humanoid|workspace|players)\b/i,
      web: /\b(html|css|frontend|react|vue|interface|ui|p[aá]gina|site|web)\b/i,
      data: /\b(database|banco|sql|datastore|persist|save|load|modelo de dados)\b/i,
      infrastructure: /\b(docker|kubernetes|ci|cd|deploy|pipeline|infra)\b/i
    };

    for (const [domain, pattern] of Object.entries(patterns)) {
      if (pattern.test(command)) domains.push(domain);
    }

    return domains.length > 0 ? domains : ['code'];
  }

  _createDomainPhases(domain, startTaskId, context) {
    const phases = [];
    let taskId = startTaskId;

    switch (domain) {
      case 'code':
        phases.push({
          id: 'phase_implementation',
          name: 'Implementação de Código',
          objective: 'Escrever código conforme especificações',
          tasks: [{
            id: `t_impl_${taskId++}`,
            title: 'Implementar lógica principal',
            description: 'Criar arquivos, funções, classes conforme plano',
            agent: 'code',
            priority: 8,
            dependencies: ['t_analyze'],
            files: [],
            tools: ['write_file', 'edit_file', 'read_file'],
            acceptanceCriteria: ['Código implementado', 'Sintaxe válida'],
            risk: 'medium',
            estimatedDurationMs: 30000,
            fallbackStrategy: 'retry_with_fix',
            parallelizable: false,
            requiredCapabilities: ['code', 'edit']
          }],
          dependencies: ['phase_analysis'],
          parallelizable: false,
          successCriteria: ['Implementação completa'],
          rollbackPoint: true
        });
        break;

      case 'gamedev':
        phases.push({
          id: 'phase_gamedev_systems',
          name: 'Sistemas de Jogo',
          objective: 'Implementar sistemas de gameplay',
          tasks: this._createGamedevTasks(taskId),
          dependencies: ['phase_analysis'],
          parallelizable: false,
          successCriteria: ['Sistemas funcionais'],
          rollbackPoint: true
        });
        break;

      case 'roblox':
        phases.push({
          id: 'phase_roblox_structure',
          name: 'Estrutura Roblox/Rojo',
          objective: 'Criar estrutura compatível com Rojo',
          tasks: [{
            id: `t_rojo_${taskId++}`,
            title: 'Scaffold projeto Rojo',
            description: 'Criar estrutura de pastas, default.project.json, scripts',
            agent: 'roblox',
            priority: 8,
            dependencies: ['t_analyze'],
            files: [],
            tools: ['write_file', 'run_command'],
            acceptanceCriteria: ['Estrutura Rojo válida', 'Rojo build passa'],
            risk: 'low',
            estimatedDurationMs: 15000,
            fallbackStrategy: 'retry_with_fix',
            parallelizable: false,
            requiredCapabilities: ['roblox', 'rojo']
          }],
          dependencies: ['phase_analysis'],
          parallelizable: false,
          successCriteria: ['Projeto Rojo configurado'],
          rollbackPoint: true
        });
        break;

      case 'web':
        phases.push({
          id: 'phase_frontend',
          name: 'Desenvolvimento Frontend',
          objective: 'Criar interface de usuário',
          tasks: [{
            id: `t_frontend_${taskId++}`,
            title: 'Implementar componentes UI',
            description: 'Criar HTML/CSS/JS ou componentes React/Vue',
            agent: 'code',
            priority: 7,
            dependencies: ['t_analyze'],
            files: [],
            tools: ['write_file', 'edit_file'],
            acceptanceCriteria: ['UI renderiza', 'Responsivo', 'Acessível'],
            risk: 'medium',
            estimatedDurationMs: 25000,
            fallbackStrategy: 'retry_with_fix',
            parallelizable: false,
            requiredCapabilities: ['frontend', 'ui']
          }],
          dependencies: ['phase_analysis'],
          parallelizable: false,
          successCriteria: ['Frontend funcional'],
          rollbackPoint: true
        });
        break;
    }

    const totalDuration = phases.reduce((sum, p) => sum + p.tasks.reduce((s, t) => s + t.estimatedDurationMs, 0), 0);
    const criticalPath = this._calculateCriticalPath(phases);

    // Flatten all tasks from all phases for backward compatibility
    const subtasks = phases.flatMap(phase => 
      phase.tasks.map(task => ({
        id: task.id,
        title: task.title,
        description: task.description,
        agent: task.agent,
        priority: task.priority,
        dependencies: task.dependencies,
        files: task.files,
        tools: task.tools,
        acceptanceCriteria: task.acceptanceCriteria,
        risk: task.risk,
        estimatedDurationMs: task.estimatedDurationMs,
        fallbackStrategy: task.fallbackStrategy,
        parallelizable: task.parallelizable,
        requiredCapabilities: task.requiredCapabilities,
        phase: phase.id
      }))
    );

    return {
      subtasks, // Backward compatibility with original decomposeCommand
      phases,
      overallObjective: String(command).slice(0, 200),
      totalEstimatedDurationMs: totalDuration,
      criticalPath,
      resourceRequirements: {
        models: ['auto'],
        tools: [...new Set(phases.flatMap(p => p.tasks.flatMap(t => t.tools || [])))],
        estimatedTokens: Math.round(totalDuration / 100),
        estimatedCostUsd: 0
      }
    };
  }

  _createGamedevTasks(startTaskId) {
    const tasks = [];
    let taskId = startTaskId;

    const gamedevPatterns = {
      combat: { title: 'Sistema de Combate', agent: 'gamedev', files: ['src/server/CombatService.server.luau'] },
      inventory: { title: 'Sistema de Inventário', agent: 'gamedev', files: ['src/shared/InventoryModule.luau'] },
      npc: { title: 'Sistema NPC (FSM)', agent: 'gamedev', files: ['src/server/SmartNpcController.server.luau'] },
      economy: { title: 'Sistema de Economia', agent: 'code', files: ['src/server/EconomyService.server.luau'] },
      quest: { title: 'Sistema de Missões', agent: 'gamedev', files: ['src/shared/QuestModule.luau'] },
      ui: { title: 'Interface do Jogo', agent: 'code', files: ['src/client/UIController.client.luau'] }
    };

    // This would be populated based on detected patterns in the actual command
    // For now, return a generic implementation task
    tasks.push({
      id: `t_gamedev_${taskId++}`,
      title: 'Implementar Sistema de Jogo',
      description: 'Criar sistemas de gameplay conforme requisitos',
      agent: 'gamedev',
      priority: 8,
      dependencies: ['t_analyze'],
      files: [],
      tools: ['write_file', 'edit_file', 'run_command'],
      acceptanceCriteria: ['Sistemas implementados', 'Luau válido'],
      risk: 'medium',
      estimatedDurationMs: 40000,
      fallbackStrategy: 'retry_with_fix',
      parallelizable: false,
      requiredCapabilities: ['gamedev', 'luau']
    });

    return tasks;
  }

  _calculateCriticalPath(phases) {
    const criticalPath = [];
    for (const phase of phases) {
      for (const task of phase.tasks) {
        if (task.risk === 'high' || task.priority >= 8) {
          criticalPath.push(task.id);
        }
      }
    }
    return criticalPath;
  }

  _validateAndEnrich(decomposition, context) {
    if (!decomposition.phases || !Array.isArray(decomposition.phases)) {
      throw new Error('Decomposição inválida: phases ausente');
    }

    let totalDuration = 0;
    let taskCounter = 0;

    for (const phase of decomposition.phases) {
      if (!Array.isArray(phase.tasks)) phase.tasks = [];
      for (const task of phase.tasks) {
        taskCounter++;
        if (!task.id) task.id = `t_${taskCounter}`;
        if (!task.estimatedDurationMs) task.estimatedDurationMs = this._estimateTaskDuration(task);
        totalDuration += task.estimatedDurationMs;
        if (!task.fallbackStrategy) task.fallbackStrategy = 'retry_with_fix';
        if (!task.risk) task.risk = 'medium';
        if (!Array.isArray(task.acceptanceCriteria)) task.acceptanceCriteria = [];
        if (!Array.isArray(task.dependencies)) task.dependencies = [];
        if (!Array.isArray(task.files)) task.files = [];
        if (!Array.isArray(task.tools)) task.tools = [];
        if (!Array.isArray(task.requiredCapabilities)) task.requiredCapabilities = [];
        task.parallelizable = task.parallelizable === true;
      }
      if (!Array.isArray(phase.dependencies)) phase.dependencies = [];
      if (!Array.isArray(phase.successCriteria)) phase.successCriteria = [];
      phase.parallelizable = phase.parallelizable === true;
      phase.rollbackPoint = phase.rollbackPoint !== false;
    }

    decomposition.totalEstimatedDurationMs = totalDuration;
    if (!decomposition.criticalPath) decomposition.criticalPath = this._calculateCriticalPath(decomposition.phases);
    if (!decomposition.resourceRequirements) decomposition.resourceRequirements = { models: [], tools: [], estimatedTokens: 0, estimatedCostUsd: 0 };

    // Add flattened subtasks for backward compatibility
    const subtasks = decomposition.phases.flatMap(phase => 
      phase.tasks.map(task => ({
        id: task.id,
        title: task.title,
        description: task.description,
        agent: task.agent,
        priority: task.priority,
        dependencies: task.dependencies,
        files: task.files,
        tools: task.tools,
        acceptanceCriteria: task.acceptanceCriteria,
        risk: task.risk,
        estimatedDurationMs: task.estimatedDurationMs,
        fallbackStrategy: task.fallbackStrategy,
        parallelizable: task.parallelizable,
        requiredCapabilities: task.requiredCapabilities,
        phase: phase.id
      }))
    );
    decomposition.subtasks = subtasks;

    return decomposition;
  }

  _estimateTaskDuration(task) {
    const baseMs = 5000;
    const riskMultiplier = { low: 1, medium: 2, high: 4 };
    const priorityMultiplier = task.priority >= 8 ? 1.5 : task.priority >= 5 ? 1 : 0.8;
    return Math.round(baseMs * (riskMultiplier[task.risk] || 2) * priorityMultiplier);
  }

  _generateCacheKey(command, context) {
    return `${command.slice(0, 100)}:${context.projectType || 'unknown'}:${context.mode || 'AUTO'}`;
  }

  _cacheResult(key, result) {
    if (this.decompositionCache.size >= this.maxCacheSize) {
      const firstKey = this.decompositionCache.keys().next().value;
      this.decompositionCache.delete(firstKey);
    }
    this.decompositionCache.set(key, result);
  }

  resolveDependencies(phases) {
    const allTaskIds = phases.flatMap(p => p.tasks.map(t => t.id));
    return phases.map(phase => ({
      ...phase,
      tasks: phase.tasks.map(task => ({
        ...task,
        dependencies: task.dependencies.map(dep =>
          dep === '__all__' ? allTaskIds.filter(id => id !== task.id) : dep
        ).filter(dep => allTaskIds.includes(dep))
      }))
    }));
  }
}

export const enhancedTaskDecomposer = new EnhancedTaskDecomposer();
export default EnhancedTaskDecomposer;