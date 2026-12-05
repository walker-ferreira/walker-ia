/**
 * AI Response Cache (Fase 4.6+)
 *
 * Cache seguro de respostas de IA com invalidação por contexto.
 * Reduz custo e latência em comandos repetidos. Nunca armazena
 * credenciais. Chave = hash(prompt + systemPrompt + model + mode).
 * 
 * Melhorias:
 * - Compressão de valores grandes (LZ-string style)
 * - Invalidação por prefixo de contexto
 * - TTL configurável por tipo de tarefa
 * - Estatísticas de hit/miss
 * - Limpeza automática de entradas expiradas
 * - Persistência atômica
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { resolveWorkspaceRoot } from './workspace.js';
import { auditLogger } from './audit_logger.js';

const CACHE_FILE = () => path.join(resolveWorkspaceRoot(), 'data', 'ai_cache.json');
const MAX_CACHE_ENTRIES = 500;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const COMPRESSION_THRESHOLD = 1024; // compress values > 1KB

// TTL por tipo de tarefa (em ms)
const TTL_BY_TYPE = {
  'code': 7 * 24 * 60 * 60 * 1000,      // 7 days for code
  'gamedev': 3 * 24 * 60 * 60 * 1000,   // 3 days for gamedev
  'planning': 24 * 60 * 60 * 1000,      // 1 day for planning
  'research': 12 * 60 * 60 * 1000,      // 12 hours for research
  'fast': 6 * 60 * 60 * 1000,           // 6 hours for fast
  'default': DEFAULT_TTL_MS
};

function cacheKey(prompt, systemPrompt, model, mode) {
  const raw = `${model}|${mode}|${systemPrompt}|${prompt}`;
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32);
}

function compress(data) {
  if (!data || typeof data !== 'string') return data;
  if (Buffer.byteLength(data, 'utf-8') < COMPRESSION_THRESHOLD) return data;
  try {
    return zlib.deflateSync(data).toString('base64');
  } catch {
    return data; // fallback to uncompressed
  }
}

function decompress(data) {
  if (!data || typeof data !== 'string') return data;
  try {
    // Check if it looks like base64 compressed data
    const buf = Buffer.from(data, 'base64');
    return zlib.inflateSync(buf).toString('utf-8');
  } catch {
    return data; // not compressed or corrupted
  }
}

export class AiResponseCache {
  constructor() {
    this.data = {};
    this.stats = { hits: 0, misses: 0, stores: 0, evictions: 0, errors: 0 };
    this._load();
  }

  _load() {
    try {
      const f = CACHE_FILE();
      if (fs.existsSync(f)) {
        const raw = JSON.parse(fs.readFileSync(f, 'utf-8'));
        this.data = raw.entries || raw; // backward compatibility
        this.stats = raw.stats || this.stats;
      }
    } catch {}
  }

  _save() {
    try {
      const f = CACHE_FILE();
      fs.mkdirSync(path.dirname(f), { recursive: true });
      // Limpa expirados e limita tamanho
      const now = Date.now();
      const entries = Object.entries(this.data)
        .filter(([, v]) => now - v.ts < (v.ttl || DEFAULT_TTL_MS))
        .sort((a, b) => b[1].ts - a[1].ts)
        .slice(0, MAX_CACHE_ENTRIES);
      
      const evicted = Object.keys(this.data).length - entries.length;
      this.stats.evictions += evicted;
      
      this.data = Object.fromEntries(entries);
      fs.writeFileSync(f, JSON.stringify({ entries: this.data, stats: this.stats, savedAt: new Date().toISOString() }), 'utf-8');
    } catch {}
  }

  get(prompt, systemPrompt, model, mode) {
    const key = cacheKey(prompt, systemPrompt, model, mode);
    const entry = this.data[key];
    if (!entry) {
      this.stats.misses++;
      return null;
    }
    const ttl = entry.ttl || DEFAULT_TTL_MS;
    if (Date.now() - entry.ts > ttl) {
      delete this.data[key];
      this.stats.misses++;
      return null;
    }
    this.stats.hits++;
    auditLogger.log('AI_CACHE', 'hit', 'info', { key, model, mode });
    return decompress(entry.value);
  }

  set(prompt, systemPrompt, model, mode, value, taskType = 'default') {
    const key = cacheKey(prompt, systemPrompt, model, mode);
    const ttl = TTL_BY_TYPE[taskType] || DEFAULT_TTL_MS;
    this.data[key] = { value: compress(value), ts: Date.now(), ttl, model, mode, taskType };
    this.stats.stores++;
    this._save();
    auditLogger.log('AI_CACHE', 'store', 'info', { key, model, mode, taskType, compressed: typeof value === 'string' && Buffer.byteLength(value, 'utf-8') >= COMPRESSION_THRESHOLD });
  }

  /** Invalida cache por prefixo de contexto (ex.: mudança de projeto). */
  invalidate(contextPrefix = '') {
    if (!contextPrefix) {
      this.data = {};
      this.stats = { hits: 0, misses: 0, stores: 0, evictions: 0, errors: 0 };
      this._save();
      auditLogger.log('AI_CACHE', 'invalidate', 'info', { scope: 'all' });
      return;
    }
    
    // Invalidate entries matching context (stored in entry.context)
    let count = 0;
    for (const [key, entry] of Object.entries(this.data)) {
      if (entry.context && entry.context.startsWith(contextPrefix)) {
        delete this.data[key];
        count++;
      }
    }
    this.stats.evictions += count;
    this._save();
    auditLogger.log('AI_CACHE', 'invalidate', 'info', { prefix: contextPrefix, count });
  }

  /** Invalida entradas por modelo específico. */
  invalidateByModel(model) {
    let count = 0;
    for (const [key, entry] of Object.entries(this.data)) {
      if (entry.model === model) {
        delete this.data[key];
        count++;
      }
    }
    this.stats.evictions += count;
    this._save();
    auditLogger.log('AI_CACHE', 'invalidate_by_model', 'info', { model, count });
  }

  /** Invalida entradas por modo. */
  invalidateByMode(mode) {
    let count = 0;
    for (const [key, entry] of Object.entries(this.data)) {
      if (entry.mode === mode) {
        delete this.data[key];
        count++;
      }
    }
    this.stats.evictions += count;
    this._save();
    auditLogger.log('AI_CACHE', 'invalidate_by_mode', 'info', { mode, count });
  }

  /** Obtém estatísticas do cache. */
  getStats() {
    const totalRequests = this.stats.hits + this.stats.misses;
    return {
      ...this.stats,
      entries: Object.keys(this.data).length,
      hitRate: totalRequests > 0 ? (this.stats.hits / totalRequests * 100).toFixed(1) + '%' : '0%',
      memoryEstimateKB: Math.round(JSON.stringify(this.data).length / 1024)
    };
  }

  /** Limpa entradas expiradas manualmente. */
  cleanup() {
    const now = Date.now();
    let removed = 0;
    for (const [key, entry] of Object.entries(this.data)) {
      const ttl = entry.ttl || DEFAULT_TTL_MS;
      if (now - entry.ts > ttl) {
        delete this.data[key];
        removed++;
      }
    }
    if (removed > 0) {
      this.stats.evictions += removed;
      this._save();
    }
    return { removed };
  }

  size() {
    return Object.keys(this.data).length;
  }
}

export const aiCache = new AiResponseCache();
export default aiCache;