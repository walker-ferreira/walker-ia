import { eventBus } from '../core/events.js';

export class BaseAgent {
  constructor(name, role) {
    this.name = name;
    this.role = role;
    this.status = 'idle'; // 'idle', 'working', 'done', 'error'
    this.lastResult = null;
  }

  setStatus(status, details = {}) {
    this.status = status;
    eventBus.emitEvent('agent:status_changed', {
      agent: this.name,
      role: this.role,
      status,
      details,
      timestamp: new Date().toISOString()
    });
  }

  async run(taskName, taskFn, context) {
    this.setStatus('working', { taskName });
    eventBus.emitEvent('agent:task_started', { agent: this.name, taskName });

    try {
      const result = await taskFn(context);
      this.lastResult = result;
      this.setStatus('done', { taskName, resultSummary: result?.summary || 'Concluído' });
      eventBus.emitEvent('agent:task_completed', { agent: this.name, taskName, result });
      return result;
    } catch (error) {
      this.setStatus('error', { taskName, error: error.message });
      eventBus.emitEvent('agent:task_failed', { agent: this.name, taskName, error: error.message });
      throw error;
    }
  }
}
