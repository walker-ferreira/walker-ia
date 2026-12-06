import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { eventBus } from './events.js';
import { VERSION_LABEL } from './version.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const CHECKPOINT_DIR = path.join(DATA_DIR, 'checkpoints');
const TASKS_FILE = path.join(DATA_DIR, 'tasks_state.json');

/**
 * Gerenciador de Resiliência e Sistema Antitravamento do ${VERSION_LABEL}.
 * Responsável por checkpoints persistentes, controle de pausa/cancelamento,
 * fila de tarefas, detecção de loops, retries e telemetria real de CPU/RAM.
 */
export class ResilienceManager {
  constructor() {
    this.ensureDirs();
    this.activeTasks = new Map();
    this.taskQueue = [];
    this.maxConcurrent = 2;
    this.runningCount = 0;
    this.paused = false;
    this.pauseResolvers = [];
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = Date.now();
  }

  ensureDirs() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(CHECKPOINT_DIR)) fs.mkdirSync(CHECKPOINT_DIR, { recursive: true });
  }

  /**
   * Inicia uma tarefa monitorada com AbortController e timeout.
   */
  createTaskContext(taskId, label, timeoutMs = 120_000) {
    const controller = new AbortController();
    const task = {
      id: taskId,
      label: label.slice(0, 120),
      status: 'running',
      startedAt: Date.now(),
      progress: 0,
      currentStep: 'Inicializando',
      stepsCompleted: 0,
      totalSteps: 1,
      controller,
      timeoutId: null,
      iterations: 0,
      maxIterations: 100
    };

    if (timeoutMs > 0) {
      task.timeoutId = setTimeout(() => {
        if (task.status === 'running') {
          task.status = 'timeout';
          controller.abort(new Error(`Tempo limite excedido (${timeoutMs}ms) na tarefa "${task.label}".`));
          eventBus.emitEvent('resilience:timeout', { taskId, label: task.label, timeoutMs });
        }
      }, timeoutMs);
    }

    this.activeTasks.set(taskId, task);
    this.persistTasks();
    return task;
  }

  updateTaskProgress(taskId, { progress, currentStep, stepsCompleted, totalSteps }) {
    const task = this.activeTasks.get(taskId);
    if (!task) return;
    if (typeof progress === 'number') task.progress = Math.max(0, Math.min(100, progress));
    if (currentStep) task.currentStep = currentStep;
    if (typeof stepsCompleted === 'number') task.stepsCompleted = stepsCompleted;
    if (typeof totalSteps === 'number') task.totalSteps = totalSteps;

    eventBus.emitEvent('task:progress', {
      taskId,
      progress: task.progress,
      currentStep: task.currentStep,
      stepsCompleted: task.stepsCompleted,
      totalSteps: task.totalSteps
    });
  }

  /**
   * Verifica loop infinito ou sinal de pausa/cancelamento antes de cada etapa.
   */
  async checkpointGuard(taskId, stepLabel = '') {
    const task = this.activeTasks.get(taskId);
    if (task) {
      task.iterations += 1;
      if (task.iterations > task.maxIterations) {
        const msg = `Loop infinito detectado na tarefa "${task.label}" após ${task.iterations} iterações.`;
        task.status = 'aborted';
        eventBus.emitEvent('resilience:loop_detected', { taskId, stepLabel });
        throw new Error(msg);
      }
      if (task.controller.signal.aborted) {
        throw task.controller.signal.reason || new Error('Tarefa cancelada pelo operador.');
      }
    }

    if (this.paused) {
      eventBus.emitEvent('resilience:paused_wait', { taskId, stepLabel });
      await new Promise((resolve) => this.pauseResolvers.push(resolve));
      if (task?.controller.signal.aborted) {
        throw task.controller.signal.reason || new Error('Tarefa cancelada durante pausa.');
      }
    }
  }

  finishTask(taskId, status = 'completed', summary = '') {
    const task = this.activeTasks.get(taskId);
    if (!task) return;
    if (task.timeoutId) clearTimeout(task.timeoutId);
    task.status = status;
    task.progress = status === 'completed' ? 100 : task.progress;
    task.completedAt = Date.now();
    task.durationMs = task.completedAt - task.startedAt;
    task.summary = summary;
    this.persistTasks();
  }

  pauseAll() {
    this.paused = true;
    for (const task of this.activeTasks.values()) {
      if (task.status === 'running') task.status = 'paused';
    }
    this.persistTasks();
    eventBus.emitEvent('system:paused', { timestamp: new Date().toISOString() });
    return { success: true, paused: true };
  }

  resumeAll() {
    this.paused = false;
    for (const task of this.activeTasks.values()) {
      if (task.status === 'paused') task.status = 'running';
    }
    while (this.pauseResolvers.length > 0) {
      const resolve = this.pauseResolvers.shift();
      resolve();
    }
    this.persistTasks();
    eventBus.emitEvent('system:resumed', { timestamp: new Date().toISOString() });
    return { success: true, paused: false };
  }

  cancelAll(reason = 'Cancelamento seguro solicitado pelo operador.') {
    this.paused = false;
    while (this.pauseResolvers.length > 0) {
      const resolve = this.pauseResolvers.shift();
      resolve();
    }
    for (const task of this.activeTasks.values()) {
      if (task.status === 'running' || task.status === 'paused') {
        if (task.timeoutId) clearTimeout(task.timeoutId);
        task.status = 'cancelled';
        task.controller.abort(new Error(reason));
      }
    }
    this.persistTasks();
    eventBus.emitEvent('system:stopped', { reason });
    return { success: true, message: reason };
  }

  /**
   * Executa função assíncrona com retry controlado e backoff exponencial.
   */
  async withRetry(fn, { retries = 2, baseDelayMs = 600, signal = null, label = 'operação' } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal?.aborted) throw signal.reason || new Error('Operação cancelada.');
      try {
        return await fn(attempt);
      } catch (err) {
        lastErr = err;
        if (attempt < retries) {
          const delay = baseDelayMs * Math.pow(2, attempt);
          eventBus.emitEvent('resilience:retry', { label, attempt: attempt + 1, delay, error: err.message });
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }
    throw lastErr;
  }

  /**
   * Salva checkpoint completo do ContextBus em disco para recuperação de sessão.
   */
  saveDiskCheckpoint(name, contextBus, extra = {}) {
    try {
      this.ensureDirs();
      const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filePath = path.join(CHECKPOINT_DIR, `${safeName}.json`);
      const payload = {
        name: safeName,
        savedAt: new Date().toISOString(),
        projectName: contextBus.projectName,
        projectType: contextBus.projectType,
        projectPath: contextBus.projectPath,
        files: contextBus.getAllFiles(),
        findingsCount: contextBus.findings.length,
        appliedFixesCount: contextBus.appliedFixes.length,
        extra
      };
      fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
      eventBus.emitEvent('resilience:checkpoint_saved', { name: safeName, fileCount: payload.files.length });
      return filePath;
    } catch (err) {
      eventBus.emitEvent('resilience:checkpoint_error', { error: err.message });
      return null;
    }
  }

  listDiskCheckpoints() {
    this.ensureDirs();
    const files = fs.readdirSync(CHECKPOINT_DIR).filter(f => f.endsWith('.json'));
    return files.map(f => {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(CHECKPOINT_DIR, f), 'utf-8'));
        return {
          name: raw.name,
          savedAt: raw.savedAt,
          projectName: raw.projectName,
          fileCount: raw.files?.length || 0
        };
      } catch {
        return { name: f.replace('.json', ''), corrupted: true };
      }
    }).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
  }

  loadDiskCheckpoint(name, contextBus) {
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filePath = path.join(CHECKPOINT_DIR, `${safeName}.json`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Checkpoint em disco '${safeName}' não encontrado.`);
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    contextBus.setProject(raw.projectPath, raw.projectName, raw.projectType || 'roblox');
    for (const f of raw.files || []) {
      contextBus.setFile(f.path, f.content);
    }
    eventBus.emitEvent('resilience:checkpoint_restored', { name: safeName, fileCount: raw.files?.length || 0 });
    return raw;
  }

  persistTasks() {
    try {
      this.ensureDirs();
      const serializable = Array.from(this.activeTasks.values())
        .slice(-25)
        .map(({ controller, timeoutId, ...rest }) => rest);
      fs.writeFileSync(TASKS_FILE, JSON.stringify(serializable, null, 2), 'utf-8');
    } catch {
      // Falha não-crítica de persistência
    }
  }

  getActiveTasksSummary() {
    return Array.from(this.activeTasks.values())
      .slice(-10)
      .map(({ controller, timeoutId, ...rest }) => rest)
      .reverse();
  }

  /**
   * Lê o snapshot persistido de tarefas (de execuções anteriores).
   * Retorna apenas dados serializáveis.
   */
  getPersistedTasks() {
    try {
      if (!fs.existsSync(TASKS_FILE)) return [];
      const raw = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf-8'));
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  /**
   * Recuperação honesta após reinício: um processo novo não tem os
   * AbortControllers/executores das tarefas antigas, então tarefas que
   * ficaram como `running`/`paused` são marcadas como `interrupted` e
   * devolvidas ao operador para retomada via TaskQueue.resumeInterrupted().
   * Nunca finge que a tarefa continua rodando.
   */
  recoverInterruptedTasks() {
    const persisted = this.getPersistedTasks();
    const recovered = [];
    for (const task of persisted) {
      if (task.status === 'running' || task.status === 'paused') {
        task.status = 'interrupted';
        task.interruptedAt = new Date().toISOString();
        task.recoveryReason = 'Processo reiniciado antes da conclusão.';
        recovered.push(task);
      }
    }
    if (recovered.length) {
      try {
        fs.writeFileSync(TASKS_FILE, JSON.stringify(persisted, null, 2), 'utf-8');
      } catch {}
      eventBus.emitEvent('resilience:tasks_recovered', {
        count: recovered.length,
        taskIds: recovered.map(t => t.id)
      });
    }
    return recovered;
  }

  /** Relatório agregado de recuperação (para API/UI). */
  getRecoveryReport() {
    const persisted = this.getPersistedTasks();
    const byStatus = {};
    for (const t of persisted) byStatus[t.status] = (byStatus[t.status] || 0) + 1;
    return {
      persistedTasks: persisted.length,
      byStatus,
      interrupted: persisted.filter(t => t.status === 'interrupted').map(t => ({
        id: t.id, label: t.label, interruptedAt: t.interruptedAt || null
      })),
      canResume: persisted.some(t => t.status === 'interrupted')
    };
  }

  /**
   * Telemetria real de CPU e Memória RAM do processo e do sistema operacional.
   */
  getResourceMetrics() {
    const mem = process.memoryUsage();
    const totalSysMem = os.totalmem();
    const freeSysMem = os.freemem();
    const now = Date.now();
    const elapsedMs = Math.max(1, now - this.lastCpuTime);
    const currentCpu = process.cpuUsage(this.lastCpuUsage);
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTime = now;

    const cpuPercent = Math.min(
      100,
      Math.round(((currentCpu.user + currentCpu.system) / 1000 / elapsedMs / Math.max(1, os.cpus().length)) * 100)
    );

    return {
      processRssMB: Math.round(mem.rss / 1024 / 1024),
      heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      systemTotalGB: +(totalSysMem / 1024 / 1024 / 1024).toFixed(2),
      systemFreeGB: +(freeSysMem / 1024 / 1024 / 1024).toFixed(2),
      systemUsedPct: Math.round(((totalSysMem - freeSysMem) / totalSysMem) * 100),
      cpuPercent,
      uptimeSec: Math.round(process.uptime()),
      paused: this.paused,
      queueSize: this.taskQueue.length
    };
  }

  /**
   * FASE 5.0: Concorrência adaptativa baseada nos recursos reais disponíveis.
   * Reduz o paralelismo quando há pouca RAM livre ou CPU saturada, evitando
   * pressão de memória (ex.: sistema com 89-91% de RAM usada).
   * @param {number} requested - concorrência desejada (padrão 3)
   * @returns {number} concorrência segura (1..requested)
   */
  computeAdaptiveConcurrency(requested = 3) {
    const freeGB = os.freemem() / 1024 / 1024 / 1024;
    const totalGB = os.totalmem() / 1024 / 1024 / 1024;
    const usedPct = (1 - os.freemem() / os.totalmem()) * 100;
    const cores = Math.max(1, os.cpus().length);
    let cap = requested;
    // Teto por CPU: não exceder ~1 tarefa por 2 cores lógicas
    cap = Math.min(cap, Math.max(1, Math.floor(cores / 2) + 1));
    // Pressão de memória: <1GB livre => 1; <2GB => 2; senão mantém
    if (freeGB < 1 || usedPct > 90) cap = Math.min(cap, 1);
    else if (freeGB < 2 || usedPct > 80) cap = Math.min(cap, 2);
    // Respeita pausa
    if (this.paused) cap = Math.min(cap, 1);
    return Math.max(1, Math.min(requested, cap));
  }

  /**
   * FASE 5.0: Limpeza de memória do processo após tarefas concluídas.
   * Força GC (quando disponível via --expose-gc) e poda histórico em memória.
   */
  requestMemoryCleanup() {
    try {
      if (global.gc) global.gc();
    } catch {}
    // Poda estruturas em memória que crescem sem limite
    try {
      if (this.taskQueue && this.taskQueue.length > 200) {
        this.taskQueue = this.taskQueue.slice(-200);
      }
    } catch {}
  }
}

export const resilienceManager = new ResilienceManager();
