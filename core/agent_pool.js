/**
 * Fase 4.4 — Distribuição multiagente, failover de provedores e revisão cruzada.
 *
 * Princípios:
 *  - distribuição determinística e observável (menor carga + especialidade);
 *  - failover preserva o mesmo contexto entre provedores (nada é perdido);
 *  - nada de loops infinitos: tentativas e rodadas de revisão são limitadas;
 *  - a revisão cruzada é feita por um agente diferente do produtor;
 *  - se todos os provedores falharem, devolve erro real (nunca sucesso fake).
 */

const RETRYABLE_PATTERN = /429|rate limit|quota|too many requests|overloaded|capacity|5\d\d|ECONNRESET|ETIMEDOUT|fetch failed|aborted|network/i;

export function isRetryableProviderError(error) {
  const msg = String(error?.message || error || '');
  return RETRYABLE_PATTERN.test(msg);
}

export class AgentPool {
  constructor({ agents = [] } = {}) {
    this.agents = new Map();
    for (const a of agents) this.register(a.name, a);
  }

  register(name, { provider = 'unknown', model = 'auto', skills = [], capacity = 1, priority = 5, configured = true } = {}) {
    if (!name) throw new Error('Agente precisa de um nome.');
    this.agents.set(name, {
      name,
      provider,
      model,
      skills: new Set(skills.map(s => String(s).toLowerCase())),
      capacity: Math.max(1, Number(capacity) || 1),
      priority: Number(priority) || 5,
      configured: configured !== false,
      load: 0
    });
    return this.agents.get(name);
  }

  remove(name) { return this.agents.delete(name); }

  list() {
    return [...this.agents.values()].map(a => ({
      name: a.name,
      provider: a.provider,
      model: a.model,
      skills: [...a.skills],
      capacity: a.capacity,
      priority: a.priority,
      configured: a.configured,
      load: a.load
    }));
  }

  /** Agentes configurados, opcionalmente filtrados por habilidade. */
  available({ skill = null, exclude = [] } = {}) {
    const excluded = new Set(exclude);
    return [...this.agents.values()].filter(a =>
      a.configured && !excluded.has(a.name) && (!skill || a.skills.has(String(skill).toLowerCase()))
    );
  }

  /**
   * Distribui tarefas entre os agentes disponíveis.
   * Ordena por especialidade compatível, prioridade e menor carga.
   */
  distribute(tasks = []) {
    const assignments = [];
    const unassigned = [];
    const ordered = [...tasks].sort((a, b) => (b.priority || 5) - (a.priority || 5));

    for (const task of ordered) {
      const skill = task.skill || task.agentSkill || null;
      const candidates = this.available({ skill, exclude: task.excludeAgents || [] });
      const pool = candidates.length ? candidates : this.available({ exclude: task.excludeAgents || [] });
      if (!pool.length) {
        unassigned.push({ taskId: task.id, reason: 'Nenhum agente disponível.' });
        continue;
      }
      pool.sort((a, b) => {
        // Primeiro: folga de capacidade (load/capacity)
        const loadA = a.load / a.capacity;
        const loadB = b.load / b.capacity;
        if (loadA !== loadB) return loadA - loadB;
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.name.localeCompare(b.name);
      });
      const chosen = pool[0];
      chosen.load += 1;
      assignments.push({
        taskId: task.id,
        agent: chosen.name,
        provider: chosen.provider,
        model: chosen.model
      });
    }

    return { assignments, unassigned };
  }

  release(agentName) {
    const a = this.agents.get(agentName);
    if (a && a.load > 0) a.load -= 1;
  }

  /**
   * Executa `run(provider, context)` tentando provedores em ordem até um
   * funcionar. O mesmo objeto `context` é passado a todas as tentativas;
   * `previousError` é adicionado para que o próximo provedor saiba o motivo.
   */
  async runWithFailover({
    providers = [],
    run,
    maxAttempts = null,
    context = {},
    onFailover = null
  } = {}) {
    if (typeof run !== 'function') throw new Error('runWithFailover requer uma função run.');
    if (!providers.length) throw new Error('Nenhum provedor disponível para failover.');

    const limit = Math.min(
      providers.length,
      Math.max(1, Number(maxAttempts) || providers.length)
    );
    const attempts = [];
    let previousError = null;

    for (let i = 0; i < limit; i++) {
      const provider = providers[i];
      const attemptContext = { ...context, attempt: i + 1, previousError };
      try {
        const value = await run(provider, attemptContext);
        attempts.push({ provider: provider.name || provider, ok: true });
        return {
          ok: true,
          value,
          provider: provider.name || provider,
          attempts,
          context: attemptContext,
          failovers: attempts.length - 1
        };
      } catch (err) {
        const retryable = isRetryableProviderError(err);
        attempts.push({
          provider: provider.name || provider,
          ok: false,
          retryable,
          error: err.message
        });
        previousError = err;

        if (!retryable) {
          // Erro determinístico (ex.: prompt inválido) não melhora trocando
          // de provedor: falha rápido em vez de queimar tokens.
          return {
            ok: false,
            error: err,
            provider: provider.name || provider,
            attempts,
            context: attemptContext,
            failovers: attempts.length - 1,
            stoppedEarly: true
          };
        }

        if (typeof onFailover === 'function') {
          await onFailover({
            from: provider.name || provider,
            to: providers[i + 1]?.name || null,
            error: err
          });
        }
      }
    }

    return {
      ok: false,
      error: previousError,
      attempts,
      context: { ...context, previousError },
      failovers: attempts.length - 1,
      exhausted: true
    };
  }

  /**
   * Revisão cruzada com rodadas limitadas: o revisor avalia a saída do
   * produtor; se reprovar, o corretor recebe o feedback e o contexto e tenta
   * corrigir. Nunca deixa o produtor revisar a si mesmo.
   */
  async crossReview({
    producer,
    reviewer,
    content,
    reviewFn,
    fixFn = null,
    maxRounds = 2,
    context = {}
  } = {}) {
    if (!producer || !reviewer || producer === reviewer) {
      throw new Error('Revisão cruzada exige produtor e revisor diferentes.');
    }
    if (typeof reviewFn !== 'function') throw new Error('crossReview requer reviewFn.');

    const rounds = Math.max(1, Number(maxRounds) || 1);
    const history = [];
    let current = content;

    for (let round = 1; round <= rounds; round++) {
      const verdict = await reviewFn({ producer, reviewer, content: current, round, context });
      history.push({
        round,
        approved: Boolean(verdict?.approved),
        feedback: verdict?.feedback || ''
      });
      if (verdict?.approved) {
        return { approved: true, rounds: round, content: current, history };
      }
      if (!fixFn || round === rounds) break;
      current = await fixFn({
        content: current,
        feedback: verdict?.feedback || '',
        round,
        context
      });
    }

    return {
      approved: false,
      rounds: history.length,
      content: current,
      history,
      feedback: history[history.length - 1]?.feedback || ''
    };
  }
}

export const agentPool = new AgentPool();
export default AgentPool;
