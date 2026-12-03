/**
 * Session Recovery (Fase 8.1)
 *
 * Persiste e recupera o estado da sessao do Walker (conversas, tarefas
 * interrompidas, ultima branch/modelo). Permite reabrir a plataforma
 * sem perder contexto apos fechar o Kilo.
 */
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const SESSION_PATH = path.join(DATA_DIR, 'walker_session.json');

function ensureDir() { fs.mkdirSync(DATA_DIR, { recursive: true }); }

export function saveSession(state = {}) {
  try {
    ensureDir();
    const payload = {
      savedAt: new Date().toISOString(),
      pid: process.pid,
      ...state
    };
    fs.writeFileSync(SESSION_PATH, JSON.stringify(payload, null, 2));
    return { ok: true, path: SESSION_PATH };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export function loadSession() {
  try {
    if (!fs.existsSync(SESSION_PATH)) return { ok: false, reason: 'sem sessao salva' };
    const data = JSON.parse(fs.readFileSync(SESSION_PATH, 'utf-8'));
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

/** Lista sessoes disponiveis (data/walker_session*.json). */
export function listSessions() {
  try {
    if (!fs.existsSync(DATA_DIR)) return [];
    return fs.readdirSync(DATA_DIR)
      .filter(f => f.startsWith('walker_session') && f.endsWith('.json'))
      .map(f => ({ file: f, path: path.join(DATA_DIR, f) }));
  } catch { return []; }
}

export default { saveSession, loadSession, clearSession, listSessions };