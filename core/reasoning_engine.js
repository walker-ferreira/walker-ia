/**
 * Advanced Reasoning Engine (Phase 3)
 *
 * Implements:
 * - Hierarchical task decomposition with intent -> plan -> execution -> validation
 * - Dynamic planning with risk analysis
 * - Automatic replanning with strategy comparison
 * - Critical review of results
 * - Loop prevention with objective completion criteria
 */

import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';
import { aiConnector } from '../connectors/ai_connector.js';
import { modelRouter } from './model_router.js';

const REASONING_SCHEMA = `{
  "intentAnalysis": {
    "primaryIntent": "string",
    "confidence": 0.0,
    "complexity": "low|medium|high|critical",
    "requiresPipeline": true,
    "requiresCodeChanges": true,
    "riskLevel": "low|medium|high",
    "estimatedSteps": 0,
    "domain": "code|gamedev|web|api|data|general"
  },
  "hierarchicalPlan": {
    "phases": [
      {
        "id": "phase_1",
        "name": "string",
        "objective": "string",
        "tasks": [
          {
            "id": "t1",
            "title": "string",
            "description": "string",
            "agent": "string",
            "dependencies": [],
            "files": [],
            "tools": [],
            "acceptanceCriteria": [],
            "risk": "low|medium|high",
            "estimatedDurationMs": 0,
            "fallbackStrategy": "string"
          }
        ],
        "dependencies": [],
        "parallelizable": false,
        "successCriteria": []
      }
    ],
    "overallObjective": "string",
    "totalEstimatedDurationMs": 0
  },
  "riskAnalysis": {
    "identifiedRisks": [
      { "id": "r1", "description": "string", "probability": "low|medium|high", "impact": "low|medium|high", "mitigation": "string" }
    ],
    "criticalPath": ["t1", "t2"],
    "rollbackPoints": ["phase_1", "phase_2"]
  },
  "resourceRequirements": {
    "models": ["model_id"],
    "tools": ["tool_name"],
    "estimatedTokens": 0,
    "estimatedCostUsd": 0
  }
}`;

const REPLAN_SCHEMA = `{
  "replanNeeded": true,
  "reason": "string",
  "strategy": "reduce_scope|alternative_approach|retry_with_fix|fallback_model|manual_intervention",
  "modifiedPlan": { "phases": [] },
  "confidence": 0.0
}`;

const REVIEW_SCHEMA = `{
  "approved": true,
  "score": 0.0,
  "strengths": ["string"],
  "weaknesses": ["string"],
  "criticalIssues": [
    { "id": "i1", "description": "string", "severity": "critical|major|minor", "file": "string", "line": 0 }
  ],
  "suggestions": ["string"],
  "meetsCriteria": true,
  "revisionRequired": false
}`;

export class AdvancedReasoningEngine {
  constructor() {
    this.activeReasoning = new Map();
    this.reasoningHistory = [];
    this.maxHistorySize = 50;
  }

  async analyzeIntent(command, context = {}) {
    const startTime = Date.now();
    const cacheKey = `intent:${command.slice(0, 200)}:${JSON.stringify(context)}`;

    try {
      const prompt = [
        `Analise o comando do usuário e determine a intenção, complexidade, riscos e requisitos.`,
        `Comando: ${String(command).slice(0, 8000)}`,
        `Contexto do projeto: ${context.projectType || 'desconhecido'}`,
        `Arquivos existentes: ${(context.existingFiles || []).slice(0, 20).join(', ') || 'nenhum'}`,
        `Modo preferido: ${context.mode || 'AUTO'}`,
        ``,
        `Produza JSON estruturado. Não inclua texto fora do JSON.`
      ].join('\n');

      const systemPrompt = `Você é um analista de intenções avançado para o WALKER IA V10.2. Classifique com precisão a intenção, complexidade, riscos e requisitos do comando. Responda APENAS JSON válido.`;

      const mode = context.mode || 'PRO';
      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt,
        temperature: 0.1,
        mode,
        taskHint: 'análise de intenção avançada',
        schemaHint: REASONING_SCHEMA,
        maxTokens: 4096
      });

      if (!res.ok) {
        throw new Error(`Falha na análise de intenção: ${res.error}`);
      }

      const analysis = res.data;
      const durationMs = Date.now() - startTime;

      auditLogger.log('REASONING_ENGINE', 'intent_analysis', 'info', {
        command: command.slice(0, 100),
        primaryIntent: analysis.intentAnalysis?.primaryIntent,
        complexity: analysis.intentAnalysis?.complexity,
        riskLevel: analysis.intentAnalysis?.riskLevel,
        durationMs
      });

      return {
        ...analysis,
        metadata: {
          analyzedAt: new Date().toISOString(),
          durationMs,
          tokensUsed: res.usage?.totalTokens || 0
        }
      };
    } catch (err) {
      auditLogger.log('REASONING_ENGINE', 'intent_analysis_failed', 'failure', {
        command: command.slice(0, 100),
        error: err.message
      });
      throw err;
    }
  }

  async createHierarchicalPlan(intentAnalysis, context = {}) {
    const startTime = Date.now();

    try {
      const prompt = [
        `Crie um plano hierárquico detalhado baseado na análise de intenção.`,
        `Análise de Intenção: ${JSON.stringify(intentAnalysis.intentAnalysis || intentAnalysis, null, 2)}`,
        `Contexto: ${JSON.stringify(context, null, 2).slice(0, 4000)}`,
        ``,
        `O plano deve ter fases com tarefas atômicas, dependências claras, critérios de aceitação,`,
        `riscos por tarefa, estratégias de fallback e pontos de rollback.`,
        `Produza JSON estruturado conforme o esquema. Não inclua texto fora do JSON.`
      ].join('\n');

      const systemPrompt = `Você é um planejador arquitetural avançado. Crie planos executáveis, rastreáveis e com gestão de riscos integrada. Responda APENAS JSON válido.`;

      const mode = context.mode || 'PRO';
      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt,
        temperature: 0.15,
        mode,
        taskHint: 'planejamento hierárquico',
        schemaHint: REASONING_SCHEMA,
        maxTokens: 8192
      });

      if (!res.ok) {
        throw new Error(`Falha no planejamento hierárquico: ${res.error}`);
      }

      const plan = res.data;
      const durationMs = Date.now() - startTime;

      const validatedPlan = this.validateAndEnrichPlan(plan, context);

      auditLogger.log('REASONING_ENGINE', 'hierarchical_plan_created', 'info', {
        phases: validatedPlan.hierarchicalPlan?.phases?.length || 0,
        totalTasks: validatedPlan.hierarchicalPlan?.phases?.reduce((sum, p) => sum + (p.tasks?.length || 0), 0) || 0,
        estimatedDurationMs: validatedPlan.hierarchicalPlan?.totalEstimatedDurationMs || 0,
        durationMs
      });

      return {
        ...validatedPlan,
        metadata: {
          createdAt: new Date().toISOString(),
          durationMs,
          tokensUsed: res.usage?.totalTokens || 0
        }
      };
    } catch (err) {
      auditLogger.log('REASONING_ENGINE', 'hierarchical_plan_failed', 'failure', {
        error: err.message
      });
      throw err;
    }
  }

  validateAndEnrichPlan(plan, context) {
    if (!plan.hierarchicalPlan || !Array.isArray(plan.hierarchicalPlan.phases)) {
      throw new Error('Plano inválido: phases ausente ou não é array');
    }

    let totalDuration = 0;
    let totalTasks = 0;

    for (const phase of plan.hierarchicalPlan.phases) {
      if (!Array.isArray(phase.tasks)) phase.tasks = [];
      for (const task of phase.tasks) {
        totalTasks++;
        task.estimatedDurationMs = task.estimatedDurationMs || this.estimateTaskDuration(task, context);
        totalDuration += task.estimatedDurationMs;
        if (!task.fallbackStrategy) task.fallbackStrategy = 'retry_with_fix';
        if (!task.risk) task.risk = 'medium';
        if (!Array.isArray(task.acceptanceCriteria)) task.acceptanceCriteria = [];
        if (!Array.isArray(task.dependencies)) task.dependencies = [];
        if (!Array.isArray(task.files)) task.files = [];
        if (!Array.isArray(task.tools)) task.tools = [];
      }
      if (!Array.isArray(phase.dependencies)) phase.dependencies = [];
      if (!Array.isArray(phase.successCriteria)) phase.successCriteria = [];
    }

    plan.hierarchicalPlan.totalEstimatedDurationMs = totalDuration;

    if (!plan.riskAnalysis) plan.riskAnalysis = { identifiedRisks: [], criticalPath: [], rollbackPoints: [] };
    if (!Array.isArray(plan.riskAnalysis.identifiedRisks)) plan.riskAnalysis.identifiedRisks = [];
    if (!Array.isArray(plan.riskAnalysis.criticalPath)) plan.riskAnalysis.criticalPath = [];
    if (!Array.isArray(plan.riskAnalysis.rollbackPoints)) plan.riskAnalysis.rollbackPoints = [];

    if (!plan.resourceRequirements) plan.resourceRequirements = { models: [], tools: [], estimatedTokens: 0, estimatedCostUsd: 0 };

    return plan;
  }

  estimateTaskDuration(task, context) {
    const baseMs = 5000;
    const complexityMultiplier = {
      low: 1,
      medium: 2,
      high: 4,
      critical: 8
    };
    const taskComplexity = task.risk === 'high' ? 'high' : task.risk === 'low' ? 'low' : 'medium';
    return baseMs * (complexityMultiplier[taskComplexity] || 2);
  }

  async executeWithReasoning(plan, context = {}) {
    const reasoningId = `reasoning_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const startTime = Date.now();

    const executionState = {
      reasoningId,
      plan,
      context,
      phaseResults: [],
      completedTasks: new Set(),
      failedTasks: new Map(),
      currentPhase: 0,
      status: 'running',
      startedAt: new Date().toISOString()
    };

    this.activeReasoning.set(reasoningId, executionState);

    try {
      const phases = plan.hierarchicalPlan?.phases || [];

      for (let phaseIndex = 0; phaseIndex < phases.length; phaseIndex++) {
        const phase = phases[phaseIndex];
        executionState.currentPhase = phaseIndex;

        if (executionState.context.signal?.aborted) {
          throw new Error('Execução cancelada pelo operador.');
        }

        const phaseResult = await this.executePhase(phase, executionState, context);
        executionState.phaseResults.push(phaseResult);

        if (phaseResult.status === 'failed') {
          const replanResult = await this.attemptReplan(executionState, phaseResult, context);
          if (replanResult.replanNeeded) {
            plan = replanResult.modifiedPlan;
            phases = plan.hierarchicalPlan?.phases || [];
            phaseIndex = -1; // Restart from first phase with new plan
            continue;
          } else {
            executionState.status = 'failed';
            executionState.failedAt = new Date().toISOString();
            throw new Error(`Falha na fase ${phase.name}: ${phaseResult.error}`);
          }
        }
      }

      executionState.status = 'completed';
      executionState.completedAt = new Date().toISOString();
      executionState.totalDurationMs = Date.now() - startTime;

      await this.recordReasoningHistory(executionState);

      return {
        ok: true,
        reasoningId,
        plan,
        phaseResults: executionState.phaseResults,
        totalDurationMs: executionState.totalDurationMs,
        completedTasks: Array.from(executionState.completedTasks),
        failedTasks: Array.from(executionState.failedTasks.entries())
      };
    } catch (err) {
      executionState.status = 'error';
      executionState.error = err.message;
      executionState.failedAt = new Date().toISOString();
      await this.recordReasoningHistory(executionState);
      throw err;
    } finally {
      this.activeReasoning.delete(reasoningId);
    }
  }

  async executePhase(phase, executionState, context) {
    const phaseStart = Date.now();
    const results = [];

    const canParallelize = phase.parallelizable && phase.tasks.length > 1;

    if (canParallelize) {
      const parallelGroups = this.groupParallelTasks(phase.tasks, executionState.completedTasks);
      for (const group of parallelGroups) {
        const groupResults = await Promise.all(
          group.map(task => this.executeTask(task, executionState, context))
        );
        results.push(...groupResults);
      }
    } else {
      for (const task of phase.tasks) {
        if (!this.dependenciesMet(task, executionState.completedTasks)) {
          results.push({
            taskId: task.id,
            status: 'skipped',
            reason: 'Dependências não atendidas'
          });
          continue;
        }

        const result = await this.executeTask(task, executionState, context);
        results.push(result);

        if (result.status === 'completed') {
          executionState.completedTasks.add(task.id);
        } else {
          executionState.failedTasks.set(task.id, result);
        }
      }
    }

    const allCompleted = results.every(r => r.status === 'completed');
    const anyFailed = results.some(r => r.status === 'failed');

    return {
      phaseId: phase.id,
      phaseName: phase.name,
      status: anyFailed ? 'failed' : allCompleted ? 'completed' : 'partial',
      tasks: results,
      durationMs: Date.now() - phaseStart,
      error: anyFailed ? results.find(r => r.status === 'failed')?.error : null
    };
  }

  groupParallelTasks(tasks, completedTasks) {
    const groups = [];
    const remaining = tasks.filter(t => this.dependenciesMet(t, completedTasks));

    let currentGroup = [];
    for (const task of remaining) {
      const depsMet = this.dependenciesMet(task, completedTasks);
      if (depsMet && currentGroup.length === 0) {
        currentGroup.push(task);
      } else if (depsMet) {
        currentGroup.push(task);
      } else {
        if (currentGroup.length > 0) {
          groups.push(currentGroup);
          currentGroup = [];
        }
      }
    }
    if (currentGroup.length > 0) groups.push(currentGroup);
    return groups.length > 0 ? groups : [remaining];
  }

  dependenciesMet(task, completedTasks) {
    if (!Array.isArray(task.dependencies) || task.dependencies.length === 0) return true;
    return task.dependencies.every(dep => completedTasks.has(dep));
  }

  async executeTask(task, executionState, context) {
    const taskStart = Date.now();

    try {
      const taskContext = {
        ...context,
        task,
        executionState,
        availableTools: context.availableTools || [],
        workspaceRoot: context.workspaceRoot || process.cwd()
      };

      const agent = this.selectAgentForTask(task, context);
      const result = await this.runAgentTask(agent, task, taskContext);

      if (result.ok) {
        return {
          taskId: task.id,
          status: 'completed',
          result: result.value,
          evidence: result.evidence,
          durationMs: Date.now() - taskStart,
          agent
        };
      } else {
        const retryResult = await this.attemptTaskRecovery(task, result, taskContext);
        if (retryResult.ok) {
          return {
            taskId: task.id,
            status: 'completed',
            result: retryResult.value,
            evidence: retryResult.evidence,
            durationMs: Date.now() - taskStart,
            agent,
            recovered: true
          };
        }
        return {
          taskId: task.id,
          status: 'failed',
          error: retryResult.error || result.error,
          durationMs: Date.now() - taskStart,
          agent,
          attempts: retryResult.attempts
        };
      }
    } catch (err) {
      return {
        taskId: task.id,
        status: 'failed',
        error: err.message,
        durationMs: Date.now() - taskStart,
        agent: task.agent
      };
    }
  }

  selectAgentForTask(task, context) {
    const agentMap = {
      'code': 'CODE_AGENT',
      'gamedev': 'GAMEDEV_AGENT',
      'roblox': 'ROBLOX_AGENT',
      'review': 'REVIEW_AGENT',
      'test': 'TEST_AGENT',
      'fix': 'FIX_AGENT',
      'security': 'REVIEW_AGENT',
      'architect': 'ARCHITECT_AGENT',
      'api': 'API_AGENT',
      'github': 'GITHUB_AGENT',
      'deploy': 'DEPLOY_AGENT'
    };
    return agentMap[task.agent] || 'CODE_AGENT';
  }

  async runAgentTask(agentName, task, context) {
    const { masterAgent } = await import('../agents/master_agent.js');
    return await masterAgent.executeAgentTask(agentName, task, context);
  }

  async attemptTaskRecovery(task, failedResult, context) {
    const maxAttempts = 2;
    let lastResult = failedResult;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const fallbackStrategy = task.fallbackStrategy || 'retry_with_fix';

      if (fallbackStrategy === 'retry_with_fix' && context.fixAgent) {
        const fixResult = await this.runAgentTask('FIX_AGENT', {
          ...task,
          description: `Corrigir falha: ${failedResult.error}`,
          fixContext: { originalError: failedResult.error, originalTask: task }
        }, context);

        if (fixResult.ok) {
          return { ok: true, value: fixResult.value, evidence: fixResult.evidence, attempts: attempt };
        }
        lastResult = fixResult;
      } else if (fallbackStrategy === 'reduce_scope') {
        const reducedTask = {
          ...task,
          title: `${task.title} (escopo reduzido)`,
          acceptanceCriteria: task.acceptanceCriteria.slice(0, Math.max(1, Math.floor(task.acceptanceCriteria.length / 2)))
        };
        const retryResult = await this.runAgentTask(this.selectAgentForTask(task, context), reducedTask, context);
        if (retryResult.ok) {
          return { ok: true, value: retryResult.value, evidence: retryResult.evidence, attempts: attempt };
        }
        lastResult = retryResult;
      } else {
        const retryResult = await this.runAgentTask(this.selectAgentForTask(task, context), task, context);
        if (retryResult.ok) {
          return { ok: true, value: retryResult.value, evidence: retryResult.evidence, attempts: attempt };
        }
        lastResult = retryResult;
      }
    }

    return { ok: false, error: lastResult.error, attempts: maxAttempts };
  }

  async attemptReplan(executionState, failedPhaseResult, context) {
    const startTime = Date.now();

    try {
      const prompt = [
        `Uma fase falhou durante a execução. Analise e proponha replanejamento.`,
        `Plano original: ${JSON.stringify(executionState.plan.hierarchicalPlan, null, 2).slice(0, 6000)}`,
        `Fase falhou: ${failedPhaseResult.phaseName}`,
        `Erro: ${failedPhaseResult.error}`,
        `Tarefas concluídas: ${Array.from(executionState.completedTasks).join(', ')}`,
        `Tarefas falhadas: ${Array.from(executionState.failedTasks.keys()).join(', ')}`,
        `Contexto: ${JSON.stringify(context, null, 2).slice(0, 2000)}`,
        ``,
        `Produza JSON com replanNeeded, reason, strategy, modifiedPlan e confidence.`,
        `Não inclua texto fora do JSON.`
      ].join('\n');

      const systemPrompt = `Você é um replanejador estratégico. Avalie falhas e proponha planos alternativos viáveis. Responda APENAS JSON válido.`;

      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt,
        temperature: 0.2,
        mode: context.mode || 'PRO',
        taskHint: 'replanejamento estratégico',
        schemaHint: REPLAN_SCHEMA,
        maxTokens: 6144
      });

      if (!res.ok) {
        return { replanNeeded: false, reason: `Falha no replanejamento: ${res.error}` };
      }

      const replan = res.data;
      const durationMs = Date.now() - startTime;

      auditLogger.log('REASONING_ENGINE', 'replan_attempted', replan.replanNeeded ? 'info' : 'warning', {
        reason: replan.reason,
        strategy: replan.strategy,
        confidence: replan.confidence,
        durationMs
      });

      if (replan.replanNeeded && replan.modifiedPlan && replan.confidence > 0.5) {
        return { replanNeeded: true, ...replan };
      }

      return { replanNeeded: false, reason: replan.reason || 'Confiança insuficiente para replanear' };
    } catch (err) {
      return { replanNeeded: false, reason: `Erro no replanejamento: ${err.message}` };
    }
  }

  async criticalReview(results, criteria, context = {}) {
    const startTime = Date.now();

    try {
      const prompt = [
        `Realize uma revisão crítica independente dos resultados.`,
        `Critérios de aceitação: ${JSON.stringify(criteria, null, 2)}`,
        `Resultados: ${JSON.stringify(results, null, 2).slice(0, 8000)}`,
        `Contexto: ${JSON.stringify(context, null, 2).slice(0, 2000)}`,
        ``,
        `Avalie: aprovação, pontuação, pontos fortes, fraquezas, questões críticas, sugestões.`,
        `Produza JSON estruturado. Não inclua texto fora do JSON.`
      ].join('\n');

      const systemPrompt = `Você é um revisor crítico independente (ULTRA mode). Seja rigoroso, identifique problemas reais, não aprove trabalho incompleto ou com falhas. Responda APENAS JSON válido.`;

      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt,
        temperature: 0.1,
        mode: 'ULTRA',
        taskHint: 'revisão crítica independente',
        schemaHint: REVIEW_SCHEMA,
        maxTokens: 4096
      });

      if (!res.ok) {
        throw new Error(`Falha na revisão crítica: ${res.error}`);
      }

      const review = res.data;
      const durationMs = Date.now() - startTime;

      auditLogger.log('REASONING_ENGINE', 'critical_review', review.approved ? 'info' : 'warning', {
        approved: review.approved,
        score: review.score,
        criticalIssues: review.criticalIssues?.length || 0,
        durationMs
      });

      return {
        ...review,
        metadata: {
          reviewedAt: new Date().toISOString(),
          durationMs,
          tokensUsed: res.usage?.totalTokens || 0
        }
      };
    } catch (err) {
      auditLogger.log('REASONING_ENGINE', 'critical_review_failed', 'failure', {
        error: err.message
      });
      return {
        approved: false,
        score: 0,
        strengths: [],
        weaknesses: [`Erro na revisão: ${err.message}`],
        criticalIssues: [{ id: 'review_error', description: err.message, severity: 'critical', file: '', line: 0 }],
        suggestions: ['Revisão manual necessária'],
        meetsCriteria: false,
        revisionRequired: true
      };
    }
  }

  async compareStrategies(strategies, context = {}) {
    const startTime = Date.now();

    try {
      const prompt = [
        `Compare as estratégias propostas e selecione a melhor.`,
        `Estratégias: ${JSON.stringify(strategies, null, 2)}`,
        `Contexto: ${JSON.stringify(context, null, 2).slice(0, 3000)}`,
        ``,
        `Avalie: viabilidade, risco, custo, tempo, qualidade, alinhamento com objetivo.`,
        `Retorne a estratégia recomendada com justificativa.`
      ].join('\n');

      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt: 'Você é um analista de estratégias. Compare objetivamente e recomende a melhor opção.',
        temperature: 0.15,
        mode: 'PRO',
        taskHint: 'comparação de estratégias',
        maxTokens: 2048
      });

      return {
        recommended: res.data,
        metadata: { comparedAt: new Date().toISOString(), durationMs: Date.now() - startTime }
      };
    } catch (err) {
      return {
        recommended: strategies[0],
        metadata: { error: err.message }
      };
    }
  }

  async recordReasoningHistory(state) {
    this.reasoningHistory.push({
      reasoningId: state.reasoningId,
      status: state.status,
      startedAt: state.startedAt,
      completedAt: state.completedAt,
      totalDurationMs: state.totalDurationMs,
      phasesCompleted: state.phaseResults.filter(r => r.status === 'completed').length,
      phasesTotal: state.plan.hierarchicalPlan?.phases?.length || 0,
      tasksCompleted: state.completedTasks.size,
      tasksFailed: state.failedTasks.size
    });

    if (this.reasoningHistory.length > this.maxHistorySize) {
      this.reasoningHistory.shift();
    }
  }

  getReasoningHistory() {
    return [...this.reasoningHistory];
  }

  getActiveReasoning() {
    return Array.from(this.activeReasoning.values());
  }
}

export const reasoningEngine = new AdvancedReasoningEngine();
export default AdvancedReasoningEngine;