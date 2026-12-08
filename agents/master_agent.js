import { BaseAgent } from './base_agent.js';
import { codeAgent } from './code_agent.js';
import { robloxAgent } from './roblox_agent.js';
import { gameDevAgent } from './gamedev_agent.js';
import { apiAgent } from './api_agent.js';
import { reviewAgent } from './review_agent.js';
import { testAgent } from './test_agent.js';
import { fixAgent } from './fix_agent.js';
import { githubAgent } from './github_agent.js';
import { deployAgent } from './deploy_agent.js';
import { eventBus } from '../core/events.js';
import { githubConnector } from '../connectors/github_connector.js';
import { aiConnector } from '../connectors/ai_connector.js';
import { modelRouter } from '../core/model_router.js';
import { resilienceManager } from '../core/resilience.js';
import { memoryManager } from '../core/memory_manager.js';
import { securityGuard } from '../core/security_guard.js';
import { toolsManager } from '../core/tools_manager.js';
import { authorizationManager, resolveProjectId, evaluateAutoSyncGate } from '../core/authorization.js';
import { deriveFinalStatus } from '../core/pipeline_verdict.js';
import { autonomyManager } from '../core/autonomy_manager.js';
import { buildPlan } from '../core/planner.js';
import { ToolRegistry } from '../core/tool_registry.js';
import { generateCodeChanges } from '../core/code_generator.js';
import { TaskQueue } from '../core/task_queue.js';
import { SharedMemory } from '../core/shared_memory.js';
import { resolveWorkspaceRoot } from '../core/workspace.js';
import { AgentPool } from '../core/agent_pool.js';
import { validateProject } from '../roblox/project_validator.js';
import { auditLogger } from '../core/audit_logger.js';
import { decomposeCommand, resolveDependencies } from '../core/task_decomposer.js';
import { enhancedTaskDecomposer } from '../core/enhanced_task_decomposer.js';
import { enhancedAgentPool } from '../core/enhanced_agent_pool.js';
import { enhancedContextBus } from '../core/enhanced_context_bus.js';
import { reasoningEngine } from '../core/reasoning_engine.js';
import { selfCorrectionCycle } from '../core/self_correction_cycle.js';
import { advancedSecurity } from '../core/advanced_security.js';
import { hardwareOptimizer } from '../core/hardware_optimizer.js';
import { interpretCommand } from '../core/command_interpreter.js';
import { getCapabilitiesSummary } from '../core/studio_capabilities.js';
import { failureRecovery } from '../core/failure_recovery.js';
import { selectBestModel } from '../core/smart_model_selector.js';
import { metricsCollector } from '../core/metrics_collector.js';
import { selectAgents } from '../core/agent_registry.js';
import { SelfHealingCycle } from '../core/self_healing.js';
import { providerManager } from '../core/provider_manager.js';
import ProjectMemory from '../core/project_memory.js';
import fs from 'node:fs';
import path from 'node:path';

export class MasterAgent extends BaseAgent {
  constructor() {
    super('MASTER_AGENT', 'Coordenador Geral e Orquestrador Multiagente');
    this.running = false; // FASE 8.1: indica pipeline ativo (evita status error stale)
    this.agents = {
      code: codeAgent,
      roblox: robloxAgent,
      gamedev: gameDevAgent,
      api: apiAgent,
      review: reviewAgent,
      test: testAgent,
      fix: fixAgent,
      github: githubAgent,
      deploy: deployAgent
    };
    this.agentPool = new AgentPool({
      agents: [
        { name: 'code', provider: 'multi', model: 'auto', skills: ['code', 'refactor', 'edit'], capacity: 2, priority: 8 },
        { name: 'roblox', provider: 'multi', model: 'auto', skills: ['roblox', 'luau', 'rojo'], capacity: 2, priority: 8 },
        { name: 'gamedev', provider: 'multi', model: 'auto', skills: ['gamedev', 'combat', 'npc', 'inventory'], capacity: 2, priority: 7 },
        { name: 'security', provider: 'multi', model: 'auto', skills: ['security', 'review', 'audit'], capacity: 2, priority: 7 },
        { name: 'architect', provider: 'multi', model: 'auto', skills: ['architect', 'planning', 'compatibility'], capacity: 2, priority: 6 },
        { name: 'fix', provider: 'multi', model: 'auto', skills: ['fix', 'patch'], capacity: 2, priority: 7 },
        { name: 'qa', provider: 'local', model: 'luau-analyze', skills: ['qa', 'test'], capacity: 2, priority: 6 },
        { name: 'github', provider: 'github-api', model: 'rest', skills: ['github', 'pr', 'git'], capacity: 1, priority: 5 },
        { name: 'deploy', provider: 'open-cloud', model: 'rojo', skills: ['deploy', 'publish'], capacity: 1, priority: 5 }
      ]
    });
  }

  getAgentsStatus() {
    // FASE 8.1: status stale 'error'/'done'/'success'/'completed' de tarefa antiga nao deve persistir quando ocioso.
    const norm = (s) => {
      if (this.running) return s;
      if (s === 'error' || s === 'done' || s === 'success' || s === 'completed') return 'idle';
      return s;
    };
    const list = [{ name: this.name, role: this.role, status: norm(this.status), executionId: this.currentExecutionId }];
    for (const ag of Object.values(this.agents)) {
      list.push({ name: ag.name, role: ag.role, status: norm(ag.status), executionId: this.currentExecutionId });
    }
    return list;
  }

  resetAgentStatuses() {
    this.status = 'idle';
    for (const ag of Object.values(this.agents)) {
      ag.status = 'idle';
    }
  }

  /**
   * FASE 5.0: Avaliação crítica dos resultados produzidos.
   * Combina evidências determinísticas (testes, achados, arquivos) com uma
   * estratégia de replanejamento quando a abordagem inicial não bastou.
   */
  evaluateCritically(report, contextBus) {
    const failed = report.testSummary?.failed || 0;
    const passed = report.testSummary?.passed || 0;
    const total = report.testSummary?.total || 0;
    const files = contextBus.getAllFiles().length;
    const blocking = contextBus.findings.filter(
      f => !f.resolved && (f.severity === 'critical' || f.severity === 'error')
    ).length;

    let verdict = 'solid';
    let replanNeeded = false;
    let replanStrategy = null;

    if (report.finalStatus === 'failed' || failed > 0 || blocking > 0) {
      verdict = 'insufficient';
      replanNeeded = true;
      if (failed > 0 && files === 0) {
        replanStrategy = 'Nenhuma geração aplicada e há testes falhando: simplificar o escopo e regenerar com modelo mais capaz (PRO/ULTRA).';
      } else if (blocking > 0) {
        replanStrategy = 'Achados bloqueantes persistem: revisar o código gerado com foco nos erros críticos antes de retestar.';
      } else {
        replanStrategy = 'Testes falhando após correções: decompor o comando em subtarefas menores e corrigir incrementalmente.';
      }
    } else if (report.finalStatus === 'partial' || report.pendingWarnings > 0) {
      verdict = 'acceptable_with_warnings';
      replanStrategy = 'Resultado parcial: preencher avisos pendentes em uma próxima passada.';
    } else if (total > 0 && passed === total && files > 0) {
      verdict = 'solid';
    }

    return { verdict, replanNeeded, replanStrategy, evidence: { failed, passed, total, files, blocking } };
  }

  async executeCommand(commandText, contextBus, options = {}) {
    this.running = true; // FASE 8.1
    this.currentExecutionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.resetAgentStatuses();
    const shortTitle = commandText.length > 90 ? `${commandText.slice(0, 90)}...` : commandText;
    const taskId = `task_${Date.now()}`;
    const workspaceRoot = resolveWorkspaceRoot(options.workspaceRoot);
    // FASE 5.0: concorrência adaptativa conforme RAM/CPU disponíveis
    const adaptiveConcurrency = options.maxConcurrency
      || resilienceManager.computeAdaptiveConcurrency(3);
    const taskQueue = new TaskQueue(workspaceRoot, { maxConcurrency: adaptiveConcurrency });
    const sharedMemory = new SharedMemory(workspaceRoot);
    this.taskQueue = taskQueue;
    this.sharedMemory = sharedMemory;

    // FASE 7: Inspeção de segurança contra prompt injection / exfiltração / Roblox Studio
    const securityCheck = securityGuard.inspectPrompt(commandText);
    if (!securityCheck.safe) {
      throw new Error(securityCheck.reason);
    }

    // FASE 5.0: interpretação de linguagem natural (classificador + refinamento por IA)
    const intent = options.intent || await interpretCommand(commandText, aiConnector);
    const resolvedMode = (intent && intent.mode) ? intent.mode : modelRouter.resolveMode(options.mode || 'AUTO', commandText);
    const preferredModel = options.model || 'auto';
    // Use provided signal or create new task context
    const taskCtx = options.signal 
      ? { controller: { signal: options.signal } }
      : resilienceManager.createTaskContext(taskId, shortTitle, options.timeoutMs || 180_000);

    // FASE 4.5: Decomposição de comandos complexos em subtarefas
    const existingFiles = contextBus.getAllFiles().map(f => f.path);
    // Phase 3: Use enhanced AI-driven hierarchical decomposition when AI is available
    let decomposition;
    if (options.enableAiAnalysis !== false) {
      try {
        decomposition = await enhancedTaskDecomposer.decomposeCommand(commandText, { existingFiles });
        // Ensure backward compatibility - enhanced decomposer should return subtasks
        if (!decomposition?.subtasks || !Array.isArray(decomposition.subtasks)) {
          throw new Error('Enhanced decomposer returned invalid format');
        }
      } catch (err) {
        console.warn('[MasterAgent] Enhanced decomposition failed, falling back:', err.message);
        decomposition = decomposeCommand(commandText, { existingFiles });
      }
    } else {
      decomposition = decomposeCommand(commandText, { existingFiles });
    }
    const subtasks = resolveDependencies(decomposition.subtasks);
    if (subtasks.length > 1) {
      auditLogger.log('MASTER_AGENT', 'decompose', 'info', { subtaskCount: subtasks.length, ids: subtasks.map(s => s.id), hierarchical: decomposition.hierarchical });
    }

    // FASE 4.5: Seleção inteligente de modelo
    const taskHint = subtasks[0]?.agent === 'gamedev' ? 'gamedev' : 'code';
    const modelSelection = selectBestModel(taskHint);
    const effectiveModel = preferredModel !== 'auto' ? preferredModel : (modelSelection.model || 'auto');
    if (modelSelection.model) {
      auditLogger.log('MASTER_AGENT', 'model_selected', 'info', { model: modelSelection.provider + '/' + modelSelection.model, reason: modelSelection.reason });
    }

    // Reset do recovery manager para novo pipeline
    failureRecovery.reset();

    // FASE 4.6: Seleção dinâmica de agentes especializados (apenas os necessários)
    const agentSelection = selectAgents(commandText);
    auditLogger.log('MASTER_AGENT', 'agents_selected', 'info', { agents: agentSelection.agents, primary: agentSelection.primary });

    // FASE 4.6: Memória persistente por projeto (decisões, erros, soluções)
    const projectId = resolveProjectId({ owner: options.owner, repo: options.repo });
    const projectMemory = new ProjectMemory(projectId);
    // FASE 5.0: recupera soluções comprovadas para o contexto de planejamento
    const provenSolutions = projectMemory.getProvenSolutions(commandText.slice(0, 200));

    // FASE 4.6: Verifica orçamento antes de operações de IA
    const budgetCheck = providerManager.checkBudget();
    if (!budgetCheck.allowed) {
      auditLogger.log('MASTER_AGENT', 'budget_blocked', 'warning', { reason: budgetCheck.reason });
    }
    // FASE 5.0: modelos gratuitos disponíveis (prioriza custo zero quando orçamento apertado)
    const freeModels = providerManager.detectFreeModels();

    return this.run(`Executar [${resolvedMode}]: "${shortTitle}"`, async () => {
      const startTime = Date.now();
      auditLogger.startCorrelation(taskId);
      auditLogger.log('MASTER_AGENT', 'pipeline_start', 'info', { mode: resolvedMode, model: preferredModel, command: shortTitle });
      eventBus.emitEvent('pipeline:start', {
        taskId,
        mode: resolvedMode,
        model: preferredModel,
        commandPreview: shortTitle,
        timestamp: new Date().toISOString()
      });

      const commandLower = commandText.toLowerCase();
      const report = {
        taskId,
        mode: resolvedMode,
        command: commandText,
        commandPreview: shortTitle,
        startedAt: new Date().toISOString(),
        steps: [],
        intent: intent,
        plan: null,
        codeGeneration: null,
        taskQueue: null,
        sharedMemory: null,
        aiAnalysis: null,
        reviewSummary: null,
        fixesSummary: null,
        testSummary: null,
        githubSummary: null,
        deploySummary: null,
        // Status final é calculado com base em evidências reais ao final do pipeline.
        finalStatus: 'running'
      };

      const totalSteps = 7;
      let stepIndex = 0;
      let lastStepTime = Date.now();

      const onEvent = options.onEvent || (() => {});

      const recordStep = (name, agentName, details) => {
        stepIndex += 1;
        const now = Date.now();
        const stepDurationMs = now - lastStepTime;
        // Fase 4.6: timestamps completos de início e término para comprovar paralelismo
        const stepStart = new Date(lastStepTime).toISOString();
        const stepEnd = new Date(now).toISOString();
        lastStepTime = now;
        const progress = Math.min(95, Math.round((stepIndex / totalSteps) * 100));
        resilienceManager.updateTaskProgress(taskId, {
          progress,
          currentStep: name,
          stepsCompleted: stepIndex,
          totalSteps
        });
        const step = { name, agent: agentName, details, startTimestamp: stepStart, endTimestamp: stepEnd, timestamp: stepEnd, durationMs: stepDurationMs };
        report.steps.push(step);
        auditLogger.log(agentName, 'step', 'info', { step: name, startTimestamp: stepStart, endTimestamp: stepEnd, durationMs: stepDurationMs, progress });
        eventBus.emitEvent('pipeline:step', step);
        onEvent('progress', { stage: name, message: details, progress, stepIndex, totalSteps, elapsedMs: now - startTime, agent: agentName });
      };

      try {
        // Recuperar memória relevante (economiza tokens carregando só o necessário)
        const relevantMemory = memoryManager.retrieveRelevantContext(commandText);

        // 1. Carregamento de projeto (CORREÇÃO: setProject antes de setFile para não apagar os arquivos!)
        await resilienceManager.checkpointGuard(taskId, 'carregar_projeto');
        if (contextBus.getAllFiles().length === 0) {
          const owner = options.owner || process.env.GITHUB_OWNER || 'walker-ferreira';
          const repo = options.repo || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';

          if (githubConnector.isConfigured() && !options.skipGithubFetch) {
            recordStep(`Carregar Repositório GitHub ${owner}/${repo}`, 'GITHUB_AGENT', 'Buscando árvore de arquivos');
            const fetchRes = await this.agents.github.fetchRepoTree(owner, repo);
            if (fetchRes.files && fetchRes.files.length > 0) {
              contextBus.setProject(`github://${owner}/${repo}`, repo, 'roblox');
              for (const f of fetchRes.files) {
                contextBus.setFile(f.path, f.content);
              }
            }
          }

          if (contextBus.getAllFiles().length === 0 && (resolvedMode === 'GAME_DEV' || /\b(roblox|luau|jogo|combate|invent[aá]rio|npc)\b/.test(commandLower))) {
            recordStep('Inicializar Estrutura Roblox Rojo', 'ROBLOX_AGENT', 'Criando estrutura compatível com Rojo');
            await this.agents.roblox.scaffoldRojoProject('WalkerRobloxExperience', contextBus);
            await this.agents.roblox.createServerService('Economy', contextBus);
            await this.agents.roblox.createClientController('UI', contextBus);
          }
        }

        // Checkpoint automático pré-alterações
        contextBus.createCheckpoint('pre_pipeline');
        resilienceManager.saveDiskCheckpoint(`pre_${Date.now()}`, contextBus, { taskId, mode: resolvedMode });

        // 2. Recursos especializados de Game Dev quando solicitados
        await resilienceManager.checkpointGuard(taskId, 'gamedev');
        if (resolvedMode === 'GAME_DEV' || /\b(combate|combat)\b/.test(commandLower)) {
          if (/\b(combate|combat|ataque|dano)\b/.test(commandLower)) {
            recordStep('Gerar Sistema de Combate Server-Side', 'GAMEDEV_AGENT', 'Criando CombatService.server.luau');
            await this.agents.gamedev.generateCombatSystem(contextBus);
          }
          if (/\b(invent[aá]rio|inventory|itens)\b/.test(commandLower)) {
            recordStep('Gerar Sistema de Inventário', 'GAMEDEV_AGENT', 'Criando InventoryModule.luau');
            await this.agents.gamedev.generateInventorySystem(contextBus);
          }
          if (/\b(npc|inimigo|ia do inimigo)\b/.test(commandLower)) {
            recordStep('Gerar NPC Inteligente (FSM)', 'GAMEDEV_AGENT', 'Criando SmartNpcController.luau');
            await this.agents.gamedev.generateSmartNpcSystem(contextBus);
          }
        }

        // 3. Análise / Planejamento Multimodelos (ou paralela em MULTI_AGENT)
        await resilienceManager.checkpointGuard(taskId, 'ai_planning');
        if (options.enableAiAnalysis !== false) {
          try {
            recordStep(`Planejamento Inteligente (${resolvedMode})`, 'MASTER_AGENT', `Consultando roteador multimodelos (${preferredModel})`);
            const filesSummary = contextBus.getAllFiles().slice(0, 15).map(f => `${f.path} (${f.content.length} chars)`).join(', ');
            const systemPrompt = `Você é o WALKER IA (${resolvedMode}), agente autônomo especialista em engenharia de software e desenvolvimento de jogos Roblox/Luau. Nunca sugira abrir o Roblox Studio. Responda de forma objetiva em pt-BR.`;

            if (resolvedMode === 'MULTI_AGENT') {
              const [archReply, secReply] = await Promise.all([
                aiConnector.generateText({
                  prompt: `Objetivo: ${commandText.slice(0, 6000)}\nArquivos no contexto: ${filesSummary || 'nenhum'}\nCrie um plano técnico objetivo.`,
                  systemPrompt,
                  mode: 'PRO',
                  preferredModel,
                  taskHint: 'planejamento arquitetura',
                  signal: taskCtx.controller.signal
                }),
                aiConnector.generateText({
                  prompt: `Analise riscos de segurança e performance para: ${commandText.slice(0, 4000)}\nArquivos: ${filesSummary || 'nenhum'}`,
                  systemPrompt,
                  mode: 'ULTRA',
                  preferredModel,
                  taskHint: 'seguranca revisao',
                  signal: taskCtx.controller.signal
                })
              ]);
              report.aiAnalysis = `### Plano Arquitetural\n${archReply}\n\n### Auditoria Paralela\n${secReply}`;
            } else {
              const provenCtx = provenSolutions.length
                ? `\nSoluções comprovadas anteriores: ${provenSolutions.slice(0, 5).map(s => s.solution).join(' | ')}`
                : '';
              const agentsCtx = `\nAgentes especialistas selecionados: ${agentSelection.agents.join(', ')}`;
              report.aiAnalysis = await aiConnector.generateText({
                prompt: `Comando: ${commandText.slice(0, 12000)}\nArquivos no contexto: ${filesSummary || 'nenhum'}\nProjetos em memória: ${relevantMemory.relevantProjects.map(p => p.name).join(', ') || 'nenhum'}${provenCtx}${agentsCtx}`,
                systemPrompt,
                mode: resolvedMode,
                preferredModel,
                taskHint: commandText.slice(0, 300),
                signal: taskCtx.controller.signal
              });
            }

            // Planejamento estruturado (validado)
            try {
              const availableTools = await toolsManager.detectAvailableTools();
              report.plan = await buildPlan({
                command: commandText,
                intent,
                contextFiles: contextBus.getAllFiles().slice(0, 30),
                availableTools,
                ai: aiConnector
              });
            } catch (planErr) {
              report.plan = { error: planErr.message, source: 'ai_failed' };
              eventBus.emitEvent('planning:failed', { taskId, error: planErr.message });
            }
          } catch (aiErr) {
            report.aiAnalysis = { error: aiErr.message };
            report.plan = { error: aiErr.message, source: 'ai_failed' };
            eventBus.emitEvent('ai:planning_failed', { taskId, error: aiErr.message });
          }
        }

        // 3b. Geração real de código (quando IA disponível e intent exige alterações)
        report.codeGeneration = null;
        const hasAiProvider = Object.values(aiConnector.getProviderStatus()).some(p => p.configured);
        if (hasAiProvider && intent?.requiresCodeChanges && options.enableCodeGeneration !== false) {
          await resilienceManager.checkpointGuard(taskId, 'code_generation');
          recordStep('Geração Real de Código', 'MASTER_AGENT', 'Gerando e aplicando alterações via IA');
          const workspaceRoot = resolveWorkspaceRoot(options.workspaceRoot);
          const toolRegistry = new ToolRegistry(workspaceRoot);
          try {
            const codeResult = await generateCodeChanges({
              command: commandText,
              intent,
              plan: report.plan && !report.plan.error ? report.plan : null,
              contextFiles: contextBus.getAllFiles(),
              ai: aiConnector,
              toolRegistry
            });
            report.codeGeneration = codeResult;
            if (codeResult.applied) {
              for (const c of codeResult.applied) {
                const r = await toolRegistry.execute('read_file', { path: c.path });
                if (r.ok) contextBus.setFile(c.path, r.result.content);
              }
            }
            if (!codeResult.ok) {
              eventBus.emitEvent('code_generation:failed', { taskId, error: codeResult.error });
            }
          } catch (cgErr) {
            report.codeGeneration = { ok: false, error: cgErr.message };
            eventBus.emitEvent('code_generation:failed', { taskId, error: cgErr.message });
          }
        }

        // 4-7. Execução multiagente via TaskQueue (dependências + paralelismo)
        await resilienceManager.checkpointGuard(taskId, 'review');
        const codeTaskIds = (report.codeGeneration?.applied || []).map((_, i) => `code_${i}`);
        // Create a synthetic code task if code gen ran
        const hasCodeTask = Boolean(report.codeGeneration?.ok);
        const codeTaskId = hasCodeTask ? 'code_generation' : null;
        if (codeTaskId) {
          taskQueue.create({ id: codeTaskId, title: 'Geração de Código', agent: 'code', priority: 8, files: (report.codeGeneration.applied || []).map(a => a.path) });
          const ct = taskQueue.get(codeTaskId);
          ct.status = 'completed';
          ct.result = report.codeGeneration;
          ct.completedAt = new Date().toISOString();
          taskQueue._save();
        }

        // Review tasks (parallel): Security, Architect
        const reviewTasks = [];
        {
          const secId = 'review_security';
          taskQueue.create({ id: secId, title: 'Security: Auditoria de Vulnerabilidades', agent: 'security', priority: 6, dependencies: codeTaskId ? [codeTaskId] : [], files: [] });
          reviewTasks.push(secId);
        }
        {
          const archId = 'review_architect';
          taskQueue.create({ id: archId, title: 'Architect: Compatibilidade e Arquitetura', agent: 'architect', priority: 5, dependencies: codeTaskId ? [codeTaskId] : [], files: [] });
          reviewTasks.push(archId);
        }

        // Fix task (depends on ALL mandatory reviews — security AND architect)
        // Fase 4.6: fix_issues só executa após todas as revisões obrigatórias
        // concluírem, evitando corrigir sobre código ainda não revisado.
        taskQueue.create({ id: 'fix_issues', title: 'Fix: Correção Automática', agent: 'fix', priority: 7, dependencies: [...reviewTasks], files: [] });

        // QA task (depends on fix completion — Fase 4.6: QA aguarda correções)
        taskQueue.create({ id: 'qa_tests', title: 'QA: Executar Testes', agent: 'qa', priority: 6, dependencies: ['fix_issues'], files: [] });

        // Distribuição inteligente via AgentPool (especialidade + carga)
        const distribution = this.agentPool.distribute(
          taskQueue.all().filter(t => t.status === 'pending').map(t => ({ id: t.id, skill: t.agent, priority: t.priority }))
        );
        report.agentPoolDistribution = distribution;
        eventBus.emitEvent('agent_pool:distributed', { taskId, assignments: distribution.assignments.length });

        // Create task-to-assignment map for provider/model routing
        const assignmentMap = new Map();
        for (const a of distribution.assignments) {
          assignmentMap.set(a.taskId, { provider: a.provider, model: a.model });
        }

        const executor = async (t) => {
          // Get assigned provider/model for this task
          const assignment = assignmentMap.get(t.id) || { provider: 'multi', model: 'auto' };
          const taskContext = { ...t, assignedProvider: assignment.provider, assignedModel: assignment.model };
          if (t.agent === 'qa') {
            recordStep('Validação Estática e Testes de Integridade', 'TEST_AGENT', 'Verificando se arquivos atendem aos critérios de qualidade');
            let testResult = await this.agents.test.runTests(contextBus, taskContext);

            // FASE 4.6: Ciclo de autocorreção — se testes falharam, tenta curar
            if (testResult.failed > 0) {
              recordStep('Autocorreção (Self-Healing)', 'FIX_AGENT', `${testResult.failed} teste(s) falharam; iniciando ciclo de cura`);
              const healCycle = new SelfHealingCycle({ contextBus, maxAttempts: 3 });
              const healResult = await healCycle.heal(testResult.results.filter(r => !r.passed));
              report.selfHealing = healResult;
              auditLogger.log('SELF_HEAL', 'cycle_complete', healResult.healed ? 'success' : 'failure', {
                attempts: healResult.attempts, remaining: healResult.remaining, rolledBack: healResult.rolledBack
              });
              // Reexecuta testes após cura
              if (healResult.healed || healResult.fixedFiles.length > 0) {
                testResult = await this.agents.test.runTests(contextBus, taskContext);
              }
              // Registra correção malsucedida na memória (evita repetir)
              if (!healResult.healed) {
                for (const f of healResult.fixedFiles) {
                  projectMemory.recordFailedFix(f, 'SELF_HEAL', healResult.attempts);
                }
              }
            }

            report.testSummary = testResult;
            return { tests: testResult };
          }
          if (t.agent === 'security') {
            recordStep('Análise Estática e Auditoria de Segurança', 'REVIEW_AGENT', 'Escaneando arquivos por bugs e vulnerabilidades');
            const reviewResult = await this.agents.review.reviewProject(contextBus, taskContext);
            report.reviewSummary = reviewResult;
            return { review: reviewResult };
          }
          if (t.agent === 'architect') {
            recordStep('Arquitetura e Compatibilidade', 'ARCHITECT_AGENT', 'Verificando organização e dependências');
            const archResult = await this.agents.review.reviewArchitecture(contextBus, taskContext);
            report.architectSummary = archResult;
            return { architect: archResult };
          }
          if (t.agent === 'fix') {
            const reviewResult = report.reviewSummary;
            if (reviewResult && reviewResult.totalFindings > 0) {
              recordStep('Correção Automática de Falhas', 'FIX_AGENT', `Aplicando correções para ${reviewResult.totalFindings} apontamentos`);
              const fixResult = await this.agents.fix.fixFindings(contextBus, taskContext);
              report.fixesSummary = fixResult;
              memoryManager.recordErrorSolution({
                error: `${reviewResult.totalFindings} apontamentos detectados em ${contextBus.projectName}`,
                solution: `${fixResult.appliedFixesCount} correções determinísticas aplicadas`,
                file: contextBus.projectName
              });
            } else {
              report.fixesSummary = { summary: 'Nenhum erro encontrado; nenhuma correção necessária.', appliedFixesCount: 0 };
            }
            return { fixes: report.fixesSummary };
          }
          return { skipped: true };
        };

        // Run all tasks (dependencies respected, max 2 concurrent)
        try {
          await taskQueue.run(executor, { onProgress: (t, status) => {
            eventBus.emitEvent('task:progress', { taskId: t.id, status, agent: t.agent });
          } });
        } finally {
          for (const a of distribution.assignments) {
            this.agentPool.release(a.agent);
          }
        }

        // Validação estrutural Rojo/Roblox quando houver default.project.json no workspace
        report.robloxValidation = null;
        if (contextBus.projectType === 'roblox' && fs.existsSync(path.join(workspaceRoot, 'default.project.json'))) {
          try {
            report.robloxValidation = await validateProject({ root: workspaceRoot });
            eventBus.emitEvent('roblox:project_validated', {
              taskId,
              ok: report.robloxValidation.ok,
              errors: report.robloxValidation.summary?.errors || 0,
              warnings: report.robloxValidation.summary?.warnings || 0
            });
          } catch (rvErr) {
            report.robloxValidation = { ok: false, error: rvErr.message };
          }
        }

        // CI/CD step
        await resilienceManager.checkpointGuard(taskId, 'ci_github');
        recordStep('Configuração de Integração Contínua (CI)', 'DEPLOY_AGENT', 'Verificando CI existente (não sobrescreve workflow já presente)');
        await this.agents.deploy.setupCIWorkflow(contextBus);

        // ── Verificação de integridade antes de qualquer envio ──────────────
        // Um push só pode ocorrer se a validação real (compilador oficial Luau)
        // aprovou. Evita enviar código que não compila ao repositório.
        const syntaxErrors = (report.testSummary?.results || [])
          .filter(r => !r.passed)
          .map(r => `${r.testName}: ${r.details}`);
        const unresolvedCritical = contextBus.findings
          .filter(f => !f.resolved && (f.severity === 'critical' || f.severity === 'error'));
        const validationOk = syntaxErrors.length === 0 && unresolvedCritical.length === 0;
        report.validation = {
          ok: validationOk,
          syntaxErrors,
          unresolvedCritical: unresolvedCritical.map(f => `${f.file}:${f.line} ${f.message}`),
          tool: report.testSummary?.results?.[0]?.source || 'n/a'
        };

        // ── Autorização do Auto GitHub Sync (Fase 4.3) ──────────────────────
        // O projectId é canônico (owner/repo), estável entre UI, API e
        // pipeline — antes dependia de contextBus.projectName, que mudava
        // ("Untitled Project" -> nome do repo) e fazia o gate nunca achar as
        // permissões concedidas. O push automático exige preferência
        // persistida + autonomia + as 5 permissões; o push manual continua
        // sendo uma autorização explícita do usuário.
        const pushOwner = options.owner || process.env.GITHUB_OWNER || 'walker-ferreira';
        const pushRepo = options.repo || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
        const projectId = resolveProjectId({ owner: pushOwner, repo: pushRepo });
        const gate = evaluateAutoSyncGate({
          autoSyncPref: sharedMemory.getPref('autoGithubSync') === true,
          autonomyLevel: autonomyManager.level,
          projectId,
          manualPush: options.pushToGithub === true,
          githubConfigured: this.agents.github.isConfigured(),
          check: (pid, perm) => authorizationManager.check(pid, perm)
        });
        const { autoPush, manualPush, pushRequested, permsOk, missing: missingPermissions } = gate;
        report.projectId = projectId;
        report.autoSyncGate = gate;

        if (pushRequested && !validationOk) {
          // Bloqueio por validação: NÃO envia código com erro de sintaxe.
          eventBus.emitEvent('github:push_blocked', {
            taskId,
            reason: 'Validação Luau falhou; envio bloqueado para não introduzir código quebrado.',
            syntaxErrors: syntaxErrors.slice(0, 10)
          });
          report.githubSummary = {
            blocked: true,
            reason: 'Envio bloqueado: validação oficial de Luau falhou.',
            details: report.validation
          };
        } else if (manualPush || autoPush) {
          recordStep('Versionamento e Envio ao GitHub', 'GITHUB_AGENT', autoPush ? 'Auto GitHub Sync autorizado' : 'Envio manual autorizado');
          const githubResult = await this.agents.github.syncAndPush({
            owner: pushOwner,
            repo: pushRepo,
            branch: options.branch || 'main',
            message: `chore(walker-ia): revisão e correção autônoma (${report.fixesSummary?.appliedFixesCount || 0} correções aplicadas)`,
            contextBus,
            taskId
          });
          report.githubSummary = githubResult;
          auditLogger.log('GITHUB_AGENT', 'push', githubResult?.changed ? 'success' : 'info', {
            branch: githubResult?.branch, commitSha: githubResult?.commitSha,
            filesPushed: githubResult?.filesPushed?.length || 0, autoPush
          });
          if (githubResult && githubResult.changed) {
            eventBus.emitEvent('github:auto_synced', { taskId, branch: githubResult.branch, commitSha: githubResult.commitSha, prUrl: githubResult.pullRequest?.url, filesChanged: githubResult.filesPushed?.length || 0 });
          }
        } else if (gate.autoSyncPref && !permsOk) {
          auditLogger.log('GITHUB_AGENT', 'push_blocked', 'blocked', { reason: 'Permissões insuficientes.', projectId, missing: missingPermissions });
          eventBus.emitEvent('github:auto_sync_blocked', { taskId, reason: 'Permissões insuficientes para Auto GitHub Sync.', projectId, missing: missingPermissions });
          report.githubSummary = { blocked: true, reason: 'Auto GitHub Sync bloqueado por autorização.', projectId, missing: missingPermissions };
        } else if (gate.autoSyncPref && !gate.githubConfigured) {
          eventBus.emitEvent('github:auto_sync_blocked', { taskId, reason: 'GitHub Token não configurado.', projectId });
          report.githubSummary = { blocked: true, reason: 'Auto GitHub Sync bloqueado: GitHub Token não configurado.', projectId };
        } else if (/\b(github|publique|commit|push)\b/.test(commandLower)) {
          eventBus.emitEvent('github:push_blocked', {
            taskId,
            reason: 'Comando menciona GitHub, mas o envio não foi autorizado explicitamente (pushToGithub=false).'
          });
        }

        const deployResult = (contextBus.projectType === 'roblox' && options.publishToRoblox === true)
          ? await this.agents.deploy.buildAndPublish(contextBus, workspaceRoot)
          : await this.agents.deploy.publishIfAuthorized(contextBus);
        report.deploySummary = deployResult;

        report.taskQueue = taskQueue.all();
        report.sharedMemory = sharedMemory.getSummary();

        // ── Status final honesto (Fase 4.3) ─────────────────────────────────
        // Antes: finalStatus era fixado como 'success' no início, mesmo com
        // testes falhando ou pendências não resolvidas — o pipeline "declarava
        // concluído" sem integração funcional. Agora deriva das evidências.
        const failedTests = report.testSummary?.failed || 0;
        const unresolvedBlocking = contextBus.findings.filter(
          f => !f.resolved && (f.severity === 'critical' || f.severity === 'error')
        );
        const unresolvedWarnings = contextBus.findings.filter(
          f => !f.resolved && f.severity !== 'critical' && f.severity !== 'error'
        ).length;
        const pushBlockedByValidation = Boolean(report.githubSummary?.blocked);

        const verdict = deriveFinalStatus({
          failedTests,
          unresolvedBlocking,
          codeGeneration: report.codeGeneration,
          pushBlocked: pushBlockedByValidation,
          pushBlockReason: report.githubSummary?.reason,
          unresolvedWarnings
        });

        report.pendingWarnings = unresolvedWarnings;
        report.finalStatus = verdict.finalStatus;
        report.failureReason = verdict.failureReason;
        report.note = verdict.note;

        // FASE 5.0: avaliação crítica dos resultados + replanejamento (limitado)
        // Não depende só de heurística: gera veredito crítico e, se falhou,
        // registra um plano de replanejamento na memória para a próxima tentativa.
        const critical = this.evaluateCritically(report, contextBus);
        report.criticalEvaluation = critical;
        if (report.finalStatus !== 'success' && critical.replanNeeded) {
          projectMemory.recordDecision(
            `Replanejamento ${taskId}`,
            critical.replanStrategy
          );
          auditLogger.log('MASTER_AGENT', 'replan_suggested', 'warning', { taskId, strategy: critical.replanStrategy });
        }

        const fixCount = report.fixesSummary?.appliedFixesCount || 0;
        const passTotal = `${report.testSummary?.passed || 0}/${report.testSummary?.total || 0}`;
        const summaryText = report.finalStatus === 'success'
          ? `${fixCount} correções, ${passTotal} testes`
          : `${report.finalStatus.toUpperCase()}: ${report.failureReason}`;

        if (report.finalStatus === 'success') {
          sharedMemory.completeTask(taskId, summaryText);
        } else {
          sharedMemory.addPendingTask(taskId, summaryText);
          sharedMemory.addBug(`Pipeline ${taskId}: ${report.failureReason}`);
        }
        sharedMemory.addChange(`Pipeline concluído [${report.finalStatus}]: ${fixCount} correções, ${contextBus.getAllFiles().length} arquivos`);

        const durationMs = Date.now() - startTime;
        report.durationMs = durationMs;
        report.completedAt = new Date().toISOString();

        resilienceManager.saveDiskCheckpoint(`post_${Date.now()}`, contextBus, { taskId, durationMs });
        resilienceManager.finishTask(taskId, report.finalStatus === 'success' ? 'completed' : 'failed', summaryText);

        memoryManager.upsertProject({
          name: contextBus.projectName,
          repo: process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS',
          type: contextBus.projectType,
          progress: `Última execução em ${durationMs}ms (${contextBus.getAllFiles().length} arquivos)`
        });
        memoryManager.recordCommand({
          command: shortTitle,
          mode: resolvedMode,
          status: report.finalStatus === 'success' ? 'success' : report.finalStatus,
          durationMs,
          projectName: contextBus.projectName
        });

        auditLogger.log('MASTER_AGENT', 'pipeline_complete', report.finalStatus === 'success' ? 'success' : 'failure', {
          finalStatus: report.finalStatus, durationMs, fixCount, filesChanged: contextBus.getAllFiles().length,
          githubPushed: Boolean(report.githubSummary?.commitSha)
        });

        // FASE 4.5: Métricas para dashboard
        report.decomposition = { subtasks: subtasks.map(s => ({ id: s.id, title: s.title, agent: s.agent })) };
        report.modelSelection = { provider: modelSelection.provider, model: modelSelection.model, reason: modelSelection.reason };
        // FASE 5.0: transparência de seleção de agentes, orçamento e memória
        report.agentSelection = { agents: agentSelection.agents, primary: agentSelection.primary };
        report.budget = { allowed: budgetCheck.allowed, reason: budgetCheck.reason || null, freeModels };
        report.memoryUsed = { provenSolutions: provenSolutions.length };
        // FASE 6.1: capacidades do Studio (real/experimental/template/pending)
        report.capabilities = getCapabilitiesSummary();
        // FASE 8.0: hardware real + concorrência adaptativa
        try {
          const { detectHardware, vramBudget } = await import('../core/hardware.js');
          report.hardware = { ...detectHardware(), vram: vramBudget() };
        } catch { report.hardware = { error: 'indisponivel' }; }
        metricsCollector.recordExecution(report);
        failureRecovery.recordSuccess({ agent: 'MASTER_AGENT', action: 'pipeline' });

        // FASE 5.0: limpeza de memória após conclusão da tarefa
        resilienceManager.requestMemoryCleanup();

        eventBus.emitEvent('pipeline:completed', report);
        this.running = false; // FASE 8.1
        return report;
      } catch (err) {
        this.running = false; // FASE 8.1
        const recovery = failureRecovery.recordFailure({ agent: 'MASTER_AGENT', action: 'pipeline', error: err.message, taskId });
        auditLogger.log('MASTER_AGENT', 'pipeline_error', 'failure', { error: err.message, durationMs: Date.now() - startTime, recoveryAction: recovery.action });
        metricsCollector._addAlert('error', `Pipeline ${taskId}: ${err.message} (${recovery.action})`);
        resilienceManager.finishTask(taskId, 'failed', err.message);
        memoryManager.recordCommand({
          command: shortTitle,
          mode: resolvedMode,
          status: 'failed',
          durationMs: Date.now() - startTime,
          projectName: contextBus.projectName
        });
        throw err;
      }
    }, contextBus);
  }
}

export const masterAgent = new MasterAgent();
