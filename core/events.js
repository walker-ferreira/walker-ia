import { EventEmitter } from 'node:events';

class NexusEventBus extends EventEmitter {
  constructor() {
    super();
    this.history = [];
    this.maxHistory = 1000;
  }

  emitEvent(type, data = {}) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      timestamp: new Date().toISOString(),
      type,
      data
    };
    this.history.push(event);
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }
    this.emit(type, event);
    this.emit('*', event);
    return event;
  }

  getRecentEvents(limit = 100) {
    return this.history.slice(-limit);
  }

  clear() {
    this.history = [];
  }
}

export const eventBus = new NexusEventBus();
