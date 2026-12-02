import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const TOKEN_PATH = path.join(DATA_DIR, '.walker_token');

let cachedToken = null;

/**
 * Token de acesso local da Central de Controle.
 * Ordem de resolução: variável de ambiente WALKER_AUTH_TOKEN > data/.walker_token > token novo.
 * O token nunca é escrito no .env nem impresso no console.
 */
export function getAuthToken() {
  if (cachedToken) return cachedToken;

  const fromEnv = String(process.env.WALKER_AUTH_TOKEN || '').trim();
  if (fromEnv) {
    cachedToken = fromEnv;
    return cachedToken;
  }

  try {
    if (fs.existsSync(TOKEN_PATH)) {
      const saved = fs.readFileSync(TOKEN_PATH, 'utf-8').trim();
      if (saved) {
        cachedToken = saved;
        return cachedToken;
      }
    }
  } catch {
    // Se não for possível ler, gera um novo token abaixo.
  }

  const token = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_PATH, `${token}\n`, { encoding: 'utf-8', mode: 0o600 });
  cachedToken = token;
  return cachedToken;
}

export function getTokenPath() {
  return TOKEN_PATH;
}

/**
 * Aceita o token pelo header X-Walker-Token (requisições normais)
 * ou pelo query param ?token= (EventSource/SSE, que não suporta headers).
 */
export function isAuthorizedRequest(req, parsedUrl = null) {
  const provided = String(
    req.headers['x-walker-token'] ||
    parsedUrl?.searchParams?.get('token') ||
    ''
  );
  const expected = getAuthToken();
  if (!provided || provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
}

/**
 * Bloqueia DNS rebinding / acesso por host não local.
 * Hosts extras podem ser liberados via WALKER_ALLOWED_HOSTS (separados por vírgula).
 */
export function isAllowedHost(hostHeader) {
  if (!hostHeader) return false;

  let host = String(hostHeader).trim().toLowerCase();
  const ipv6 = host.match(/^\[([^\]]+)\](?::\d+)?$/);
  host = ipv6 ? ipv6[1] : host.split(':')[0];

  const allowed = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);
  for (const extra of String(process.env.WALKER_ALLOWED_HOSTS || '').split(',')) {
    const value = extra.trim().toLowerCase();
    if (value) allowed.add(value);
  }
  return allowed.has(host);
}
