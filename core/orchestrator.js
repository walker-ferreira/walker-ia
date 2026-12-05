import { masterAgent } from '../agents/master_agent.js';
import { contextBus } from './context_bus.js';
import { autonomyManager } from './autonomy_manager.js';
import { eventBus } from './events.js';
import { githubConnector } from '../connectors/github_connector.js';
import { robloxCloud } from '../connectors/roblox_open_cloud.js';
import { aiConnector } from '../connectors/ai_connector.js';
import { modelRouter } from './model_router.js';
import { resilienceManager } from './resilience.js';
import { memoryManager } from './memory_manager.js';
import { securityGuard } from './security_guard.js';
import { toolsManager } from './tools_manager.js';
import { authorizationManager } from './authorization.js';
import { PullRequestReviewer } from './pr_reviewer.js';
import { classifyCommand, interpretCommand } from './command_interpreter.js';
import { buildPlan } from './planner.js';
import { resolveWorkspaceRoot } from './workspace.js';

export class NexusOrchestrator {
  constructor() {
    this.masterAgent = masterAgent;
    this.contextBus = contextBus;
    this.autonomyManager = autonomyManager;
    this.eventBus = eventBus;
    this.github = githubConnector;
    this.roblox = robloxCloud;
    this.ai = aiConnector;
    this.router = modelRouter;
    this.resilience = resilienceManager;
    this.memory = memoryManager;
    this.security = securityGuard;
    this.tools = toolsManager;
    this.authorization = authorizationManager;
    this.prReviewer = new PullRequestReviewer({
      connector: githubConnector,
      authorization: authorizationManager,
      autonomy: autonomyManager
    });
    this.taskQueue = null;
    this.sharedMemory = null;
    this.isRunning = false;
    this.activeMode = 'AUTOFREE'; // FASE 8.1: padrao gratuito (sem cobrancas nao autorizadas)
    this.activeModel = 'auto';
  }

  setModeAndModel({ mode, model }) {
    if (mode) this.activeMode = String(mode).toUpperCase();
    if (model) this.activeModel = model;
    this.ai.activeModel = this.activeModel;
    this.eventBus.emitEvent('system:mode_changed', { mode: this.activeMode, model: this.activeModel });
    return { mode: this.activeMode, model: this.activeModel };
  }

  /**
   * Fase 4.4 — recuperação de tarefas após reinício.
   * Marca como `interrupted` o que ficou "running" no snapshot e recoloca na
   * fila as tarefas retomáveis. Retorna apenas o que realmente aconteceu.
   */
  async recoverTasks() {
    const { TaskQueue } = await import('./task_queue.js');
    const { resolveWorkspaceRoot } = await import('./workspace.js');
    if (!this.taskQueue) {
      this.taskQueue = new TaskQueue(resolveWorkspaceRoot());
    }
    const marked = this.resilience.recoverInterruptedTasks();
    const resumed = this.taskQueue.resumeInterrupted();
    return {
      success: true,
      markedInterrupted: marked.map(t => ({ id: t.id, label: t.label })),
      resumedTaskIds: resumed,
      report: this.resilience.getRecoveryReport(),
      queue: this.taskQueue.all().map(t => ({ id: t.id, title: t.title, status: t.status }))
    };
  }

  /** Revisão somente leitura de PR (sem merge). */
  async reviewPullRequest({ owner, repo, number, requiredApprovals = 1 }) {
    return this.prReviewer.review({ owner, repo, number, requiredApprovals });
  }

  /**
   * Revisão + merge automático condicionado a permissões persistentes
   * (git:pr + git:merge), checks verdes, sem conflitos e aprovações.
   */
  async autoMergePullRequest({ owner, repo, number, method = 'squash', requiredApprovals = 1, resolveConflicts = false, dryRun = false }) {
    return this.prReviewer.reviewAndMerge({
      owner, repo, number, method, requiredApprovals, resolveConflicts, dryRun
    });
  }

  async runCommand(commandText, options = {}) {
    const intent = await interpretCommand(commandText, this.ai);
    const mergedOptions = {
      mode: options.mode || intent.mode || this.activeMode,
      model: options.model || this.activeModel,
      intent,
      ...options
    };

    // Perguntas/conversa não entram no pipeline de desenvolvimento
    if (intent.intent === 'question' || intent.intent === 'chat') {
      const chatResult = await this.chat({ message: commandText, mode: mergedOptions.mode, model: mergedOptions.model });
      return {
        command: commandText,
        intent,
        chat: chatResult,
        steps: [],
        durationMs: 0
      };
    }

    this.isRunning = true;
    try {
      const result = await this.masterAgent.executeCommand(commandText, this.contextBus, mergedOptions);
      this.taskQueue = this.masterAgent.taskQueue;
      this.sharedMemory = this.masterAgent.sharedMemory;
      if (!result.intent) result.intent = intent;

      // FASE 5.5: replanejamento REAL (limitado por tentativas e orçamento).
      // Transforma a sugestão crítica em uma nova execução controlada.
      result.replans = [];
      let attempts = 0;
      const maxReplans = Number(options.maxReplans ?? 1);
      while (
        result.criticalEvaluation?.replanNeeded &&
        attempts < maxReplans &&
        this.ai.usage.totalTokens < (this.ai.budget?.maxTokensPerSession ?? Infinity)
      ) {
        attempts += 1;
        const strategy = result.criticalEvaluation.replanStrategy || 'Replanejar com escopo reduzido.';
        this.eventBus.emitEvent('orchestrator:replan', { attempt: attempts, strategy });
        const replanOptions = {
          ...mergedOptions,
          mode: mergedOptions.mode === 'ULTRA' ? 'PRO' : 'SMART',
          enableAiAnalysis: mergedOptions.enableAiAnalysis !== false,
          maxReplans: 0, // não recursiona
          intent: { ...(mergedOptions.intent || {}), rationale: `Replano ${attempts}: ${strategy}` }
        };
        const retry = await this.masterAgent.executeCommand(commandText, this.contextBus, replanOptions);
        result.replans.push({ attempt: attempts, strategy, finalStatus: retry.finalStatus });
        const accumulated = result.replans;
        // Se melhorou (success), substitui o resultado e encerra.
        if (retry.finalStatus === 'success') { Object.assign(result, retry); result.replans = accumulated; break; }
        if (attempts >= maxReplans) { Object.assign(result, retry); result.replans = accumulated; }
      }

      // FASE 6.6: revisão INDEPENDENTE (segunda opinião) opcional.
      if (options.independentReview) {
        try {
          const { independentReview } = await import('./independent_review.js');
          result.independentReview = await independentReview(result, { excludeModel: mergedOptions.model });
        } catch (e) {
          result.independentReview = { ok: false, reason: String(e.message || e).slice(0, 150) };
        }
      }
      return result;
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Chat inteligente com memória de curto/longo prazo e roteamento multimodelos.
   * Suporte a planejamento iterativo com análise de resultados.
   */
  async chat({ message, mode = this.activeMode, model = this.activeModel }) {
    const sec = this.security.inspectPrompt(message);
    if (!sec.safe) {
      throw new Error(sec.reason);
    }

    const resolvedMode = this.router.resolveMode(mode, message);
    const workspaceRoot = resolveWorkspaceRoot();

    // FASE 8.1: Walker Intelligence Core — IA planeja ferramentas e encadeia tarefas
    // Com análise iterativa de resultados
    let toolResult = null;
    try {
      const { planTools, analyzeToolResults } = await import('./ai_tool_planner.js');
      const { executeTool } = await import('./tool_executor.js');
      
      const context = this.memory.retrieveRelevantContext(message);
      const contextSummary = context.recentMessages.slice(-5).map(m => 
        `${m.role === 'user' ? 'Usuário' : 'Walker'}: ${m.text.slice(0, 300)}`
      ).join('\n');

      // Planejamento inicial
      let plan = await planTools(this.ai, message, { mode: resolvedMode, context: contextSummary });
      
      let allResults = [];
      let finalAnswer = null;
      let maxIterations = 3; // Evita loops infinitos
      
      for (let iteration = 0; iteration < maxIterations && plan.needsTools && plan.steps.length > 0; iteration++) {
        const results = [];
        for (const step of plan.steps) {
          // Verifica dependências
          if (step.dependsOn && step.dependsOn.length > 0) {
            const depsOk = step.dependsOn.every(idx => 
              allResults[idx] && allResults[idx].ok === true
            );
            if (!depsOk) {
              results.push({ ok: false, tool: step.tool, error: 'Dependência falhou', skipped: true });
              continue;
            }
          }
          
          const result = await executeTool({ tool: step.tool, args: step.args || {} }, workspaceRoot);
          results.push(result);
          allResults.push(result);
        }

        // Análise dos resultados pelo modelo
        const analysis = await analyzeToolResults(this.ai, plan, results, message, { mode: resolvedMode });
        
        if (analysis.needsFix && analysis.fixAction) {
          // Auto-correção: executa action de correção
          const fixResult = await executeTool(analysis.fixAction, workspaceRoot);
          allResults.push({ ok: true, tool: 'auto_fix', result: fixResult });
        }

        finalAnswer = analysis.finalAnswer;
        
        if (analysis.needsMoreSteps && analysis.additionalSteps && analysis.additionalSteps.length > 0) {
          // Continua com steps adicionais
          plan = { 
            needsTools: true, 
            steps: analysis.additionalSteps, 
            source: 'ai_continuation',
            finalAnswer: analysis.finalAnswer
          };
        } else {
          // Plano completo
          plan = { needsTools: false, steps: [] };
        }
      }

      toolResult = { 
        source: 'ai_iterative', 
        steps: allResults, 
        finalAnswer: finalAnswer || plan.finalAnswer,
        iterations: maxIterations
      };
    } catch (e) { 
      console.error('[orchestrator] Tool planning error:', e.message);
      /* planejamento de ferramenta é best-effort */ 
    }

    const context = this.memory.retrieveRelevantContext(message);

    this.memory.recordConversation({ role: 'user', text: message, mode: resolvedMode, model });

    const historyLines = context.recentMessages
      .map(m => `${m.role === 'user' ? 'Usuário' : 'WALKER IA'}: ${m.text.slice(0, 500)}`)
      .join('\n');

    const systemPrompt = [
      'Você é o WALKER IA 2.0, plataforma multiagente autônoma.',
      'Responda em Português (pt-BR) de forma precisa, técnica e direta.',
      'REGRA ABSOLUTA: Nunca instrua ou tente abrir o Roblox Studio.',
      context.relevantProjects.length ? `Projetos conhecidos: ${context.relevantProjects.map(p => `${p.name} (${p.repo})`).join(', ')}` : ''
    ].filter(Boolean).join('\n');

    const prompt = historyLines ? `Histórico recente:\n${historyLines}\n\nMensagem atual:\n${message}` : message;

    const reply = await this.ai.generateText({
      prompt,
      systemPrompt,
      mode: resolvedMode,
      preferredModel: model,
      taskHint: message.slice(0, 300)
    });

    const usedModel = this.ai.usage.lastModelUsed;
    this.memory.recordConversation({ role: 'assistant', text: reply, mode: resolvedMode, model: usedModel });

    // FASE 8.1: persiste sessao para recuperacao apos fechar o Kilo
    try {
      const { saveSession } = await import('./session_recovery.js');
      saveSession({ mode: resolvedMode, model: usedModel, lastMessage: message.slice(0, 200), tool: toolResult?.tool || null });
    } catch { /* best-effort */ }

    return {
      reply,
      mode: resolvedMode,
      model: usedModel,
      usage: this.ai.getUsageStats(),
      ...(toolResult ? { tool: toolResult } : {})
    };
  }

  pauseExecution() {
    return this.resilience.pauseAll();
  }

  resumeExecution() {
    return this.resilience.resumeAll();
  }

  stopExecution() {
    this.isRunning = false;
    return this.resilience.cancelAll('Parada segura solicitada pelo operador.');
  }

  interpretCommand(text) {
    return classifyCommand(text);
  }

  async interpretCommandAsync(text) {
    return interpretCommand(text, this.ai);
  }

  async buildPlan({ command, contextFiles, availableTools }) {
    const intent = await interpretCommand(command, this.ai);
    const files = contextFiles || this.contextBus.getAllFiles().slice(0, 30);
    const tools = availableTools || await this.tools.detectAvailableTools();
    return buildPlan({ command, intent, contextFiles: files, availableTools: tools, ai: this.ai });
  }

  getProviderStatus() {
    return this.ai.getProviderStatus();
  }

  async testProviders(providerId = null) {
    if (providerId) return { [providerId]: await this.ai.testProvider(providerId) };
    return this.ai.testAllProviders();
  }

  getAvailableModels() {
    return modelRouter.getCatalog(this.ai.getProviderStatus());
  }

  getAiHistory(limit = 50) {
    return this.ai.getCallHistory(limit);
  }

  getSystemStatus() {
    const providerStatus = this.ai.getProviderStatus();
    return {
      running: this.isRunning,
      paused: this.resilience.paused,
      activeMode: this.activeMode,
      activeModel: this.activeModel,
      autonomyLevel: this.autonomyManager.level,
      agents: this.masterAgent.getAgentsStatus(),
      agentPool: this.masterAgent.agentPool ? this.masterAgent.agentPool.list() : [],
      integrations: {
        github: this.github.isConfigured(),
        robloxCloud: this.roblox.isConfigured(),
        aiProviders: providerStatus
      },
      aiUsage: this.ai.getUsageStats(),
      aiHealth: this.ai.health,
      aiLastCall: this.ai.lastCall,
      aiLastError: this.ai.lastError,
      resources: this.resilience.getResourceMetrics(),
      tasks: this.resilience.getActiveTasksSummary(),
      project: this.contextBus.getSummary(),
      memory: {
        projectsCount: this.memory.data.projects.length,
        commandsCount: this.memory.data.commands.length,
        conversationsCount: this.memory.data.conversations.length
      }
    };
  }
}

export const orchestrator = new NexusOrchestrator();
