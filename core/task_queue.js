import fs from 'node:fs';
import path from 'node:path';

const STATE_FILE = (root) => path.join(root, 'data', 'task_queue.json');

/**
 * Fila de tarefas persistente com dependências, locks e retomada após reinício.
 *
 * Fase 4.4: tarefas que estavam `running` quando o processo caiu são marcadas
 * como `interrupted` no carregamento (nunca continuam "rodando" fantasma) e
 * podem ser retomadas explicitamente por `resumeInterrupted()`. Também há
 * checkpoints nomeados e rollback seguro com checkpoint automático prévio.
 */
export class TaskQueue {
  constructor(workspaceRoot, { maxConcurrency = 2 } = {}) {
    this.root = workspaceRoot;
    this.maxConcurrency = maxConcurrency;
    this.tasks = new Map();
    this.locks = new Map(); // file -> taskId
    this.checkpointDir = path.join(workspaceRoot, 'data', 'checkpoints');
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
    fs.writeFileSync(p, JSON.stringify({ tasks: [...this.tasks.values()] }, null, 2), 'utf-8');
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
      updatedAt: new Date().toISOString()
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

  canRun(task) {
    if (task.status !== 'pending') return false;
    if (this.isCircuitOpen && this.isCircuitOpen(task.agent)) return false;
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
      .sort((a, b) => b.priority - a.priority);
    for (const t of pending) {
      if (this.canRun(t)) return t;
    }
    return null;
  }

  async run(executor, { onProgress } = {}) {
    const completed = [];
    const failed = [];
    while (true) {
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

      // execute (fire and forget, but track)
      (async () => {
        try {
          const res = await executor(t);
          t.status = 'completed';
          t.result = res;
          t.completedAt = new Date().toISOString();
          t.updatedAt = t.completedAt;
          completed.push(t.id);
        } catch (err) {
          t.error = err.message;
          if (t.attempts < t.maxAttempts) {
            t.status = 'pending';
          } else {
            t.status = 'failed';
            failed.push(t.id);
          }
        } finally {
          this.releaseLocks(t);
          this._save();
          if (onProgress) onProgress(t, t.status);
        }
      })();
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
    const p = path.join(this.checkpointDir, `${name}.json`);
    fs.writeFileSync(p, JSON.stringify({
      tasks: [...this.tasks.values()],
      locks: [...this.locks.entries()],
      savedAt: new Date().toISOString()
    }, null, 2), 'utf-8');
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
    for (const t of raw.tasks || []) this.tasks.set(t.id, t);
    for (const [k, v] of raw.locks || []) this.locks.set(k, v);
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

  reset() {
    this.tasks.clear();
    this.locks.clear();
    this._save();
  }
}

export default TaskQueue;
