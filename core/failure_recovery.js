/**
 * Failure Recovery Manager (Fase 4.5)
 *
 * Detecta falhas em cascata, implementa recuperação automática com
 * rollback para checkpoints, e previne loops infinitos com contadores
 * de repetição e circuit breakers.
 */

import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';

const MAX_REPETITIONS = 3;
const MAX_CASCADE_FAILURES = 5;
const CIRCUIT_COOLDOWN_MS = 60_000;

export class FailureRecoveryManager {
  constructor() {
    this.repetitionCounters = new Map(); // action -> count
    this.cascadeFailures = 0;
    this.circuits = new Map(); // agent -> { state, openedAt }
    this.recoveryLog = [];
  }

  /**
   * Registra uma falha e decide se deve recuperar, abortar ou escalar.
   * @returns {{ action: 'retry'|'rollback'|'abort'|'escalate', reason: string }}
   */
  recordFailure({ agent, action, error, taskId }) {
    const key = `${agent}:${action}`;
    const count = (this.repetitionCounters.get(key) || 0) + 1;
    this.repetitionCounters.set(key, count);
    this.cascadeFailures++;

    auditLogger.log('RECOVERY', 'failure_recorded', 'info', { agent, action, count, cascadeFailures: this.cascadeFailures, taskId });

    // Loop infinito detectado
    if (count >= MAX_REPETITIONS) {
      this._openCircuit(agent);
      const reason = `Loop infinito detectado: '${action}' repetido ${count}x pelo agente '${agent}'.`;
      auditLogger.log('RECOVERY', 'loop_detected', 'failure', { agent, action, count, reason });
      eventBus.emitEvent('recovery:loop_detected', { agent, action, count, taskId });
      return { action: 'abort', reason };
    }

    // Cascata de falhas
    if (this.cascadeFailures >= MAX_CASCADE_FAILURES) {
      const reason = `Cascata de ${this.cascadeFailures} falhas detectada. Rollback recomendado.`;
      auditLogger.log('RECOVERY', 'cascade_detected', 'failure', { cascadeFailures: this.cascadeFailures, reason });
      eventBus.emitEvent('recovery:cascade_detected', { cascadeFailures: this.cascadeFailures, taskId });
      return { action: 'rollback', reason };
    }

    // Falha recuperável: retry
    eventBus.emitEvent('recovery:retry', { agent, action, attempt: count, taskId });
    return { action: 'retry', reason: `Tentativa ${count}/${MAX_REPETITIONS} para '${action}'.` };
  }

  /** Registra sucesso: reseta contadores e fecha circuitos. */
  recordSuccess({ agent, action }) {
    const key = `${agent}:${action}`;
    this.repetitionCounters.set(key, 0);
    this.cascadeFailures = Math.max(0, this.cascadeFailures - 1);
    this._closeCircuit(agent);
  }

  /** Verifica se o circuito do agente está aberto. */
  isCircuitOpen(agent) {
    const c = this.circuits.get(agent);
    if (!c || c.state !== 'open') return false;
    if (Date.now() - c.openedAt > CIRCUIT_COOLDOWN_MS) {
      c.state = 'closed';
      return false;
    }
    return true;
  }

  _openCircuit(agent) {
    this.circuits.set(agent, { state: 'open', openedAt: Date.now() });
  }

  _closeCircuit(agent) {
    const c = this.circuits.get(agent);
    if (c) { c.state = 'closed'; c.failures = 0; }
  }

  /** Retorna o estado atual para o dashboard. */
  getStatus() {
    return {
      cascadeFailures: this.cascadeFailures,
      repetitionCounters: Object.fromEntries(this.repetitionCounters),
      circuits: Object.fromEntries(this.circuits),
      recoveryLog: this.recoveryLog.slice(-20)
    };
  }

  /** Reseta o estado (para novos pipelines). */
  reset() {
    this.repetitionCounters.clear();
    this.cascadeFailures = 0;
    this.circuits.clear();
    this.recoveryLog = [];
  }
}

export const failureRecovery = new FailureRecoveryManager();
export default failureRecovery;