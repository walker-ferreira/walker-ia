/**
 * Smart Model Selector (Fase 4.5)
 *
 * Seleciona automaticamente o melhor modelo disponível para cada tarefa
 * com base em: provedores configurados, saúde do provedor, custo,
 * latência histórica e especialidade da tarefa.
 */

import { modelRouter } from './model_router.js';
import { aiConnector } from '../connectors/ai_connector.js';
import { auditLogger } from './audit_logger.js';

const TASK_SPECIALTIES = {
  code: { models: ['gpt-4o', 'gpt-4o-mini', 'deepseek-chat', 'gemini-flash-latest', 'free-ai'], maxCostPer1M: 5 },
  reasoning: { models: ['gpt-4o', 'deepseek-reasoner', 'gemini-2.5-pro', 'claude-sonnet-4-6'], maxCostPer1M: 15 },
  gamedev: { models: ['gpt-4o', 'gemini-flash-latest', 'free-ai', 'deepseek-chat'], maxCostPer1M: 5 },
  fast: { models: ['gpt-4o-mini', 'gemini-flash-latest', 'free-ai', 'llama-3.1-8b-instant'], maxCostPer1M: 1 },
  planning: { models: ['gpt-4o', 'deepseek-reasoner', 'gemini-2.5-pro'], maxCostPer1M: 15 },
  security: { models: ['gpt-4o', 'deepseek-chat', 'gemini-flash-latest'], maxCostPer1M: 5 },
  ui: { models: ['gpt-4o', 'gpt-4o-mini', 'gemini-flash-latest', 'free-ai'], maxCostPer1M: 5 }
};

/**
 * Seleciona o melhor modelo para uma tarefa.
 * @param {string} taskHint - Dica da tarefa (ex.: 'code', 'gamedev')
 * @param {object} options - { maxCostPer1M, excludeProviders }
 * @returns {{ provider, model, reason, candidates }}
 */
export function selectBestModel(taskHint = 'code', options = {}) {
  const specialty = TASK_SPECIALTIES[taskHint] ? taskHint : 'code';
  const config = TASK_SPECIALTIES[specialty];
  const maxCost = options.maxCostPer1M || config.maxCostPer1M;
  const providerStatus = aiConnector.getProviderStatus();
  const health = aiConnector.health;
  const usage = aiConnector.usage;

  const candidates = [];

  for (const modelId of config.models) {
    // Find which provider offers this model
    for (const [providerId, pStatus] of Object.entries(providerStatus)) {
      if (!pStatus.configured) continue;
      if (options.excludeProviders?.includes(providerId)) continue;

      const pHealth = health[providerId];
      const circuitOpen = aiConnector.isCircuitOpen(providerId);
      const modelBlacklisted = aiConnector.isModelBlacklisted(modelId);

      if (circuitOpen) continue;
      if (modelBlacklisted) continue;

      // Estimate cost
      const priceTable = aiConnector.constructor.PRICE_TABLE || {};
      const price = priceTable[modelId] || { in: 1, out: 3 };
      const avgPrice = (price.in + price.out) / 2;
      if (avgPrice > maxCost) continue;

      // Score: lower latency + lower cost + healthy = better
      const latencyScore = pHealth?.latencyMs ? Math.max(0, 100 - pHealth.latencyMs / 100) : 50;
      const costScore = Math.max(0, 100 - avgPrice * 10);
      const healthScore = pHealth?.ok ? 100 : 50;
      const usageScore = usage.byProvider[providerId]?.failures > 5 ? 20 : 80;
      const score = latencyScore * 0.2 + costScore * 0.3 + healthScore * 0.3 + usageScore * 0.2;

      candidates.push({
        provider: providerId,
        model: modelId,
        score: Math.round(score),
        avgPrice,
        latencyMs: pHealth?.latencyMs || null,
        health: pHealth?.ok ? 'ok' : 'unknown',
        reason: `${providerId}/${modelId} (score: ${Math.round(score)}, cost: $${avgPrice.toFixed(2)}/1M)`
      });
    }
  }

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  const best = candidates[0] || null;
  auditLogger.log('MODEL_SELECTOR', 'select', 'info', {
    taskHint, specialty, bestModel: best ? `${best.provider}/${best.model}` : null,
    candidatesCount: candidates.length
  });

  return {
    provider: best?.provider || null,
    model: best?.model || null,
    reason: best?.reason || 'Nenhum modelo disponível.',
    candidates: candidates.slice(0, 5),
    specialty
  };
}

/**
 * Calcula o custo total estimado da sessão.
 */
export function estimateSessionCost() {
  const usage = aiConnector.usage;
  return {
    totalCostUsd: usage.totalCostUsd || 0,
    totalTokens: usage.totalTokens || 0,
    requestsCount: usage.requestsCount || 0,
    failuresCount: usage.failuresCount || 0,
    byProvider: usage.byProvider || {},
    byModel: usage.byModel || {}
  };
}