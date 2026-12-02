/**
 * Provider Independence & Budget (Fase 4.6)
 *
 * Detecta modelos gratuitos disponíveis, provedores indisponíveis e
 * limites atingidos. Distribui tarefas conforme capacidade, custo e
 * disponibilidade. Integra Ollama local. Nunca faz cobranças não
 * autorizadas — respeita limites configuráveis de tokens e orçamento.
 */
import { aiConnector, PROVIDER_DEFS } from '../connectors/ai_connector.js';
import { auditLogger } from './audit_logger.js';

// Modelos conhecidamente gratuitos (sem custo por token)
const FREE_MODELS = new Set([
  'free-ai', 'gemini-flash-latest', 'gemini-3.8-flash', 'llama-3.1-8b-instant',
  'llama3.2', 'mixtral-8x7b-32768', 'openrouter/auto'
]);

export class ProviderManager {
  constructor() {
    // Limites configuráveis (podem ser sobrescritos por env/UI)
    this.budget = {
      maxTokensPerSession: Number(process.env.WALKER_MAX_TOKENS) || 1_000_000,
      maxCostUsd: Number(process.env.WALKER_MAX_COST_USD) || 5.0,
      maxRequestsPerMinute: Number(process.env.WALKER_MAX_RPM) || 60
    };
    this.requestTimestamps = [];
  }

  /** Detecta provedores disponíveis e seu estado. */
  detectProviders() {
    const status = aiConnector.getProviderStatus();
    const result = {};
    for (const [id, p] of Object.entries(status)) {
      const health = aiConnector.health[id];
      const circuitOpen = aiConnector.isCircuitOpen(id);
      result[id] = {
        configured: p.configured,
        available: p.configured && !circuitOpen && health?.ok !== false,
        circuitOpen,
        rateLimited: health?.error ? /429|quota|rate/i.test(health.error) : false,
        latencyMs: health?.latencyMs || null,
        defaultModel: p.defaultModel,
        isFree: FREE_MODELS.has(p.defaultModel),
        lastError: health?.error || null
      };
    }
    return result;
  }

  /** Detecta modelos gratuitos disponíveis. */
  detectFreeModels() {
    const status = aiConnector.getProviderStatus();
    const free = [];
    for (const [id, p] of Object.entries(status)) {
      if (!p.configured) continue;
      if (FREE_MODELS.has(p.defaultModel)) {
        const health = aiConnector.health[id];
        if (health?.ok !== false && !aiConnector.isCircuitOpen(id)) {
          free.push({ provider: id, model: p.defaultModel });
        }
      }
    }
    return free;
  }

  /** Verifica se Ollama local está disponível. */
  async detectOllama() {
    const configured = aiConnector.isConfigured('ollama');
    if (!configured) return { available: false, reason: 'Ollama não configurado.' };
    const result = await aiConnector.testProvider('ollama');
    return { available: result.ok, model: result.model || 'llama3.2', latencyMs: result.latencyMs, error: result.error };
  }

  /** Verifica limites de orçamento antes de uma chamada. */
  checkBudget() {
    const usage = aiConnector.usage;
    if (usage.totalTokens >= this.budget.maxTokensPerSession) {
      return { allowed: false, reason: `Limite de tokens atingido (${usage.totalTokens}/${this.budget.maxTokensPerSession}).` };
    }
    if (usage.totalCostUsd >= this.budget.maxCostUsd) {
      return { allowed: false, reason: `Orçamento USD atingido ($${usage.totalCostUsd.toFixed(4)}/$${this.budget.maxCostUsd}).` };
    }
    // Rate limit por minuto
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(t => now - t < 60_000);
    if (this.requestTimestamps.length >= this.budget.maxRequestsPerMinute) {
      return { allowed: false, reason: `Rate limit atingido (${this.requestTimestamps.length}/${this.budget.maxRequestsPerMinute} rpm).` };
    }
    return { allowed: true };
  }

  recordRequest() {
    this.requestTimestamps.push(Date.now());
  }

  /**
   * Seleciona o melhor provedor para uma tarefa considerando
   * capacidade, custo e disponibilidade. Prioriza gratuitos e locais.
   */
  selectProvider(preferFree = true) {
    const providers = this.detectProviders();
    const candidates = [];
    for (const [id, p] of Object.entries(providers)) {
      if (!p.available) continue;
      let score = 50;
      if (p.isFree) score += preferFree ? 40 : 20;
      if (id === 'ollama') score += 30; // local é sempre preferível
      if (p.latencyMs) score += Math.max(0, 30 - p.latencyMs / 200);
      if (p.rateLimited) score -= 50;
      candidates.push({ provider: id, model: p.defaultModel, score, isFree: p.isFree });
    }
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0] || null;
    auditLogger.log('PROVIDER_MGR', 'select', 'info', { best: best ? `${best.provider}/${best.model}` : null, candidates: candidates.length });
    return best;
  }

  setBudget({ maxTokensPerSession, maxCostUsd, maxRequestsPerMinute }) {
    if (maxTokensPerSession != null) this.budget.maxTokensPerSession = Number(maxTokensPerSession);
    if (maxCostUsd != null) this.budget.maxCostUsd = Number(maxCostUsd);
    if (maxRequestsPerMinute != null) this.budget.maxRequestsPerMinute = Number(maxRequestsPerMinute);
    auditLogger.log('PROVIDER_MGR', 'budget_updated', 'info', { ...this.budget });
    return this.budget;
  }
}

export const providerManager = new ProviderManager();
export { FREE_MODELS };
export default providerManager;