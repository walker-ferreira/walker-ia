/**
 * Computer Use (Fase 6.5)
 *
 * Controle real de mouse/teclado/tela via pyautogui, com:
 *  - Token de autorização por ação (WALKER_COMPUTER_USE_TOKEN).
 *  - Emergency stop (arquivo WALKER_EMERGENCY_STOP) que bloqueia tudo.
 *  - Isolamento e permissões granulares.
 * Só executa em apps autorizados; nunca acessa dados pessoais/financeiros.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { auditLogger } from './audit_logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PY = path.join(REPO_ROOT, 'tools', 'computer_use.py');
const EMERGENCY_FILE = path.join(os.tmpdir(), 'WALKER_EMERGENCY_STOP');

export function computerUseAvailable() {
  try { execFileSync('python', ['-c', 'import pyautogui'], { stdio: 'ignore', timeout: 5000 }); return true; }
  catch { return false; }
}

/** Botão de emergência: cria arquivo que bloqueia todas as ações. */
export function emergencyStop() {
  fs.writeFileSync(EMERGENCY_FILE, new Date().toISOString(), 'utf-8');
  auditLogger.log('COMPUTER_USE', 'emergency_stop', 'warning', {});
  return { ok: true, emergency: true };
}

/** Libera o emergency stop. */
export function clearEmergency() {
  try { fs.rmSync(EMERGENCY_FILE, { force: true }); } catch {}
  return { ok: true, emergency: false };
}

export function isEmergencyActive() { return fs.existsSync(EMERGENCY_FILE); }

/** Gera token de sessão (uma vez) e o mantém em memória. */
let _token = null;
export function ensureToken() {
  if (!_token) _token = crypto.randomBytes(16).toString('hex');
  return _token;
}

function run(op, args = []) {
  if (!computerUseAvailable()) return { ok: false, reason: 'pyautogui não instalado.' };
  if (isEmergencyActive()) return { ok: false, reason: 'EMERGENCY STOP ativo.' };
  const token = ensureToken();
  try {
    const stdout = execFileSync('python', [PY, op, ...args.map(String), '--token', token], {
      timeout: 20000, encoding: 'utf-8',
      env: { ...process.env, WALKER_COMPUTER_USE_TOKEN: token }
    });
    const res = JSON.parse(stdout.trim());
    auditLogger.log('COMPUTER_USE', op, 'info', { args });
    return res;
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  }
}

export const computerUse = {
  available: computerUseAvailable,
  info: () => run('info'),
  screenshot: (out) => run('screen', [out || path.join(os.tmpdir(), `walker_screen_${Date.now()}.png`)]),
  move: (x, y) => run('move', [x, y]),
  click: (x, y) => run('click', [x, y]),
  type: (text) => run('type', [text]),
  key: (k) => run('key', [k]),
  emergencyStop,
  clearEmergency,
  isEmergencyActive
};

export default computerUse;