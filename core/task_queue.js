import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const STATE_FILE = (root) => path.join(root, 'data', 'task_queue.json');

/**
 * Fila de tarefas persistente com dependências, locks e retomada após reinício.
 *
 * Fase 4.4+: tarefas que estavam `running` quando o processo caiu são marcadas
 * como `interrupted` no carregamento (nunca continuam "rodando" fantasma) e
 * podem ser retomadas explicitamente por `resumeInterrupted()`. Também há
 * checkpoints nomeados e rollback seguro com checkpoint automático prévio.
 * 
 * Melhorias:
 * - Escrita atômica
 * - Prioridade dinâmica baseada em dependências
 * - Timeout por tarefa
 * - Retentativa com backoff exponencial
 * - Métricas de execução
 * - Cancelamento gracioso
 */
export class TaskQueue {
  constructor(workspaceRoot, { maxConcurrency = 2, defaultTimeoutMs = 300000 } = {}) {
    this.root = workspaceRoot;
    this.maxConcurrency = maxConcurrency;
    this.defaultTimeoutMs = defaultTimeoutMs;
    this.tasks = new Map();
    this.locks = new Map(); // file -> taskId
    this.checkpointDir = path.join(workspaceRoot, 'data', 'checkpoints');
    this.circuitBreakers = new Map(); // agent -> { failures, lastFailure, state }
    fs.mkdirSync(path.dirname(STATE_FILE(workspaceRoot)), { recursive: true });
    fs.mkdirSync(this.checkpointDir, { recursive: true });
    this._load();
  }

  _load() {
    try {
      const p = STATE_FILE(this.root);
      if (!fs.existsSync(p)) return;
      const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
      let recovered = false;
      for (const t of raw.tasks || []) {
        // Um processo novo não possui o executor da tarefa. Marcar `running`
        // como `interrupted` é o estado honesto: o trabalho parou no meio e
        // pode ser retomado (ou descartado) pelo operador.
        if (t.status === 'running' || t.status === 'paused') {
          t.status = 'interrupted';
          t.interruptedAt = new Date().toISOString();
          t.error = t.error || 'Processo reiniciado durante a execução.';
          recovered = true;
        }
        this.tasks.set(t.id, t);
      }
      if (recovered) this._save();
    } catch {}
  }

  _save() {
    const p = STATE_FILE(this.root);
    const tempPath = p + '.tmp.' + Date.now();
    fs.writeFileSync(tempPath, JSON.stringify({ tasks: [...this.tasks.values()] }, null, 2), 'utf-8');
    fs.renameSync(tempPath, p);
  }

  create(task) {
    const t = {
      id: task.id || `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: task.title,
      description: task.description || '',
      agent: task.agent || 'code',
      priority: task.priority || 5,
      dependencies: task.dependencies || [],
      files: task.files || [],
      status: 'pending',
      attempts: 0,
      maxAttempts: task.maxAttempts || 3,
      result: null,
      error: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      updatedAt: new Date().toISOString(),
      timeoutMs: task.timeoutMs || this.defaultTimeoutMs,
      retryDelayMs: task.retryDelayMs || 5000,
      tags: task.tags || [],
      metadata: task.metadata || {}
    };
    this.tasks.set(t.id, t);
    this._save();
    return t;
  }

  get(id) { return this.tasks.get(id); }
  all() { return [...this.tasks.values()]; }

  /** Tarefas que podem ser retomadas após reinício ou falha recuperável. */
  getRecoverable() {
    return this.all().filter(t =>
      t.status === 'interrupted' ||
      (t.status === 'failed' && t.attempts < t.maxAttempts)
    );
  }

  /**
   * Retoma tarefas interrompidas por reinício (e opcionalmente falhas com
   * tentativas restantes). Retorna os IDs efetivamente recolocados na fila.
   */
  resumeInterrupted({ includeFailed = false } = {}) {
    const resumed = [];
    for (const t of this.tasks.values()) {
      const restarted = t.status === 'interrupted';
      const retryable = includeFailed && t.status === 'failed' && t.attempts < t.maxAttempts;
      if (!restarted && !retryable) continue;

      t.status = 'pending';
      t.resumedAt = new Date().toISOString();
      t.updatedAt = t.resumedAt;
      // Um reinício não deve consumir a última tentativa: garante ao menos
      // uma chance real de execução após a retomada.
      if (t.attempts >= t.maxAttempts) t.maxAttempts = t.attempts + 1;
      resumed.push(t.id);
    }
    if (resumed.length) this._save();
    return resumed;
  }

  /** Marca tarefas pendentes impossíveis de executar (dependência falhou). */
  markBlocked() {
    const blocked = [];
    for (const t of this.tasks.values()) {
      if (t.status !== 'pending') continue;
      const depFailed = t.dependencies.some(dep => {
        const d = this.tasks.get(dep);
        return d && (d.status === 'failed' || d.status === 'cancelled' || d.status === 'interrupted');
      });
      if (depFailed) {
        t.status = 'blocked';
        t.updatedAt = new Date().toISOString();
        blocked.push(t.id);
      }
    }
    if (blocked.length) this._save();
    return blocked;
  }

  /** Verifica circuit breaker para um agente. */
  isCircuitOpen(agent) {
    const cb = this.circuitBreakers.get(agent);
    if (!cb || cb.state !== 'open') return false;
    // Auto-close after 5 minutes
    if (Date.now() - cb.lastFailure > 5 * 60 * 1000) {
      cb.state = 'closed';
      cb.failures = 0;
      return false;
    }
    return true;
  }

  /** Registra falha no circuit breaker. */
  recordCircuitFailure(agent) {
    const cb = this.circuitBreakers.get(agent) || { state: 'closed', failures: 0, lastFailure: 0 };
    cb.failures += 1;
    cb.lastFailure = Date.now();
    if (cb.failures >= 3) {
      cb.state = 'open';
    }
    this.circuitBreakers.set(agent, cb);
  }

  /** Registra sucesso no circuit breaker. */
  recordCircuitSuccess(agent) {
    const cb = this.circuitBreakers.get(agent);
    if (cb) { cb.state = 'closed'; cb.failures = 0; }
  }

  canRun(task) {
    if (task.status !== 'pending') return false;
    if (this.isCircuitOpen(task.agent)) return false;
    // dependencies
    for (const dep of task.dependencies) {
      const d = this.tasks.get(dep);
      if (!d || d.status !== 'completed') return false;
    }
    // file locks
    for (const f of task.files) {
      if (this.locks.has(f) && this.locks.get(f) !== task.id) return false;
    }
    return true;
  }

  acquireLocks(task) {
    for (const f of task.files) this.locks.set(f, task.id);
  }

  releaseLocks(task) {
    for (const f of task.files) {
      if (this.locks.get(f) === task.id) this.locks.delete(f);
    }
  }

  runningCount() {
    return [...this.tasks.values()].filter(t => t.status === 'running').length;
  }

  nextRunnable() {
    const pending = [...this.tasks.values()]
      .filter(t => t.status === 'pending')
      .sort((a, b) => {
        // Priority first, then by number of dependents (tasks that depend on this)
        if (b.priority !== a.priority) return b.priority - a.priority;
        const aDependents = [...this.tasks.values()].filter(t => t.dependencies.includes(a.id)).length;
        const bDependents = [...this.tasks.values()].filter(t => t.dependencies.includes(b.id)).length;
        return bDependents - aDependents;
      });
    for (const t of pending) {
      if (this.canRun(t)) return t;
    }
    return null;
  }

  async run(executor, { onProgress, maxRuntimeMs } = {}) {
    const completed = [];
    const failed = [];
    const startTime = Date.now();
    
    while (true) {
      // Check max runtime
      if (maxRuntimeMs && Date.now() - startTime > maxRuntimeMs) {
        break;
      }
      
      // check if all done
      const remaining = [...this.tasks.values()].filter(t => t.status === 'pending' || t.status === 'running');
      if (remaining.length === 0) break;
      
      // if no runnable and some running, wait
      if (this.runningCount() >= this.maxConcurrency) {
        await new Promise(r => setTimeout(r, 200));
        continue;
      }
      
      const t = this.nextRunnable();
      if (!t) {
        if (this.runningCount() > 0) {
          await new Promise(r => setTimeout(r, 200));
          continue;
        }
        // deadlock ou todas falharam
        break;
      }
      
      // start
      t.status = 'running';
      t.startedAt = new Date().toISOString();
      t.updatedAt = t.startedAt;
      t.attempts += 1;
      this.acquireLocks(t);
      this._save();
      if (onProgress) onProgress(t, 'start');
      
      // execute with timeout
      const timeoutPromise = new Promise((_, rej) => 
        setTimeout(() => rej(new Error(`Timeout após ${t.timeoutMs}ms`)), t.timeoutMs)
      );
      
      try {
        const res = await Promise.race([executor(t), timeoutPromise]);
        t.status = 'completed';
        t.result = res;
        t.completedAt = new Date().toISOString();
        t.updatedAt = t.completedAt;
        t.durationMs = Date.now() - new Date(t.startedAt).getTime();
        completed.push(t.id);
        this.recordCircuitSuccess(t.agent);
      } catch (err) {
        t.error = err.message;
        t.durationMs = Date.now() - new Date(t.startedAt).getTime();
        this.recordCircuitFailure(t.agent);
        if (t.attempts < t.maxAttempts) {
          t.status = 'pending';
          // Exponential backoff
          const delay = t.retryDelayMs * Math.pow(2, t.attempts - 1);
          t.nextRetryAt = new Date(Date.now() + delay).toISOString();
        } else {
          t.status = 'failed';
          failed.push(t.id);
        }
      } finally {
        this.releaseLocks(t);
        this._save();
        if (onProgress) onProgress(t, t.status);
      }
      
      // small delay to allow concurrency control
      await new Promise(r => setTimeout(r, 50));
    }
    
    // wait for running to finish
    while (this.runningCount() > 0) {
      await new Promise(r => setTimeout(r, 200));
    }
    
    this.markBlocked();
    return { completed, failed, blocked: this.all().filter(t => t.status === 'blocked').map(t => t.id) };
  }

  checkpoint(name) {
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const p = path.join(this.checkpointDir, `${safeName}.json`);
    const tempPath = p + '.tmp.' + Date.now();
    fs.writeFileSync(tempPath, JSON.stringify({
      tasks: [...this.tasks.values()],
      locks: [...this.locks.entries()],
      circuitBreakers: [...this.circuitBreakers.entries()],
      savedAt: new Date().toISOString()
    }, null, 2), 'utf-8');
    fs.renameSync(tempPath, p);
    return p;
  }

  listCheckpoints() {
    if (!fs.existsSync(this.checkpointDir)) return [];
    return fs.readdirSync(this.checkpointDir)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(this.checkpointDir, f), 'utf-8'));
          return { name: f.replace(/\.json$/, ''), savedAt: raw.savedAt || null, taskCount: raw.tasks?.length || 0 };
        } catch {
          return { name: f.replace(/\.json$/, ''), corrupted: true };
        }
      })
      .sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
  }

  restore(name) {
    const p = path.join(this.checkpointDir, `${name}.json`);
    if (!fs.existsSync(p)) return false;
    const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
    this.tasks.clear();
    this.locks.clear();
    this.circuitBreakers.clear();
    for (const t of raw.tasks || []) this.tasks.set(t.id, t);
    for (const [k, v] of raw.locks || []) this.locks.set(k, v);
    for (const [k, v] of raw.circuitBreakers || []) this.circuitBreakers.set(k, v);
    this._save();
    return true;
  }

  /**
   * Rollback seguro para um checkpoint. Antes de sobrescrever o estado atual,
   * grava um checkpoint de segurança (`pre_rollback_<timestamp>`) para que a
   * própria operação possa ser desfeita.
   */
  rollback(name) {
    if (!fs.existsSync(path.join(this.checkpointDir, `${name}.json`))) {
      return { success: false, reason: `Checkpoint '${name}' não encontrado.` };
    }
    const safety = `pre_rollback_${Date.now()}`;
    // NUNCA sobrescrever o checkpoint alvo: grava o estado atual em um
    // checkpoint separado antes de restaurar.
    const safetyFile = this.checkpoint(safety);

    const restored = this.restore(name);
    return {
      success: restored,
      checkpoint: name,
      safetyCheckpoint: safety,
      safetyPath: safetyFile,
      taskCount: this.tasks.size
    };
  }

  /** Cancela uma tarefa pendente ou em execução. */
  cancel(taskId, reason = 'Cancelado pelo usuário') {
    const t = this.tasks.get(taskId);
    if (!t) return { success: false, reason: 'Tarefa não encontrada' };
    if (t.status === 'running') {
      // Can't actually stop running task, but mark for cancellation
      t.cancelRequested = true;
      t.cancelReason = reason;
      t.updatedAt = new Date().toISOString();
      this._save();
      return { success: true, status: 'cancel_requested' };
    }
    if (t.status === 'pending') {
      t.status = 'cancelled';
      t.error = reason;
      t.updatedAt = new Date().toISOString();
      this.releaseLocks(t);
      this._save();
      return { success: true, status: 'cancelled' };
    }
    return { success: false, reason: `Não é possível cancelar tarefa com status ${t.status}` };
  }

  /** Obtém métricas da fila. */
  getMetrics() {
    const tasks = this.all();
    return {
      total: tasks.length,
      pending: tasks.filter(t => t.status === 'pending').length,
      running: tasks.filter(t => t.status === 'running').length,
      completed: tasks.filter(t => t.status === 'completed').length,
      failed: tasks.filter(t => t.status === 'failed').length,
      blocked: tasks.filter(t => t.status === 'blocked').length,
      interrupted: tasks.filter(t => t.status === 'interrupted').length,
      cancelled: tasks.filter(t => t.status === 'cancelled').length,
      circuitBreakers: Object.fromEntries(this.circuitBreakers),
      locks: this.locks.size
    };
  }

  reset() {
    this.tasks.clear();
    this.locks.clear();
    this.circuitBreakers.clear();
    this._save();
  }
}

export default TaskQueue;