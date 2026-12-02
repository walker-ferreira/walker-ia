import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_PATH = path.join(__dirname, '..', '.env');

/**
 * Carrega o arquivo .env para process.env antes da construção dos conectores.
 * Deve ser importado antes de qualquer módulo que leia process.env no topo.
 * Não sobrescreve variáveis já definidas no ambiente (shell tem precedência).
 */
export function loadEnvFile(envPath = ENV_PATH) {
  if (!fs.existsSync(envPath)) return { loaded: false, path: envPath };
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  const applied = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (!key || !val) continue;
    if (process.env[key] === undefined) {
      process.env[key] = val;
      applied.push(key);
    }
  }
  return { loaded: true, path: envPath, applied };
}

// Auto-load quando importado como efeito colateral (primeira importação).
loadEnvFile();
export default loadEnvFile;
