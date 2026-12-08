/**
 * Enhanced Agent Pool (Phase 3)
 *
 * Advanced multi-agent collaboration with:
 * - Structured inter-agent communication
 * - Context transfer with versioning
 * - Dependency-aware scheduling
 * - Cross-agent review with feedback loops
 * - File lock coordination
 * - Shared workspace state
 */

import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';

export class EnhancedAgentPool {
  constructor({ agents = [] } = {}) {
    this.agents = new Map();
    for (const a of agents) this.register(a.name, a);
    this.communicationLog = [];
    this.fileLocks = new Map(); // filePath -> { agent, timestamp, taskId }
    this.sharedContext = new Map(); // key -> { value, version, updatedBy, timestamp }
    this.taskAssignments = new Map(); // taskId -> { agent, status, startTime, endTime }
    this.maxCommunicationLogSize = 200;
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
      load: 0,
      status: 'idle',
      currentTask: null,
      completedTasks: 0,
      failedTasks: 0
    });
    return this.agents.get(name);
  }

  available({ skill = null, exclude = [], status = 'idle' } = {}) {
    const excluded = new Set(exclude);
    return [...this.agents.values()].filter(a =>
      a.configured &&
      !excluded.has(a.name) &&
      (status === 'any' || a.status === status) &&
      (!skill || a.skills.has(String(skill).toLowerCase()))
    );
  }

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
        const loadA = a.load / a.capacity;
        const loadB = b.load / b.capacity;
        if (loadA !== loadB) return loadA - loadB;
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.name.localeCompare(b.name);
      });

      const chosen = pool[0];
      chosen.load += 1;
      chosen.status = 'busy';
      chosen.currentTask = task.id;

      this.taskAssignments.set(task.id, {
        agent: chosen.name,
        status: 'assigned',
        startTime: Date.now(),
        task
      });

      assignments.push({
        taskId: task.id,
        agent: chosen.name,
        provider: chosen.provider,
        model: chosen.model
      });
    }

    return { assignments, unassigned };
  }

  release(taskId, success = true) {
    const assignment = this.taskAssignments.get(taskId);
    if (!assignment) return;

    const agent = this.agents.get(assignment.agent);
    if (agent) {
      if (agent.load > 0) agent.load -= 1;
      if (agent.load === 0) agent.status = 'idle';
      agent.currentTask = null;
      if (success) agent.completedTasks += 1;
      else agent.failedTasks += 1;
    }

    this.taskAssignments.set(taskId, { ...assignment, status: success ? 'completed' : 'failed', endTime: Date.now() });
    this._releaseFileLocks(assignment.agent);
  }

  acquireFileLock(filePath, agentName, taskId) {
    const existing = this.fileLocks.get(filePath);
    if (existing && existing.agent !== agentName) {
      return { acquired: false, reason: `Arquivo bloqueado por ${existing.agent} (task: ${existing.taskId})` };
    }
    this.fileLocks.set(filePath, { agent: agentName, taskId, timestamp: Date.now() });
    return { acquired: true };
  }

  releaseFileLock(filePath, agentName) {
    const existing = this.fileLocks.get(filePath);
    if (existing && existing.agent === agentName) {
      this.fileLocks.delete(filePath);
      return { released: true };
    }
    return { released: false, reason: 'Lock não pertence ao agente' };
  }

  _releaseFileLocks(agentName) {
    for (const [filePath, lock] of this.fileLocks.entries()) {
      if (lock.agent === agentName) {
        this.fileLocks.delete(filePath);
      }
    }
  }

  getFileLock(filePath) {
    return this.fileLocks.get(filePath) || null;
  }

  setSharedContext(key, value, agentName) {
    const existing = this.sharedContext.get(key);
    const version = (existing?.version || 0) + 1;
    this.sharedContext.set(key, {
      value,
      version,
      updatedBy: agentName,
      timestamp: Date.now(),
      previousValue: existing?.value
    });
    this._logCommunication('context_update', { key, version, agent: agentName });
    return { version };
  }

  getSharedContext(key, minVersion = 0) {
    const ctx = this.sharedContext.get(key);
    if (!ctx) return null;
    if (ctx.version < minVersion) return null;
    return ctx;
  }

  getAllSharedContext() {
    return Object.fromEntries(this.sharedContext);
  }

  async sendMessage(fromAgent, toAgent, message, type = 'task_update') {
    const targetAgent = this.agents.get(toAgent);
    if (!targetAgent) {
      return { delivered: false, reason: `Agente ${toAgent} não encontrado` };
    }

    const msg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      from: fromAgent,
      to: toAgent,
      type,
      payload: message,
      timestamp: Date.now(),
      status: 'delivered'
    };

    this._logCommunication('message', msg);
    eventBus.emitEvent('agent:message', msg);
    return { delivered: true, messageId: msg.id };
  }

  async broadcastMessage(fromAgent, message, type = 'broadcast', excludeAgents = []) {
    const results = [];
    for (const agent of this.agents.values()) {
      if (excludeAgents.includes(agent.name) || agent.name === fromAgent) continue;
      const result = await this.sendMessage(fromAgent, agent.name, message, type);
      results.push({ agent: agent.name, ...result });
    }
    return results;
  }

  _logCommunication(type, data) {
    this.communicationLog.push({ type, data, timestamp: Date.now() });
    if (this.communicationLog.length > this.maxCommunicationLogSize) {
      this.communicationLog.shift();
    }
  }

  getCommunicationLog(limit = 50) {
    return this.communicationLog.slice(-limit);
  }

  getAgentStatus(agentName) {
    return this.agents.get(agentName) || null;
  }

  getAllAgentStatuses() {
    return [...this.agents.values()].map(a => ({
      name: a.name,
      provider: a.provider,
      model: a.model,
      skills: [...a.skills],
      capacity: a.capacity,
      priority: a.priority,
      configured: a.configured,
      load: a.load,
      status: a.status,
      currentTask: a.currentTask,
      completedTasks: a.completedTasks,
      failedTasks: a.failedTasks
    }));
  }

  getPoolStats() {
    const agents = [...this.agents.values()];
    return {
      totalAgents: agents.length,
      configuredAgents: agents.filter(a => a.configured).length,
      busyAgents: agents.filter(a => a.status === 'busy').length,
      idleAgents: agents.filter(a => a.status === 'idle').length,
      totalLoad: agents.reduce((sum, a) => sum + a.load, 0),
      totalCapacity: agents.reduce((sum, a) => sum + a.capacity, 0),
      fileLocksActive: this.fileLocks.size,
      sharedContextKeys: this.sharedContext.size,
      activeTasks: this.taskAssignments.size
    };
  }

  async crossReview({ producer, reviewer, content, reviewFn, fixFn = null, maxRounds = 2, context = {} } = {}) {
    if (!producer || !reviewer || producer === reviewer) {
      throw new Error('Revisão cruzada exige produtor e revisor diferentes.');
    }
    if (typeof reviewFn !== 'function') throw new Error('crossReview requer reviewFn.');

    const producerAgent = this.agents.get(producer);
    const reviewerAgent = this.agents.get(reviewer);
    if (!producerAgent || !reviewerAgent) {
      throw new Error('Produtor ou revisor não registrado no pool.');
    }

    const rounds = Math.max(1, Number(maxRounds) || 1);
    const history = [];
    let current = content;

    for (let round = 1; round <= rounds; round++) {
      this._logCommunication('review_start', { producer, reviewer, round });

      const verdict = await reviewFn({ producer, reviewer, content: current, round, context });
      history.push({
        round,
        approved: Boolean(verdict?.approved),
        feedback: verdict?.feedback || '',
        reviewer
      });

      if (verdict?.approved) {
        this._logCommunication('review_approved', { producer, reviewer, round, rounds });
        return { approved: true, rounds: round, content: current, history };
      }

      if (!fixFn || round === rounds) break;

      this._logCommunication('fix_attempt', { producer, reviewer, round });
      current = await fixFn({
        content: current,
        feedback: verdict?.feedback || '',
        round,
        context
      });
    }

    this._logCommunication('review_rejected', { producer, reviewer, rounds: history.length });
    return {
      approved: false,
      rounds: history.length,
      content: current,
      history,
      feedback: history[history.length - 1]?.feedback || ''
    };
  }

  async coordinateParallelTasks(taskGroups, context = {}) {
    const results = [];
    for (const group of taskGroups) {
      const groupResults = await Promise.all(
        group.map(async (task) => {
          const assignment = this.taskAssignments.get(task.id);
          if (!assignment) return { taskId: task.id, status: 'unassigned' };

          this._logCommunication('task_start', { taskId: task.id, agent: assignment.agent });
          return { taskId: task.id, agent: assignment.agent, status: 'running' };
        })
      );
      results.push(...groupResults);
    }
    return results;
  }

  clearCompletedTasks() {
    for (const [taskId, assignment] of this.taskAssignments.entries()) {
      if (assignment.status === 'completed' || assignment.status === 'failed') {
        this.taskAssignments.delete(taskId);
      }
    }
  }
}

export const enhancedAgentPool = new EnhancedAgentPool();
export default EnhancedAgentPool;