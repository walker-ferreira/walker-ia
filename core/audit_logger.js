import fs from 'node:fs';
import path from 'node:path';
import { resolveWorkspaceRoot } from './workspace.js';

/**
 * Logger de auditoria estruturado (Fase 4.4).
 *
 * Cada entrada é um JSON com correlation ID, timestamp, agente, ação,
 * resultado e detalhes. Permite rastrear uma execução ponta a ponta
 * sem depender de logs de console dispersos.
 */

const AUDIT_DIR = () => path.join(resolveWorkspaceRoot(), 'data', 'audit');
const AUDIT_FILE = () => path.join(AUDIT_DIR(), `audit_${new Date().toISOString().slice(0, 10)}.jsonl`);
const MAX_LOG_AGE_DAYS = 30;
const MAX_LOG_SIZE_MB = 50;

/** Remove logs com mais de MAX_LOG_AGE_DAYS dias ou arquivos > MAX_LOG_SIZE_MB. */
function rotateLogs() {
  try {
    const dir = AUDIT_DIR();
    if (!fs.existsSync(dir)) return;
    const now = Date.now();
    const maxAge = MAX_LOG_AGE_DAYS * 24 * 60 * 60 * 1000;
    const maxSize = MAX_LOG_SIZE_MB * 1024 * 1024;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.jsonl')) continue;
      const fp = path.join(dir, file);
      try {
        const stat = fs.statSync(fp);
        if (now - stat.mtimeMs > maxAge || stat.size > maxSize) {
          fs.unlinkSync(fp);
        }
      } catch {}
    }
  } catch {}
}

function ensureDir() {
  const dir = AUDIT_DIR();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export class AuditLogger {
  constructor() {
    this.correlationId = null;
  }

  /** Inicia uma nova correlação para uma execução/pipeline. */
  startCorrelation(taskId) {
    this.correlationId = taskId || `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return this.correlationId;
  }

  getCorrelationId() {
    return this.correlationId;
  }

  /**
   * Registra uma entrada de auditoria.
   * @param {string} agent - Nome do agente/modulo
   * @param {string} action - Acao realizada (ex.: 'push', 'test', 'fix')
   * @param {string} result - 'success' | 'failure' | 'blocked' | 'info'
   * @param {object} details - Detalhes adicionais (sem credenciais)
   */
  log(agent, action, result = 'info', details = {}) {
    try {
      ensureDir();
      rotateLogs();
      const entry = {
        correlationId: this.correlationId,
        timestamp: new Date().toISOString(),
        agent,
        action,
        result,
        details: this._redact(details)
      };
      fs.appendFileSync(AUDIT_FILE(), JSON.stringify(entry) + '\n', 'utf-8');
    } catch {
      // Falha de auditoria nunca deve quebrar o pipeline
    }
  }

  /** Remove campos sensiveis antes de persistir. */
  _redact(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const BLOCKED_KEYS = /token|key|secret|password|credential|apiKey/i;
    const out = Array.isArray(obj) ? [] : {};
    for (const [k, v] of Object.entries(obj)) {
      if (BLOCKED_KEYS.test(k)) {
        out[k] = '[REDACTED]';
      } else if (v && typeof v === 'object') {
        out[k] = this._redact(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  /** Retorna as N ultimas entradas de auditoria. */
  readRecent(limit = 50) {
    try {
      const file = AUDIT_FILE();
      if (!fs.existsSync(file)) return [];
      const lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
      return lines.slice(-limit).map(l => {
        try { return JSON.parse(l); } catch { return null; }
      }).filter(Boolean);
    } catch {
      return [];
    }
  }
}

export const auditLogger = new AuditLogger();
export default auditLogger;