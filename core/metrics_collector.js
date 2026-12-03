/**
 * Metrics Collector (Fase 4.5)
 *
 * Coleta e agrega métricas em tempo real para o dashboard profissional:
 * agentes ativos, tarefas, latência, taxa de sucesso, tokens, custos,
 * histórico de execuções, erros e status de APIs.
 */

import { aiConnector } from '../connectors/ai_connector.js';
import { githubConnector } from '../connectors/github_connector.js';
import { robloxCloud } from '../connectors/roblox_open_cloud.js';
import { auditLogger } from './audit_logger.js';
import { failureRecovery } from './failure_recovery.js';
import { estimateSessionCost } from './smart_model_selector.js';
import { resilienceManager } from './resilience.js';
import { providerManager } from './provider_manager.js';

const MAX_HISTORY = 50;
const MAX_ALERTS = 30;

export class MetricsCollector {
  constructor() {
    this.executionHistory = [];
    this.alerts = [];
    this.startTime = Date.now();
  }

  /** Registra uma execução completa. */
  recordExecution(report) {
    const entry = {
      taskId: report.taskId,
      command: report.commandPreview || report.command?.slice(0, 80),
      mode: report.mode,
      finalStatus: report.finalStatus,
      durationMs: report.durationMs,
      fixCount: report.fixesSummary?.appliedFixesCount || 0,
      testPassed: report.testSummary?.passed || 0,
      testTotal: report.testSummary?.total || 0,
      filesChanged: report.githubSummary?.filesPushed?.length || 0,
      githubPushed: Boolean(report.githubSummary?.commitSha),
      tokensUsed: aiConnector.usage.totalTokens,
      costUsd: aiConnector.usage.totalCostUsd,
      timestamp: new Date().toISOString()
    };
    this.executionHistory.push(entry);
    if (this.executionHistory.length > MAX_HISTORY) this.executionHistory.shift();

    // Gera alertas para falhas
    if (report.finalStatus === 'failed') {
      this._addAlert('error', `Pipeline ${entry.taskId} falhou: ${report.failureReason || 'erro desconhecido'}`);
    } else if (report.finalStatus === 'partial') {
      this._addAlert('warning', `Pipeline ${entry.taskId} parcial: ${report.failureReason || 'pendências'}`);
    }
  }

  _addAlert(level, message) {
    this.alerts.push({ level, message, timestamp: new Date().toISOString() });
    if (this.alerts.length > MAX_ALERTS) this.alerts.shift();
    auditLogger.log('METRICS', 'alert', level, { message });
  }

  /** Retorna o snapshot completo para o dashboard. */
  getDashboard() {
    const now = Date.now();
    const uptime = now - this.startTime;
    const totalExecutions = this.executionHistory.length;
    const successful = this.executionHistory.filter(e => e.finalStatus === 'success').length;
    const successRate = totalExecutions > 0 ? Math.round((successful / totalExecutions) * 100) : 0;
    const avgDuration = totalExecutions > 0
      ? Math.round(this.executionHistory.reduce((s, e) => s + (e.durationMs || 0), 0) / totalExecutions)
      : 0;

    const providerStatus = aiConnector.getProviderStatus();
    const apiStatus = {};
    for (const [id, p] of Object.entries(providerStatus)) {
      const h = aiConnector.health[id];
      apiStatus[id] = {
        configured: p.configured,
        ok: h?.ok || false,
        latencyMs: h?.latencyMs || null,
        error: h?.error || null,
        lastCheck: h?.checkedAt || null
      };
    }

    return {
      uptime,
      uptimeFormatted: this._formatUptime(uptime),
      system: {
        running: true,
        totalExecutions,
        successful,
        failed: totalExecutions - successful,
        successRate,
        avgDurationMs: avgDuration
      },
      agents: this._getAgentsStatus(),
      tasks: this._getTasksStatus(),
      apis: {
        github: {
          configured: githubConnector.isConfigured(),
          owner: githubConnector.owner || process.env.GITHUB_OWNER || 'walker-ferreira'
        },
        robloxCloud: {
          configured: robloxCloud.isConfigured(),
          universeId: robloxCloud.universeId || null,
          placeId: robloxCloud.placeId || null
        },
        aiProviders: apiStatus
      },
      tokens: {
        total: aiConnector.usage.totalTokens,
        prompt: aiConnector.usage.promptTokens,
        completion: aiConnector.usage.completionTokens,
        requests: aiConnector.usage.requestsCount,
        failures: aiConnector.usage.failuresCount
      },
      costs: estimateSessionCost(),
      history: this.executionHistory.slice(-15),
      alerts: this.alerts.slice(-15),
      recovery: failureRecovery.getStatus(),
      auditEntries: auditLogger.readRecent(10),
      resources: { ...resilienceManager.getResourceMetrics(), adaptiveConcurrency: resilienceManager.computeAdaptiveConcurrency(3) },
      providers: providerManager.detectProviders(),
      freeModels: providerManager.detectFreeModels(),
      budget: providerManager.budget,
      latencyHistory: this._getLatencyHistory(),
      taskFlow: this._getTaskFlow(),
      timestamp: new Date().toISOString()
    };
  }

  _getLatencyHistory() {
    // Histórico de latência dos provedores (últimas execuções)
    return this.executionHistory.slice(-15).map(e => ({
      taskId: e.taskId,
      durationMs: e.durationMs,
      timestamp: e.timestamp
    }));
  }

  _getTaskFlow() {
    // Fluxograma: converte histórico em nós/arestas
    const nodes = this.executionHistory.slice(-10).map(e => ({
      id: e.taskId,
      label: (e.command || '').slice(0, 30),
      status: e.finalStatus
    }));
    return { nodes, edges: nodes.slice(1).map((n, i) => ({ from: nodes[i].id, to: n.id })) };
  }

  _getAgentsStatus() {
    return [];
  }

  _getTasksStatus() {
    return [];
  }

  _formatUptime(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h}h ${m}m ${sec}s`;
  }
}

export const metricsCollector = new MetricsCollector();
export default metricsCollector;