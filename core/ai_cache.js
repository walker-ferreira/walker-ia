/**
 * AI Response Cache (Fase 4.6)
 *
 * Cache seguro de respostas de IA com invalidação por contexto.
 * Reduz custo e latência em comandos repetidos. Nunca armazena
 * credenciais. Chave = hash(prompt + systemPrompt + model + mode).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { resolveWorkspaceRoot } from './workspace.js';
import { auditLogger } from './audit_logger.js';

const CACHE_FILE = () => path.join(resolveWorkspaceRoot(), 'data', 'ai_cache.json');
const MAX_CACHE_ENTRIES = 200;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

function cacheKey(prompt, systemPrompt, model, mode) {
  const raw = `${model}|${mode}|${systemPrompt}|${prompt}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

export class AiResponseCache {
  constructor() {
    this.data = {};
    this._load();
  }

  _load() {
    try {
      const f = CACHE_FILE();
      if (fs.existsSync(f)) this.data = JSON.parse(fs.readFileSync(f, 'utf-8'));
    } catch {}
  }

  _save() {
    try {
      const f = CACHE_FILE();
      fs.mkdirSync(path.dirname(f), { recursive: true });
      // Limpa expirados e limita tamanho
      const now = Date.now();
      const entries = Object.entries(this.data)
        .filter(([, v]) => now - v.ts < CACHE_TTL_MS)
        .sort((a, b) => b[1].ts - a[1].ts)
        .slice(0, MAX_CACHE_ENTRIES);
      this.data = Object.fromEntries(entries);
      fs.writeFileSync(f, JSON.stringify(this.data), 'utf-8');
    } catch {}
  }

  get(prompt, systemPrompt, model, mode) {
    const key = cacheKey(prompt, systemPrompt, model, mode);
    const entry = this.data[key];
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      delete this.data[key];
      return null;
    }
    auditLogger.log('AI_CACHE', 'hit', 'info', { key });
    return entry.value;
  }

  set(prompt, systemPrompt, model, mode, value) {
    const key = cacheKey(prompt, systemPrompt, model, mode);
    this.data[key] = { value, ts: Date.now() };
    this._save();
    auditLogger.log('AI_CACHE', 'store', 'info', { key });
  }

  /** Invalida cache por prefixo de contexto (ex.: mudança de projeto). */
  invalidate() {
    this.data = {};
    this._save();
    auditLogger.log('AI_CACHE', 'invalidate', 'info', {});
  }

  size() {
    return Object.keys(this.data).length;
  }
}

export const aiCache = new AiResponseCache();
export default aiCache;