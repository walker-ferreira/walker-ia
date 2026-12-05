/**
 * Session Recovery (Fase 8.1+)
 *
 * Persiste e recupera o estado da sessão do Walker (conversas, tarefas
 * interrompidas, última branch/modelo). Permite reabrir a plataforma
 * sem perder contexto após fechar o Kilo.
 * 
 * Melhorias:
 * - Escrita atômica via arquivo temporário + rename
 * - Versionamento de schema
 * - Múltiplos checkpoints por sessão
 * - Recuperação seletiva de estado
 * - Validação de integridade
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const SESSION_PATH = path.join(DATA_DIR, 'walker_session.json');
const SESSION_BACKUP_DIR = path.join(DATA_DIR, 'session_backups');
const MAX_BACKUPS = 10;
const SCHEMA_VERSION = 2;

function ensureDir() { 
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(SESSION_BACKUP_DIR, { recursive: true });
}

function atomicWrite(filePath, data) {
  const tempPath = filePath + '.tmp.' + Date.now() + '.' + Math.random().toString(36).slice(2, 8);
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, filePath);
}

function computeChecksum(data) {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
}

export function saveSession(state = {}) {
  try {
    ensureDir();
    
    // Create backup of current session if exists
    if (fs.existsSync(SESSION_PATH)) {
      const backupName = `walker_session_${Date.now()}.json`;
      const backupPath = path.join(SESSION_BACKUP_DIR, backupName);
      fs.copyFileSync(SESSION_PATH, backupPath);
      
      // Cleanup old backups
      const backups = fs.readdirSync(SESSION_BACKUP_DIR)
        .filter(f => f.startsWith('walker_session_') && f.endsWith('.json'))
        .sort()
        .reverse();
      
      if (backups.length > MAX_BACKUPS) {
        for (const oldBackup of backups.slice(MAX_BACKUPS)) {
          fs.unlinkSync(path.join(SESSION_BACKUP_DIR, oldBackup));
        }
      }
    }
    
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      pid: process.pid,
      checksum: null, // will be computed after
      ...state
    };
    
    // Compute checksum of the payload (excluding checksum field)
    const { checksum, ...payloadForChecksum } = payload;
    payload.checksum = computeChecksum(payloadForChecksum);
    
    atomicWrite(SESSION_PATH, payload);
    return { ok: true, path: SESSION_PATH, checksum: payload.checksum };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function loadSession() {
  try {
    if (!fs.existsSync(SESSION_PATH)) return { ok: false, reason: 'sem sessao salva' };
    const data = JSON.parse(fs.readFileSync(SESSION_PATH, 'utf-8'));
    
    // Validate schema version
    if (data.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, reason: `versão de schema incompatível: ${data.schemaVersion} (esperado ${SCHEMA_VERSION})`, data };
    }
    
    // Validate checksum
    const { checksum, ...dataForChecksum } = data;
    const computedChecksum = computeChecksum(dataForChecksum);
    if (checksum !== computedChecksum) {
      return { ok: false, reason: 'checksum inválido - sessão corrompida', data };
    }
    
    return { ok: true, session: data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function clearSession() {
  try {
    if (fs.existsSync(SESSION_PATH)) fs.unlinkSync(SESSION_PATH);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/** Lista sessões disponíveis (data/walker_session*.json). */
export function listSessions() {
  try {
    if (!fs.existsSync(DATA_DIR)) return [];
    const files = fs.readdirSync(DATA_DIR)
      .filter(f => f.startsWith('walker_session') && f.endsWith('.json'))
      .map(f => ({ file: f, path: path.join(DATA_DIR, f) }));
    
    // Add backups
    if (fs.existsSync(SESSION_BACKUP_DIR)) {
      const backups = fs.readdirSync(SESSION_BACKUP_DIR)
        .filter(f => f.startsWith('walker_session_') && f.endsWith('.json'))
        .map(f => ({ file: f, path: path.join(SESSION_BACKUP_DIR, f), isBackup: true }));
      return [...files, ...backups];
    }
    return files;
  } catch { return []; }
}

/** Recupera uma sessão de backup específica. */
export function restoreFromBackup(backupFile) {
  try {
    const backupPath = path.join(SESSION_BACKUP_DIR, backupFile);
    if (!fs.existsSync(backupPath)) return { ok: false, reason: 'backup não encontrado' };
    
    const data = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));
    atomicWrite(SESSION_PATH, data);
    return { ok: true, restored: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/** Obtém estatísticas da sessão atual. */
export function getSessionStats() {
  try {
    if (!fs.existsSync(SESSION_PATH)) return { exists: false };
    const stat = fs.statSync(SESSION_PATH);
    const data = JSON.parse(fs.readFileSync(SESSION_PATH, 'utf-8'));
    return {
      exists: true,
      size: stat.size,
      modifiedAt: stat.mtime,
      savedAt: data.savedAt,
      schemaVersion: data.schemaVersion,
      hasChecksum: !!data.checksum,
      keys: Object.keys(data).filter(k => !['schemaVersion', 'savedAt', 'pid', 'checksum'].includes(k))
    };
  } catch (err) {
    return { exists: false, error: err.message };
  }
}

export default { saveSession, loadSession, clearSession, listSessions, restoreFromBackup, getSessionStats };