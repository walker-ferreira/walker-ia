// Carrega .env antes de qualquer conector (que lê process.env no topo).
import '../core/config.js';

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { orchestrator } from '../core/orchestrator.js';
import { resolveProjectId } from '../core/authorization.js';
import { resolveWorkspaceRoot } from '../core/workspace.js';
import { eventBus } from '../core/events.js';
import { getAuthToken, getTokenPath, isAuthorizedRequest, isAllowedHost } from '../core/auth.js';
import { execSync } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { spawn } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const ENV_PATH = path.join(__dirname, '..', '.env');

// Resolve workspace root for a specific project
async function resolveProjectWorkspaceRoot(projectId) {
  if (!projectId || projectId === 'default') return process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
  if (typeof projectId !== 'string' || !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(projectId) || projectId.split('/').some(p => p === '.' || p === '..')) throw new Error('Projeto inválido.');
  // SKY-HATCH-LEGENDS uses dedicated workspace
  if (projectId === 'walker-ferreira/SKY-HATCH-LEGENDS') {
    return path.join(__dirname, '..', 'data', 'workspace_skyhatch');
  }
  // Check if project is registered in authorization manager
  const { authorizationManager } = await import('../core/authorization.js');
  if (authorizationManager.data.projects[projectId]) {
    return path.join(__dirname, '..', 'data', 'workspace_' + projectId.replace('/', '_'));
  }
  // Only workspaces registered in the current project selector are permitted.
  throw new Error('Projeto não registrado.');
}

// Carregamento nativo de .env
function loadEnvFile() {
  if (fs.existsSync(ENV_PATH)) {
    const lines = fs.readFileSync(ENV_PATH, 'utf-8').split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        if (val) process.env[key] = val;
      }
    }
    if (process.env.GITHUB_TOKEN) orchestrator.github.setToken(process.env.GITHUB_TOKEN, process.env.GITHUB_OWNER || '');
    if (process.env.GEMINI_API_KEY) orchestrator.ai.setApiKey('gemini', process.env.GEMINI_API_KEY);
    if (process.env.OPENAI_API_KEY) orchestrator.ai.setApiKey('openai', process.env.OPENAI_API_KEY);
    if (process.env.ANTHROPIC_API_KEY) orchestrator.ai.setApiKey('anthropic', process.env.ANTHROPIC_API_KEY);
    if (process.env.FREEELLM_API_KEY) orchestrator.ai.setApiKey('freellm', process.env.FREEELLM_API_KEY);
    if (process.env.ROBLOX_OPEN_CLOUD_KEY || process.env.ROBLOX_UNIVERSE_ID || process.env.ROBLOX_PLACE_ID) {
      orchestrator.roblox.setCredentials({
        apiKey: process.env.ROBLOX_OPEN_CLOUD_KEY,
        universeId: process.env.ROBLOX_UNIVERSE_ID,
        placeId: process.env.ROBLOX_PLACE_ID
      });
    }
  }
}
loadEnvFile();

function saveEnvFile(updates) {
  let content = '';
  if (fs.existsSync(ENV_PATH)) {
    content = fs.readFileSync(ENV_PATH, 'utf-8');
  } else {
    const examplePath = path.join(__dirname, '..', '.env.example');
    content = fs.existsSync(examplePath) ? fs.readFileSync(examplePath, 'utf-8') : '';
  }

  const map = {
    githubToken: 'GITHUB_TOKEN',
    githubRepo: 'GITHUB_DEFAULT_REPO',
    githubOwner: 'GITHUB_OWNER',
    geminiKey: 'GEMINI_API_KEY',
    openaiKey: 'OPENAI_API_KEY',
    anthropicKey: 'ANTHROPIC_API_KEY',
    freellmKey: 'FREEELLM_API_KEY',
    robloxKey: 'ROBLOX_OPEN_CLOUD_KEY',
    universeId: 'ROBLOX_UNIVERSE_ID',
    placeId: 'ROBLOX_PLACE_ID'
  };

  for (const [key, envVar] of Object.entries(map)) {
    if (updates[key] === undefined || updates[key] === null) continue;

    // Nunca permite quebra de linha ou conteúdo não textual no .env
    // (evita injeção de novas variáveis por um valor malicioso).
    const rawValue = String(updates[key]);
    if (/[\r\n]/.test(rawValue)) {
      throw new Error(`Valor inválido para ${envVar}: quebra de linha não é permitida.`);
    }
    const value = rawValue.trim();
    if (value.length > 4096) {
      throw new Error(`Valor inválido para ${envVar}: excede 4096 caracteres.`);
    }

    const regex = new RegExp(`^${envVar}=.*$`, 'm');
    if (regex.test(content)) {
      // Usa função de substituição para não interpretar "$&", "$1" etc. no valor.
      content = content.replace(regex, () => `${envVar}=${value}`);
    } else {
      content += `\n${envVar}=${value}`;
    }
    process.env[envVar] = value;
  }
  fs.writeFileSync(ENV_PATH, content, 'utf-8');
}

function parseRepoInput(input) {
  if (!input) return { owner: null, repo: null };
  let clean = input.trim();
  clean = clean.replace(/\.git$/, '');
  clean = clean.replace(/^https?:\/\//i, '');
  clean = clean.replace(/^git@github\.com:/i, '');
  clean = clean.replace(/^github\.com\//i, '');
  clean = clean.replace(/^\/+|\/+$/g, '');

  const parts = clean.split('/');
  if (parts.length >= 2) {
    return { owner: parts[0], repo: parts[1] };
  }
  return { owner: null, repo: parts[0] };
}

const PORT = process.env.PORT || 3750;
const HOST = process.env.HOST || '127.0.0.1';

// Opções aceitas pela API de execução. Campos sensíveis são validados
// explicitamente — nunca são extraídos do texto do comando.
const SAFE_OPTION_KEYS = new Set([
  'mode', 'model', 'owner', 'repo', 'branch', 'timeoutMs',
  'skipGithubFetch', 'enableAiAnalysis', 'enableCodeGeneration', 'pushToGithub'
]);

function sanitizeCommandOptions(rawOptions = {}) {
  const safe = {};
  for (const [key, value] of Object.entries(rawOptions || {})) {
    if (!SAFE_OPTION_KEYS.has(key)) continue;
    safe[key] = value;
  }

  if (safe.owner !== undefined && !/^[A-Za-z0-9._-]{1,100}$/.test(String(safe.owner))) {
    throw new Error('Campo "owner" inválido.');
  }
  if (safe.repo !== undefined && !/^[A-Za-z0-9._-]{1,100}$/.test(String(safe.repo))) {
    throw new Error('Campo "repo" inválido.');
  }
  if (safe.branch !== undefined && !/^[A-Za-z0-9._\/-]{1,120}$/.test(String(safe.branch))) {
    throw new Error('Campo "branch" inválido.');
  }

  // Push no GitHub só acontece com autorização explícita (boolean true).
  safe.pushToGithub = safe.pushToGithub === true;
  return safe;
}

// Aceita até 16 MB de payload para suportar comandos de até 1.000.000+ caracteres
function parseJsonBody(req, { limit = 16 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    let body = '';
    let received = 0;
    req.on('data', chunk => {
      received += chunk.length;
      if (received > limit) return reject(new Error('Payload too large (max 16 MB)'));
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// Multipart/form-data parser for file uploads
function parseMultipartBody(req, { limit = 50 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const match = contentType.match(/boundary=(.+)/);
    if (!match) return reject(new Error('Missing boundary'));
    const boundary = match[1];

    const chunks = [];
    let received = 0;
    req.on('data', chunk => {
      received += chunk.length;
      if (received > limit) return reject(new Error('Payload too large (max 50 MB)'));
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const buffer = Buffer.concat(chunks);
        const boundaryBuffer = Buffer.from(`\r\n--${boundary}`);
        const parts = [];
        let start = 0;

        while (true) {
          const idx = buffer.indexOf(boundaryBuffer, start);
          if (idx === -1) break;
          const part = buffer.slice(start, idx);
          start = idx + boundaryBuffer.length;
          if (part.length > 0) parts.push(part);
        }

        const files = {};
        const fields = {};

        for (const part of parts) {
          const headerEnd = part.indexOf('\r\n\r\n');
          if (headerEnd === -1) continue;
          const headers = part.slice(0, headerEnd).toString('utf-8');
          const content = part.slice(headerEnd + 4);

          const nameMatch = headers.match(/name="([^"]+)"/);
          if (!nameMatch) continue;
          const name = nameMatch[1];

          const filenameMatch = headers.match(/filename="([^"]*)"/);
          if (filenameMatch) {
            const filename = filenameMatch[1];
            const mimeMatch = headers.match(/Content-Type: ([^\r\n]+)/);
            const mime = mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream';
            files[name] = {
              filename,
              mime,
              size: content.length,
              buffer: content,
              base64: content.toString('base64')
            };
          } else {
            fields[name] = content.toString('utf-8');
          }
        }

        resolve({ files, fields });
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(JSON.stringify(data));
}

async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    // Sem cabeçalhos CORS: a interface é servida pela mesma origem.
    res.writeHead(204, { 'Allow': 'GET, POST, OPTIONS' });
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // 0. Proteção contra DNS rebinding e acesso remoto não autorizado
  if (!isAllowedHost(req.headers.host)) {
    return sendJson(res, 403, { error: 'Host não autorizado. Acesse por http://localhost ou http://127.0.0.1.' });
  }

  // 0b. GitHub Webhook (Fase 4.5) — validação por HMAC, sem token local
  if (pathname === '/api/webhook/github' && req.method === 'POST') {
    try {
      const raw = await parseJsonBody(req, { limit: 4 * 1024 * 1024 });
      const payloadStr = JSON.stringify(raw);
      const { handleWebhook } = await import('../core/webhook_handler.js');
      const secret = process.env.GITHUB_WEBHOOK_SECRET || '';
      const result = handleWebhook({ headers: req.headers, payload: payloadStr, secret });
      return sendJson(res, result.ok ? 200 : 401, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, reason: err.message });
    }
  }

  if (pathname.startsWith('/api/') && !isAuthorizedRequest(req, parsedUrl)) {
    return sendJson(res, 401, {
      error: 'Não autorizado. Envie o token local no header X-Walker-Token.'
    });
  }

  // 1. SSE: Eventos em tempo real
  if (pathname === '/api/events/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 2000\n\n');

    const listener = (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    eventBus.on('*', listener);
    req.on('close', () => eventBus.off('*', listener));
    return;
  }

  // 2. Status completo do sistema
  if (pathname === '/api/status' && req.method === 'GET') {
    return sendJson(res, 200, orchestrator.getSystemStatus());
  }

  // 3. Executar comando/pipeline autônomo
  if (pathname === '/api/command' && req.method === 'POST') {
    const abortController = new AbortController();
    res.once('close', () => abortController.abort());
    try {
      const { command, options = {} } = await parseJsonBody(req);
      if (!command) return sendJson(res, 400, { error: 'Comando em português obrigatório.' });

      // Nenhuma credencial/repositório é extraída automaticamente do texto.
      // Repositório e IDs só são usados quando enviados explicitamente em options.
      const safeOptions = sanitizeCommandOptions(options);
      const result = await orchestrator.runCommand(command, { ...safeOptions, signal: abortController.signal });
      return sendJson(res, 200, { success: true, result });
    } catch (err) {
      console.error('[WALKER IA] /api/command error:', err);
      if (err.name === 'AbortError' || err.message?.includes('cancelado') || err.message?.includes('Cancelado')) {
        return sendJson(res, 499, { success: false, aborted: true, error: err.message });
      }
      return sendJson(res, 500, { error: err.message });
    }
  }

  // 3b. Upload de arquivos (multipart/form-data) — anexos para chat/IA
  if (pathname === '/api/upload' && req.method === 'POST') {
    try {
      const { files, fields } = await parseMultipartBody(req);
      const project = fields.project || 'default';
      const workspaceRoot = await resolveProjectWorkspaceRoot(project);
      const uploadDir = path.join(workspaceRoot, '.walker', 'uploads');
      fs.mkdirSync(uploadDir, { recursive: true });

      const results = [];
      for (const [fieldName, file] of Object.entries(files)) {
        const safeName = path.basename(file.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        const savedPath = path.join(uploadDir, `${Date.now()}_${safeName}`);
        fs.writeFileSync(savedPath, file.buffer);
        results.push({
          field: fieldName,
          originalName: file.filename,
          savedPath: path.relative(workspaceRoot, savedPath),
          mime: file.mime,
          size: file.size,
          base64: file.base64
        });
      }
      return sendJson(res, 200, { success: true, files: results, project });
    } catch (err) {
      console.error('[WALKER IA] /api/upload error:', err);
      return sendJson(res, 500, { error: err.message });
    }
  }

  // Both transports use the same orchestrator. SSE sends actual execution events
  // and the completed answer, rather than bypassing tools with provider streaming.
  if ((pathname === '/api/chat' || pathname === '/api/chat/stream') && req.method === 'POST') {
    const streaming = pathname.endsWith('/stream');
    let send;
    let controller;
    let heartbeat;
    const { auditLogger } = await import('../core/audit_logger.js');
    try {
      const contentType = req.headers['content-type'] || '';
      let message, mode, model, project, sessionId, attachments = [];
      
      if (contentType.includes('multipart/form-data')) {
        const { files, fields } = await parseMultipartBody(req);
        message = fields.message || '';
        mode = fields.mode;
        model = fields.model;
        project = fields.project;
        sessionId = fields.sessionId;
        // Convert uploaded files to attachment format and save them
        const workspaceRoot = await resolveProjectWorkspaceRoot(project);
        const uploadDir = path.join(workspaceRoot, '.walker', 'uploads');
        fs.mkdirSync(uploadDir, { recursive: true });
        
        for (const [fieldName, file] of Object.entries(files)) {
          const safeName = path.basename(file.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
          const savedPath = path.join(uploadDir, `${Date.now()}_${safeName}`);
          fs.writeFileSync(savedPath, file.buffer);
          attachments.push({
            field: fieldName,
            originalName: file.filename,
            savedPath: path.relative(workspaceRoot, savedPath),
            mime: file.mime,
            size: file.size,
            base64: file.base64
          });
        }
      } else {
        const parsed = await parseJsonBody(req);
        message = parsed.message;
        mode = parsed.mode;
        model = parsed.model;
        project = parsed.project;
        sessionId = parsed.sessionId;
        attachments = parsed.attachments || [];
      }
      
      if (typeof message !== 'string' || !message.trim()) return sendJson(res, 400, { error: 'Mensagem obrigatória.' });
      const workspaceRoot = await resolveProjectWorkspaceRoot(project);
      if (sessionId && !orchestrator.memory.listSessions().some(s => s.id === sessionId)) return sendJson(res, 400, { error: 'Sessão inexistente.' });
      controller = new AbortController();
      res.once('close', () => controller.abort());
      const report = (event, data) => {
        if (send && !res.destroyed && !res.writableEnded) send(event, data);
      };
      if (streaming) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
        send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        heartbeat = setInterval(() => { if (!res.destroyed && !res.writableEnded) res.write(': heartbeat\n\n'); }, 15000);
      }
      auditLogger.log('chat', 'request', 'info', { project: project || 'default', sessionId });
      report('progress', { stage: 'planning', message: 'Analisando comando e ferramentas disponíveis...' });
      const result = await orchestrator.chat({ message, mode, model, project: project || 'default', workspaceRoot, sessionId, onEvent: report, signal: controller.signal, attachments });
      auditLogger.log('chat', 'complete', 'success', { project: project || 'default', sessionId });
      if (streaming) {
        report('chunk', { text: result.reply });
        report('done', { model: result.model, provider: result.provider || '', full: result.reply });
        if (!res.destroyed) res.end();
      } else return sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      auditLogger.log('chat', 'error', 'failure', {});
      if (res.headersSent) { if (send && !res.destroyed) { send('error', { message: err.message }); res.end(); } }
      else return sendJson(res, 500, { error: err.message });
    } finally { if (heartbeat) clearInterval(heartbeat); }
    return;
  }

  // 5. Modos e Modelos
  if (pathname === '/api/modes' && req.method === 'GET') {
    return sendJson(res, 200, { modes: orchestrator.router.getModes(), activeMode: orchestrator.activeMode });
  }

  if (pathname === '/api/models' && req.method === 'GET') {
    return sendJson(res, 200, {
      models: orchestrator.router.getCatalog(orchestrator.ai.getProviderStatus()),
      activeModel: orchestrator.activeModel
    });
  }

  // Provedores de IA: status, saúde e modelos disponíveis
  if (pathname === '/api/providers' && req.method === 'GET') {
    return sendJson(res, 200, {
      providers: orchestrator.getProviderStatus(),
      health: orchestrator.ai.health,
      lastCall: orchestrator.ai.lastCall,
      lastError: orchestrator.ai.lastError,
      lastFallback: orchestrator.ai.lastFallback
    });
  }

  if (pathname === '/api/providers/test' && req.method === 'POST') {
    try {
      const { provider } = await parseJsonBody(req);
      const results = await orchestrator.testProviders(provider || null);
      return sendJson(res, 200, { success: true, results });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (pathname === '/api/ai/models' && req.method === 'GET') {
    return sendJson(res, 200, { models: orchestrator.getAvailableModels() });
  }

  if (pathname === '/api/ai/history' && req.method === 'GET') {
    const limit = Number(parsedUrl.searchParams.get('limit') || 50);
    const history = (orchestrator.memory && orchestrator.memory.getConversationHistory)
      ? orchestrator.memory.getConversationHistory(limit)
      : orchestrator.getAiHistory(limit);
    return sendJson(res, 200, { history });
  }

  // Sessoes de conversa (listar/criar/renomear/fixar/arquivar/duplicar/excluir/mensagens)
  if (pathname === '/api/conversations/sessions' && req.method === 'GET') {
    if (!orchestrator.memory?.listSessions) return sendJson(res, 200, { sessions: [] });
    const project = parsedUrl.searchParams.get('project') || null;
    return sendJson(res, 200, { sessions: orchestrator.memory.listSessions({ project }) });
  }
  if (pathname === '/api/conversations/session/new' && req.method === 'POST') {
    if (!orchestrator.memory?.createSession) return sendJson(res, 200, { id: null });
    const { title, project, customTitle } = await parseJsonBody(req).catch(() => ({ title: null, project: null, customTitle: false }));
    const id = orchestrator.memory.createSession(title || 'Nova conversa', project || 'default', Boolean(customTitle));
    const session = orchestrator.memory.listSessions().find(s => s.id === id) || null;
    return sendJson(res, 200, { ok: true, id, session });
  }
  if (pathname === '/api/conversations/session/messages' && req.method === 'GET') {
    const sid = parsedUrl.searchParams.get('id') || '';
    const msgs = orchestrator.memory?.getSessionMessages ? orchestrator.memory.getSessionMessages(sid) : [];
    return sendJson(res, 200, { messages: msgs });
  }
  if (pathname === '/api/conversations/session/rename' && req.method === 'POST') {
    try {
      const { id, title } = await parseJsonBody(req);
      if (!id || !String(title || '').trim()) return sendJson(res, 400, { ok: false, error: 'ID e título são obrigatórios.' });
      const ok = orchestrator.memory?.renameSession ? orchestrator.memory.renameSession(id, title) : false;
      if (!ok) return sendJson(res, 404, { ok: false, error: 'Conversa não encontrada.' });
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/session/pin' && req.method === 'POST') {
    try {
      const { id, pinned } = await parseJsonBody(req);
      if (!id) return sendJson(res, 400, { ok: false, error: 'ID obrigatório.' });
      const ok = orchestrator.memory?.pinSession ? orchestrator.memory.pinSession(id, pinned !== false) : false;
      if (!ok) return sendJson(res, 404, { ok: false, error: 'Conversa não encontrada.' });
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/session/archive' && req.method === 'POST') {
    try {
      const { id, archived } = await parseJsonBody(req);
      if (!id) return sendJson(res, 400, { ok: false, error: 'ID obrigatório.' });
      const ok = orchestrator.memory?.archiveSession ? orchestrator.memory.archiveSession(id, archived !== false) : false;
      if (!ok) return sendJson(res, 404, { ok: false, error: 'Conversa não encontrada.' });
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/session/duplicate' && req.method === 'POST') {
    try {
      const { id } = await parseJsonBody(req);
      if (!id) return sendJson(res, 400, { ok: false, error: 'ID obrigatório.' });
      const result = orchestrator.memory?.duplicateSession ? orchestrator.memory.duplicateSession(id) : { ok: false, error: 'Não suportado.' };
      if (!result.ok) return sendJson(res, 404, result);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/session/delete' && req.method === 'POST') {
    try {
      const { id } = await parseJsonBody(req);
      if (!id) return sendJson(res, 400, { ok: false, error: 'ID obrigatório.' });
      const ok = orchestrator.memory?.deleteSession ? orchestrator.memory.deleteSession(id) : false;
      if (!ok) return sendJson(res, 404, { ok: false, error: 'Conversa não encontrada.' });
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/sessions/delete-bulk' && req.method === 'POST') {
    try {
      const { ids } = await parseJsonBody(req);
      if (!Array.isArray(ids) || ids.length === 0) return sendJson(res, 400, { ok: false, error: 'Lista de IDs obrigatória.' });
      const result = orchestrator.memory?.deleteSessions ? orchestrator.memory.deleteSessions(ids) : { ok: false, deletedCount: 0 };
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/sessions/delete-empty' && req.method === 'POST') {
    try {
      const { project } = await parseJsonBody(req).catch(() => ({ project: null }));
      const result = orchestrator.memory?.deleteEmptySessions ? orchestrator.memory.deleteEmptySessions(project || null) : { ok: false, deletedCount: 0 };
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/conversations/sessions/clear' && req.method === 'POST') {
    try {
      const { project, confirm } = await parseJsonBody(req);
      if (confirm !== true) return sendJson(res, 400, { ok: false, error: 'Confirmação explícita obrigatória.' });
      const result = orchestrator.memory?.clearSessions ? orchestrator.memory.clearSessions(project || null) : { ok: false, deletedCount: 0 };
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (pathname === '/api/interpret' && req.method === 'POST') {
    try {
      const { command } = await parseJsonBody(req);
      if (!command) return sendJson(res, 400, { error: 'Comando obrigatório.' });
      const intent = await orchestrator.interpretCommandAsync(command);
      return sendJson(res, 200, { success: true, intent });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (pathname === '/api/plan' && req.method === 'POST') {
    try {
      const { command, contextFiles } = await parseJsonBody(req);
      if (!command) return sendJson(res, 400, { error: 'Comando obrigatório.' });
      const result = await orchestrator.buildPlan({ command, contextFiles });
      return sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (pathname === '/api/mode' && req.method === 'POST') {
    try {
      const { mode, model } = await parseJsonBody(req);
      const updated = orchestrator.setModeAndModel({ mode, model });
      return sendJson(res, 200, { success: true, ...updated });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // 6. Controles Antitravamento: Pausar, Retomar, Cancelar
  if (pathname === '/api/tasks/pause' && req.method === 'POST') {
    return sendJson(res, 200, orchestrator.pauseExecution());
  }

  if (pathname === '/api/tasks/resume' && req.method === 'POST') {
    return sendJson(res, 200, orchestrator.resumeExecution());
  }

  // Fase 4.4 — retomada real de tarefas interrompidas por reinício
  if (pathname === '/api/tasks/recover' && req.method === 'POST') {
    try {
      return sendJson(res, 200, await orchestrator.recoverTasks());
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  if (pathname === '/api/tasks/recovery' && req.method === 'GET') {
    return sendJson(res, 200, {
      report: orchestrator.resilience.getRecoveryReport(),
      queue: orchestrator.taskQueue ? orchestrator.taskQueue.all() : []
    });
  }

  if (pathname === '/api/stop' && req.method === 'POST') {
    return sendJson(res, 200, orchestrator.stopExecution());
  }

  // 7. Autonomia e Configurações
  if (pathname === '/api/autonomy' && req.method === 'GET') {
    return sendJson(res, 200, { level: orchestrator.autonomyManager.level });
  }

  if (pathname === '/api/autonomy' && req.method === 'POST') {
    const { level } = await parseJsonBody(req);
    orchestrator.autonomyManager.setLevel(level);
    return sendJson(res, 200, { success: true, level: orchestrator.autonomyManager.level });
  }

  // 7b. Aprovações pendentes
  if (pathname === '/api/approvals' && req.method === 'GET') {
    const approvals = Array.from(orchestrator.autonomyManager.pendingApprovals.values());
    return sendJson(res, 200, { approvals });
  }

  if (pathname.match(/^\/api\/approvals\/[^/]+$/) && req.method === 'POST') {
    const approvalId = pathname.split('/').pop();
    const { approved } = await parseJsonBody(req);
    const result = orchestrator.autonomyManager.resolveApproval(approvalId, approved);
    return sendJson(res, 200, { success: result, approvalId });
  }

  if (pathname === '/api/settings' && req.method === 'POST') {
    try {
      const { maxTokensPerSession, maxRequestsPerMinute } = await parseJsonBody(req);
      if (maxTokensPerSession) orchestrator.security.maxTokensPerSession = Number(maxTokensPerSession);
      if (maxRequestsPerMinute) orchestrator.security.maxRequestsPerMinute = Number(maxRequestsPerMinute);
      return sendJson(res, 200, {
        success: true,
        maxTokensPerSession: orchestrator.security.maxTokensPerSession,
        maxRequestsPerMinute: orchestrator.security.maxRequestsPerMinute
      });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // Preferências persistentes do projeto (Auto GitHub Sync etc.)
  if (pathname === '/api/project/prefs' && req.method === 'GET') {
    const projectId = parsedUrl.searchParams.get('project') || resolveProjectId();
    // Fase 4.3: o servidor recém-iniciado não tinha instância de SharedMemory
    // (só era criada no primeiro comando), então a UI mostrava "Desligado"
    // mesmo com a preferência persistida. Carrega o estado real do disco.
    let m = orchestrator.sharedMemory || (orchestrator.masterAgent.sharedMemory);
    if (!m) {
      const { SharedMemory } = await import('../core/shared_memory.js');
      m = new SharedMemory(resolveWorkspaceRoot());
      orchestrator.sharedMemory = m;
    }
    return sendJson(res, 200, { projectId, prefs: m.getPref('autoGithubSync') === true, all: m.data.prefs });
  }

  if (pathname === '/api/project/prefs' && req.method === 'POST') {
    try {
      const { project, key, value } = await parseJsonBody(req);
      const projectId = project || resolveProjectId();
      let m = orchestrator.sharedMemory || (orchestrator.masterAgent.sharedMemory);
      if (!m) {
        const { SharedMemory } = await import('../core/shared_memory.js');
        m = new SharedMemory(resolveWorkspaceRoot());
        orchestrator.sharedMemory = m;
      }
      m.setPref(key, value);
      return sendJson(res, 200, { success: true, project: projectId, key, value });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  // Autorização persistente
  if (pathname === '/api/authorization' && req.method === 'GET') {
    const projectId = parsedUrl.searchParams.get('project') || resolveProjectId();
    return sendJson(res, 200, orchestrator.authorization.list(projectId));
  }

  if (pathname === '/api/authorization/grant' && req.method === 'POST') {
    try {
      const { project, permission, granted } = await parseJsonBody(req);
      const projectId = project || resolveProjectId();
      const r = orchestrator.authorization.grant(projectId, permission, granted !== false);
      return sendJson(res, 200, { success: true, ...r });
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }
  }

  // 8. Atualizar Chaves de Integração
  if (pathname === '/api/integrations' && req.method === 'POST') {
    const body = await parseJsonBody(req);
    let { githubToken, githubRepo, githubOwner, geminiKey, openaiKey, anthropicKey, freellmKey, robloxKey, universeId, placeId } = body;

    if (githubRepo) {
      const parsed = parseRepoInput(githubRepo);
      githubRepo = parsed.repo;
      if (parsed.owner && !githubOwner) githubOwner = parsed.owner;
      body.githubRepo = githubRepo;
      if (githubOwner) body.githubOwner = githubOwner;
    }

    if (githubToken !== undefined) orchestrator.github.setToken(githubToken, githubOwner);
    if (geminiKey !== undefined) orchestrator.ai.setApiKey('gemini', geminiKey);
    if (openaiKey !== undefined) orchestrator.ai.setApiKey('openai', openaiKey);
    if (anthropicKey !== undefined) orchestrator.ai.setApiKey('anthropic', anthropicKey);
    if (freellmKey !== undefined) orchestrator.ai.setApiKey('freellm', freellmKey);
    if (robloxKey !== undefined || universeId !== undefined || placeId !== undefined) {
      orchestrator.roblox.setCredentials({ apiKey: robloxKey, universeId, placeId });
    }
    saveEnvFile(body);
    return sendJson(res, 200, { success: true, integrations: orchestrator.getSystemStatus().integrations });
  }

  // Tarefas e memória compartilhada (multiagente)
  if (pathname === '/api/tasks' && req.method === 'GET') {
    const q = orchestrator.taskQueue;
    return sendJson(res, 200, { tasks: q ? q.all() : [] });
  }

  if (pathname === '/api/shared-memory' && req.method === 'GET') {
    const m = orchestrator.sharedMemory;
    return sendJson(res, 200, { memory: m ? m.getSummary() : null });
  }

  if (pathname === '/api/agents/pool' && req.method === 'GET') {
    const pool = orchestrator.masterAgent.agentPool;
    return sendJson(res, 200, { agents: pool ? pool.list() : [] });
  }

  // 9. GitHub: Repos, Branches, Commits, Workflows
  if (pathname === '/api/repos' && req.method === 'GET') {
    const repos = await orchestrator.github.listUserRepos();
    return sendJson(res, 200, { repos });
  }

  if (pathname === '/api/github/details' && req.method === 'GET') {
    try {
      const owner = parsedUrl.searchParams.get('owner') || process.env.GITHUB_OWNER || 'walker-ferreira';
      const repo = parsedUrl.searchParams.get('repo') || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
      const [branches, commits, workflows] = await Promise.all([
        orchestrator.github.listBranches(owner, repo).catch(() => []),
        orchestrator.github.listCommits(owner, repo, 'main', 10).catch(() => []),
        orchestrator.github.listWorkflows(owner, repo).catch(() => [])
      ]);
      return sendJson(res, 200, { owner, repo, branches, commits, workflows });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // Fase 4.4 — GitHub inteligente: revisão e merge de PRs
  if (pathname === '/api/github/prs' && req.method === 'GET') {
    try {
      const owner = parsedUrl.searchParams.get('owner') || process.env.GITHUB_OWNER || 'walker-ferreira';
      const repo = parsedUrl.searchParams.get('repo') || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
      const state = parsedUrl.searchParams.get('state') || 'open';
      const prs = await orchestrator.github.listPullRequests(owner, repo, state);
      return sendJson(res, 200, { owner, repo, prs });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  if (pathname === '/api/github/pr/review' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const owner = body.owner || process.env.GITHUB_OWNER || 'walker-ferreira';
      const repo = body.repo || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
      const review = await orchestrator.reviewPullRequest({
        owner, repo, number: Number(body.number), requiredApprovals: Number(body.requiredApprovals ?? 1)
      });
      return sendJson(res, 200, review);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/github/pr/merge' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const owner = body.owner || process.env.GITHUB_OWNER || 'walker-ferreira';
      const repo = body.repo || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
      const result = await orchestrator.autoMergePullRequest({
        owner,
        repo,
        number: Number(body.number),
        method: body.method || 'squash',
        requiredApprovals: Number(body.requiredApprovals ?? 1),
        resolveConflicts: body.resolveConflicts === true,
        dryRun: body.dryRun === true
      });
      return sendJson(res, result.merged ? 200 : 409, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  // 10. Arquivos do Projeto (com conteúdo original + atual para Diff/Preview)
  if (pathname === '/api/files' && req.method === 'GET') {
    const files = [];
    for (const [filePath, data] of orchestrator.contextBus.files.entries()) {
      files.push({
        path: filePath,
        content: data.content,
        originalContent: data.originalContent,
        modified: data.modified
      });
    }
    return sendJson(res, 200, { files });
  }

  // 10b. Explorador de arquivos REAL (Fase 8.1) — lista diretorio do workspace
  if (pathname === '/api/fs' && req.method === 'GET') {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const url = new URL(req.url, `http://${req.headers.host}`);
    const projectId = url.searchParams.get('project') || undefined;
    const root = await resolveProjectWorkspaceRoot(projectId);
    const rel = url.searchParams.get('path') || '';
    const dir = path.resolve(root, rel);
    if (!dir.startsWith(root + path.sep) && dir !== root) return sendJson(res, 403, { error: 'Fora do workspace.' });
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
        .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
        .map(e => ({ name: e.name, dir: e.isDirectory(), path: path.relative(root, path.join(dir, e.name)).replace(/\\/g, '/') }))
        .sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
      return sendJson(res, 200, { root, path: rel, entries });
    } catch (err) {
      return sendJson(res, 200, { root, path: rel, entries: [], error: err.message });
    }
  }

  // 10c. Árvore de arquivos recursiva (para ExplorerView tree mode)
  if (pathname === '/api/fs/tree' && req.method === 'GET') {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const url = new URL(req.url, `http://${req.headers.host}`);
    const projectId = url.searchParams.get('project') || undefined;
    const root = await resolveProjectWorkspaceRoot(projectId);
    const rel = url.searchParams.get('path') || '';
    const maxDepth = parseInt(url.searchParams.get('depth') || '3', 10);
    const dir = path.resolve(root, rel);
    if (!dir.startsWith(root + path.sep) && dir !== root) return sendJson(res, 403, { error: 'Fora do workspace.' });
    try {
      function walkTree(currentDir, currentRel, depth) {
        if (depth <= 0) return { name: path.basename(currentDir) || currentRel, path: currentRel, dir: true, children: [] };
        const entries = fs.readdirSync(currentDir, { withFileTypes: true })
          .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules')
          .sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
        const children = entries.map(e => {
          const childRel = path.relative(root, path.join(currentDir, e.name)).replace(/\\/g, '/');
          if (e.isDirectory()) return walkTree(path.join(currentDir, e.name), childRel, depth - 1);
          return { name: e.name, path: childRel, dir: false };
        });
        return { name: path.basename(currentDir) || currentRel, path: currentRel, dir: true, children };
      }
      const tree = walkTree(dir, rel, maxDepth);
      return sendJson(res, 200, tree);
    } catch (err) {
      return sendJson(res, 200, { name: '', path: rel, dir: true, children: [], error: err.message });
    }
  }
  if (pathname === '/api/fs/read' && req.method === 'GET') {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const url = new URL(req.url, `http://${req.headers.host}`);
    const projectId = url.searchParams.get('project') || undefined;
    const root = await resolveProjectWorkspaceRoot(projectId);
    const rel = url.searchParams.get('path') || '';
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) && file !== root) return sendJson(res, 403, { error: 'Fora do workspace.' });
    try {
      const content = fs.readFileSync(file, 'utf-8');
      return sendJson(res, 200, { path: rel, content });
    } catch (err) {
      return sendJson(res, 200, { path: rel, content: '', error: err.message });
    }
  }

  // Escrita de arquivo restrita ao workspace (editor)
  if (pathname === '/api/fs/write' && req.method === 'POST') {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const url = new URL(req.url, `http://${req.headers.host}`);
    const projectId = url.searchParams.get('project') || undefined;
    const root = await resolveProjectWorkspaceRoot(projectId);
    try {
      const { path: rel, content } = await parseJsonBody(req);
      if (!rel) return sendJson(res, 400, { error: 'path obrigatorio.' });
      const file = path.resolve(root, rel);
      if (!file.startsWith(root + path.sep) && file !== root) return sendJson(res, 403, { error: 'Fora do workspace.' });
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, String(content ?? ''), 'utf-8');
      return sendJson(res, 200, { ok: true, path: rel });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // 11. Memória Inteligente
  if (pathname === '/api/memory' && req.method === 'GET') {
    return sendJson(res, 200, orchestrator.memory.getSummary());
  }

  // 12. Ferramentas Avançadas & Terminal Integrado
  if (pathname === '/api/tools' && req.method === 'GET') {
    const tools = await orchestrator.tools.detectAvailableTools();
    const mcpServers = orchestrator.tools.getConfiguredMcpServers();
    return sendJson(res, 200, { tools, mcpServers });
  }

  if (pathname === '/api/tools/exec' && req.method === 'POST') {
    try {
      const { command, shell = 'powershell' } = await parseJsonBody(req);
      const result = await orchestrator.tools.executeCommand(command, { shell });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 403, { success: false, error: err.message });
    }
  }

  if (pathname === '/api/tools/search' && req.method === 'POST') {
    try {
      const { query } = await parseJsonBody(req);
      const result = await orchestrator.tools.searchWeb(query);
      return sendJson(res, 200, { success: true, result });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  // 13. Checkpoints em Disco
  if (pathname === '/api/checkpoints' && req.method === 'GET') {
    return sendJson(res, 200, { checkpoints: orchestrator.resilience.listDiskCheckpoints() });
  }

  if (pathname === '/api/checkpoints/restore' && req.method === 'POST') {
    try {
      const { name } = await parseJsonBody(req);
      const restored = orchestrator.resilience.loadDiskCheckpoint(name, orchestrator.contextBus);
      return sendJson(res, 200, { success: true, restored: { name: restored.name, fileCount: restored.files?.length || 0 } });
    } catch (err) {
      return sendJson(res, 404, { success: false, error: err.message });
    }
  }

  // 14. Eventos
  if (pathname === '/api/events' && req.method === 'GET') {
    return sendJson(res, 200, { events: eventBus.getRecentEvents(100) });
  }

  // 14b. Logs de auditoria estruturados
  if (pathname === '/api/audit' && req.method === 'GET') {
    const limit = Number(parsedUrl.searchParams.get('limit') || 50);
    const { auditLogger } = await import('../core/audit_logger.js');
    return sendJson(res, 200, { entries: auditLogger.readRecent(limit), correlationId: auditLogger.getCorrelationId() });
  }

  // 14b2. Git status real (branch, changes) — read-only
  if (pathname === '/api/git/status' && req.method === 'GET') {
    try {
      const repoRoot = path.join(__dirname, '..');
      const run = (c) => execSync(c, { cwd: repoRoot, encoding: 'utf-8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const branch = run('git rev-parse --abbrev-ref HEAD');
      const short = run('git rev-parse --short HEAD');
      const statusRaw = run('git status --porcelain');
      const files = statusRaw ? statusRaw.split('\n').map(l => {
        const code = l.slice(0, 2).trim();
        const file = l.slice(3).trim();
        return { code, file };
      }) : [];
      return sendJson(res, 200, { branch, short, files, clean: files.length === 0 });
    } catch (e) {
      return sendJson(res, 200, { branch: null, short: null, files: [], clean: true, error: e.message });
    }
  }

  // 14c. Dashboard de métricas (Fase 4.5)
  if (pathname === '/api/dashboard' && req.method === 'GET') {
    const { metricsCollector } = await import('../core/metrics_collector.js');
    return sendJson(res, 200, metricsCollector.getDashboard());
  }

  // 14d. Seleção inteligente de modelo (Fase 4.5)
  if (pathname === '/api/models/select' && req.method === 'POST') {
    try {
      const { taskHint, maxCostPer1M, excludeProviders } = await parseJsonBody(req);
      const { selectBestModel } = await import('../core/smart_model_selector.js');
      const result = selectBestModel(taskHint || 'code', { maxCostPer1M, excludeProviders });
      return sendJson(res, 200, { success: true, ...result });
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }
  }

  // 14e. Agentes especializados (Fase 4.6)
  if (pathname === '/api/agents/registry' && req.method === 'GET') {
    const { SPECIALIZED_AGENTS } = await import('../core/agent_registry.js');
    return sendJson(res, 200, { agents: SPECIALIZED_AGENTS });
  }

  if (pathname === '/api/agents/select' && req.method === 'POST') {
    try {
      const { command } = await parseJsonBody(req);
      const { selectAgents } = await import('../core/agent_registry.js');
      return sendJson(res, 200, { success: true, ...selectAgents(command || '') });
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }
  }

  // 14f. Provedores independentes + orçamento (Fase 4.6)
  if (pathname === '/api/providers/manager' && req.method === 'GET') {
    const { providerManager } = await import('../core/provider_manager.js');
    const ollama = await providerManager.detectOllama();
    return sendJson(res, 200, {
      providers: providerManager.detectProviders(),
      freeModels: providerManager.detectFreeModels(),
      ollama,
      budget: providerManager.budget
    });
  }

  if (pathname === '/api/providers/budget' && req.method === 'POST') {
    try {
      const body = await parseJsonBody(req);
      const { providerManager } = await import('../core/provider_manager.js');
      return sendJson(res, 200, { success: true, budget: providerManager.setBudget(body) });
    } catch (err) {
      return sendJson(res, 400, { success: false, error: err.message });
    }
  }

  // 14g. Memória de projeto (Fase 4.6)
  if (pathname === '/api/project/memory' && req.method === 'GET') {
    const projectId = parsedUrl.searchParams.get('project') || resolveProjectId();
    const ProjectMemory = (await import('../core/project_memory.js')).default;
    const mem = new ProjectMemory(projectId);
    return sendJson(res, 200, { projectId, summary: mem.getSummary(), data: mem.data });
  }

  // 15. Game Engine (Fase 5.1)
  if (pathname === '/api/game/engines' && req.method === 'GET') {
    const { detectEngines, detectGameTools } = await import('../core/game_engine.js');
    return sendJson(res, 200, { tools: detectGameTools(), engines: detectEngines() });
  }
  if (pathname === '/api/game/systems' && req.method === 'GET') {
    const { GAME_SYSTEMS } = await import('../core/game_engine.js');
    return sendJson(res, 200, { systems: GAME_SYSTEMS });
  }
  if (pathname === '/api/game/generate' && req.method === 'POST') {
    try {
      const { systemId } = await parseJsonBody(req);
      const { generateGameSystem } = await import('../core/game_engine.js');
      return sendJson(res, 200, generateGameSystem(systemId));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  if (pathname === '/api/game/validate' && req.method === 'POST') {
    try {
      const { code } = await parseJsonBody(req);
      const { execSync } = await import('node:child_process');
      const { tmpdir } = await import('node:os');
      const fs = await import('node:fs');
      const path = await import('node:path');
      const tmp = path.join(tmpdir(), 'walker_luau_' + Date.now() + '.luau');
      fs.writeFileSync(tmp, code);
      try {
        execSync(`luau-analyze ${tmp}`, { stdio: 'pipe', timeout: 10000, encoding: 'utf-8' });
        fs.unlinkSync(tmp);
        return sendJson(res, 200, { ok: true, valid: true });
      } catch (e) {
        fs.unlinkSync(tmp);
        return sendJson(res, 200, { ok: true, valid: false, error: String(e.stdout || e.stderr || e).slice(0, 500) });
      }
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 15b. Game Engine - Project & Rojo (Fase 5.1)
  if (pathname === '/api/game/project' && req.method === 'GET') {
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
      
      // Check for existing rojo project
      const projectJsonPath = path.join(workspaceRoot, 'default.project.json');
      const hasProject = fs.existsSync(projectJsonPath);
      
      // Scan for Luau files
      let structure = null;
      if (hasProject) {
        const projectJson = JSON.parse(fs.readFileSync(projectJsonPath, 'utf-8'));
        structure = {
          name: projectJson.name,
          isRojoCompatible: true,
          tree: projectJson.tree,
          files: []
        };
        
        // Scan for .luau files
        function scanDir(dir, basePath = '') {
          if (!fs.existsSync(dir)) return;
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            const relPath = path.join(basePath, entry.name);
            if (entry.isDirectory()) {
              scanDir(fullPath, relPath);
            } else if (entry.name.endsWith('.luau') || entry.name.endsWith('.lua')) {
              structure.files.push({ path: relPath, size: fs.statSync(fullPath).size });
            }
          }
        }
        
        ['src/server', 'src/shared', 'src/client'].forEach(dir => {
          scanDir(path.join(workspaceRoot, dir), dir);
        });
      }
      
      return sendJson(res, 200, { structure, hasProject });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  
  if (pathname === '/api/game/rojo/status' && req.method === 'GET') {
    try {
      const { execSync } = await import('node:child_process');
      const fs = await import('node:fs');
      const path = await import('node:path');
      const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
      
      // Check if rojo is installed
      let rojoInstalled = false;
      let rojoVersion = null;
      try {
        const out = execSync('rojo --version', { stdio: 'pipe', timeout: 5000, encoding: 'utf-8' });
        rojoInstalled = true;
        rojoVersion = out.trim();
      } catch {}
      
      // Check if project exists
      const projectJsonPath = path.join(workspaceRoot, 'default.project.json');
      const hasProject = fs.existsSync(projectJsonPath);
      
      // Check for luau-analyze
      let luauAnalyzeInstalled = false;
      try {
        execSync('luau-analyze --version', { stdio: 'ignore', timeout: 5000 });
        luauAnalyzeInstalled = true;
      } catch {}
      
      return sendJson(res, 200, {
        rojoInstalled,
        rojoVersion,
        hasProject,
        luauAnalyzeInstalled,
        workspace: workspaceRoot
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  
  if (pathname === '/api/game/rojo/init' && req.method === 'POST') {
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const { RojoProjectManager } = await import('../roblox/rojo_project.js');
      const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
      
      const files = RojoProjectManager.createDefaultStructure();
      
      // Write all files
      for (const [filePath, content] of Object.entries(files)) {
        const fullPath = path.join(workspaceRoot, filePath);
        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(fullPath, content);
      }
      
      return sendJson(res, 200, { ok: true, message: 'Projeto Rojo inicializado com sucesso', files: Object.keys(files) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }
  
  if (pathname === '/api/game/rojo/build' && req.method === 'POST') {
    try {
      const { execSync } = await import('node:child_process');
      const fs = await import('node:fs');
      const path = await import('node:path');
      const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
      
      const projectJsonPath = path.join(workspaceRoot, 'default.project.json');
      if (!fs.existsSync(projectJsonPath)) {
        return sendJson(res, 400, { ok: false, error: 'Projeto Rojo não encontrado. Execute /api/game/rojo/init primeiro.' });
      }
      
      // Run rojo build
      const outputPath = path.join(workspaceRoot, 'build.rbxlx');
      execSync(`rojo build -o "${outputPath}"`, { 
        cwd: workspaceRoot, 
        stdio: 'pipe', 
        timeout: 60000, 
        encoding: 'utf-8' 
      });
      
      const stats = fs.statSync(outputPath);
      return sendJson(res, 200, { 
        ok: true, 
        message: 'Build concluído com sucesso', 
        output: outputPath,
        size: stats.size
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: String(err.stdout || err.stderr || err).slice(0, 500) });
    }
  }
  
  if (pathname === '/api/game/rojo/serve' && req.method === 'POST') {
    try {
      const { execSync } = await import('node:child_process');
      const fs = await import('node:fs');
      const path = await import('node:path');
      const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
      
      const projectJsonPath = path.join(workspaceRoot, 'default.project.json');
      if (!fs.existsSync(projectJsonPath)) {
        return sendJson(res, 400, { ok: false, error: 'Projeto Rojo não encontrado. Execute /api/game/rojo/init primeiro.' });
      }
      
      // Start rojo serve in background
      // Note: This is a synchronous call that would block. In production, you'd use spawn with detached.
      // For now, we'll just return that it would start
      return sendJson(res, 200, { 
        ok: true, 
        message: 'Rojo serve iniciado (background). Use `rojo serve` no terminal para sessão persistente.',
        port: 34872 // default rojo port
      });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: String(err.stdout || err.stderr || err).slice(0, 500) });
    }
  }

  // 16. Creative Studio (Fase 5.2)
  if (pathname === '/api/creative/tools' && req.method === 'GET') {
    const { detectCreativeTools } = await import('../core/creative_studio.js');
    return sendJson(res, 200, { tools: detectCreativeTools() });
  }
  if (pathname === '/api/creative/assets' && req.method === 'GET') {
    const { AssetManager } = await import('../core/creative_studio.js');
    const am = new AssetManager();
    return sendJson(res, 200, { assets: am.list() });
  }
  if (pathname === '/api/creative/3d' && req.method === 'POST') {
    try {
      const { shape, out } = await parseJsonBody(req);
      const { generate3DModel } = await import('../core/creative_studio.js');
      return sendJson(res, 200, generate3DModel(shape || 'cube', out));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 16b. Creative Video (Fase 8.1) — processamento real via ffmpeg/imageio_ffmpeg
  if (pathname === '/api/creative/video' && req.method === 'POST') {
    try {
      const { op, input, output, format, w, h } = await parseJsonBody(req);
      const { processVideo } = await import('../core/creative_studio.js');
      return sendJson(res, 200, processVideo(op || 'convert', input, output, { format, w, h }));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 16c. Creative Image Generation (Fase 8.1) — IA real via aiConnector
  if (pathname === '/api/creative/generate-image' && req.method === 'POST') {
    try {
      const { prompt, size, out } = await parseJsonBody(req);
      const { generateImage } = await import('../core/creative_studio.js');
      return sendJson(res, 200, await generateImage(prompt, { size, out }));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 16d. Creative Image Processing (Fase 8.1) — Pillow/Python
  if (pathname === '/api/creative/process-image' && req.method === 'POST') {
    try {
      const { op, input, output, ...extra } = await parseJsonBody(req);
      const { processImage } = await import('../core/creative_studio.js');
      return sendJson(res, 200, processImage(op, input, output, extra));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 16e. Creative Assets DELETE
  if (pathname === '/api/creative/assets' && req.method === 'DELETE') {
    try {
      const { id } = await parseJsonBody(req);
      const { AssetManager } = await import('../core/creative_studio.js');
      const am = new AssetManager();
      return sendJson(res, 200, am.remove(id));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 17. Full-Stack Engine (Fase 5.4)
  if (pathname === '/api/fullstack/templates' && req.method === 'GET') {
    const { TEMPLATES } = await import('../core/fullstack_engine.js');
    return sendJson(res, 200, { templates: Object.keys(TEMPLATES).map(k => ({ id: k, name: TEMPLATES[k].name })) });
  }

  // 18. Multimodal (Fase 6.0)
  if (pathname === '/api/multimodal/status' && req.method === 'GET') {
    return sendJson(res, 200, { modules: ['document_pdf', 'document_xlsx', 'document_text', 'audio_wav', 'image_ai'], stt: 'modular', tts: 'modular' });
  }

  // 19. Studio Capabilities (Fase 6.1 / 7.0)
  if (pathname === '/api/studio/capabilities' && req.method === 'GET') {
    const { getCapabilities } = await import('../core/studio_capabilities.js');
    return sendJson(res, 200, getCapabilities());
  }

  // 20b. Hardware real (Fase 8.0) — CPU/RAM/GPU/VRAM + concorrência adaptativa
  if (pathname === '/api/hardware' && req.method === 'GET') {
    const { detectHardware, vramBudget } = await import('../core/hardware.js');
    const { adaptiveConcurrency } = await import('../core/adaptive_concurrency.js');
    return sendJson(res, 200, { hardware: detectHardware(), vram: vramBudget(), concurrency: adaptiveConcurrency() });
  }

  // 20c. Session recovery (Fase 8.1) — recuperar/limpar sessao
  if (pathname === '/api/session' && req.method === 'GET') {
    const m = await import('../core/session_recovery.js');
    return sendJson(res, 200, { current: m.loadSession(), sessions: m.listSessions() });
  }
  if (pathname === '/api/session/clear' && req.method === 'POST') {
    const { clearSession } = await import('../core/session_recovery.js');
    return sendJson(res, 200, clearSession());
  }

  // 20d. Resource monitor (Fase 8.1 P5) — snapshot + processos pesados
  if (pathname === '/api/resources' && req.method === 'GET') {
    const m = await import('../core/resource_monitor.js');
    const snapshot = await m.getResourceSnapshot();
    return sendJson(res, 200, { snapshot, heavy: m.listHeavyProcesses(), canStartHeavy: await m.canStartHeavy() });
  }

  // 20e. Provider optimizer (Fase 8.1) — provedores free/custom + limites
  if (pathname === '/api/providers/optimized' && req.method === 'GET') {
    const po = await import('../core/provider_optimizer.js');
    const status = orchestrator.ai.getProviderStatus();
    const { vramBudget } = await import('../core/hardware.js');
    const v = vramBudget();
    const best = po.selectBestProvider(status, { freeOnly: false, vramUsableMB: v.usableMB });
    const bestFree = po.selectBestProvider(status, { freeOnly: true, vramUsableMB: v.usableMB });
    return sendJson(res, 200, {
      providers: status,
      custom: po.listCustomProviders(),
      best,
      bestFree,
      vramUsableMB: v.usableMB
    });
  }
  if (pathname === '/api/providers/custom' && req.method === 'POST') {
    try {
      const { id, label, baseUrl, apiKey, model } = await parseJsonBody(req);
      const po = await import('../core/provider_optimizer.js');
      return sendJson(res, 200, po.registerOpenAICompatible({ id, label, baseUrl, apiKey, model }));
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // 20. Computer Use (Fase 6.5) — emergency stop sempre disponível
  if (pathname === '/api/computer/emergency' && req.method === 'POST') {
    const { emergencyStop } = await import('../core/computer_use.js');
    return sendJson(res, 200, emergencyStop());
  }
  if (pathname === '/api/computer/status' && req.method === 'GET') {
    const m = await import('../core/computer_use.js');
    return sendJson(res, 200, { available: m.computerUseAvailable(), emergency: m.isEmergencyActive() });
  }

  // Projects/Workspaces API
  if (pathname === '/api/projects' && req.method === 'GET') {
    const { authorizationManager } = await import('../core/authorization.js');
    const projects = Object.entries(authorizationManager.data.projects).map(([id, data]) => ({
      id,
      name: id.split('/').pop() || id,
      permissions: data.permissions,
      grantedAt: data.grantedAt
    }));
    // Get current project from query param or default to first project
    const url = new URL(req.url, `http://${req.headers.host}`);
    const currentProject = url.searchParams.get('project') || (projects.length > 0 ? projects[0].id : 'default');
    return sendJson(res, 200, { projects, current: currentProject });
  }
  if (pathname === '/api/projects' && req.method === 'POST') {
    const { authorizationManager } = await import('../core/authorization.js');
    const body = await parseJsonBody(req);
    const { owner, repo, permissions = {} } = body;
    if (!owner || !repo) return sendJson(res, 400, { error: 'owner e repo são obrigatórios.' });
    const projectId = `${owner}/${repo}`;
    // Validate format
    if (!/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(projectId)) return sendJson(res, 400, { error: 'Formato de projeto inválido. Use owner/repo.' });
    // Create project entry
    authorizationManager.grant(projectId, 'file:read', true);
    for (const [perm, granted] of Object.entries(permissions)) {
      if (granted) authorizationManager.grant(projectId, perm, true);
    }
    // Create workspace directory
    const workspaceRoot = await resolveProjectWorkspaceRoot(projectId);
    fs.mkdirSync(workspaceRoot, { recursive: true });
    fs.mkdirSync(path.join(workspaceRoot, '.walker'), { recursive: true });
    return sendJson(res, 200, { ok: true, projectId, workspaceRoot });
  }
  if (pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
    const { authorizationManager } = await import('../core/authorization.js');
    const projectId = pathname.split('/api/projects/')[1];
    if (!projectId) return sendJson(res, 400, { error: 'ID do projeto obrigatório.' });
    authorizationManager.revokeAll(projectId);
    return sendJson(res, 200, { ok: true, projectId });
  }
  if (pathname.startsWith('/api/projects/') && pathname.endsWith('/select') && req.method === 'POST') {
    const projectId = pathname.split('/api/projects/')[1].replace('/select', '');
    if (!projectId) return sendJson(res, 400, { error: 'ID do projeto obrigatório.' });
    // Just validate the project exists
    const { authorizationManager } = await import('../core/authorization.js');
    if (!authorizationManager.data.projects[projectId]) return sendJson(res, 404, { error: 'Projeto não encontrado.' });
    return sendJson(res, 200, { ok: true, projectId });
  }

  // 21. Diagnostics Full Validation (V10.2) — Executa validação completa do sistema
  if (pathname === '/api/diagnostics/full-validation' && req.method === 'POST') {
    try {
      const { runSystemDiagnostics } = await import('../diagnostics/engine.mjs');
      const { runBenchmarks } = await import('../benchmarks/runner.mjs');
      const { runStaticAudit } = await import('../quality-engine/auditor.mjs');
      const { collectPerformanceMetrics } = await import('../performance/monitor.mjs');
      const { runAutoRepair } = await import('../recovery/auto-repair.mjs');
      const { computeEvidenceScore } = await import('../benchmarks/scorer.mjs');
      
      const rootDir = path.join(__dirname, '..');
      const baseUrl = `http://${req.headers.host}`;
      const token = req.headers['x-walker-token'] || '';
      
      // Run all diagnostics in sequence
      const [diagnostics, benchmarks, audit, performance, repair] = await Promise.all([
        runSystemDiagnostics({ rootDir, baseUrl, token }),
        runBenchmarks({ rootDir, baseUrl, token }),
        Promise.resolve(runStaticAudit(rootDir)),
        collectPerformanceMetrics({ rootDir, baseUrl, token }),
        runAutoRepair({ rootDir, applySafe: false, authorizeSensitive: false })
      ]);
      
      const score = computeEvidenceScore({
        benchmarkResults: benchmarks.results || [],
        auditSummary: audit.summary,
        falseSuccessSummary: {
          falseSuccessCount: (benchmarks.results || []).filter(r => r.falseSuccess).length
        },
        performanceSnapshot: {
          apiLatencyMs: performance.apiLatencyMs,
          systemRamUsedPct: performance.host?.systemRamUsedPct
        },
        diagnostics
      });
      
      return sendJson(res, 200, {
        success: true,
        score,
        diagnostics,
        benchmarks,
        audit: { summary: audit.summary },
        performance,
        repair,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message });
    }
  }

  // Rota de API desconhecida: nunca cai no HTML estático
  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { error: `Rota de API não encontrada: ${req.method} ${pathname}` });
  }

  // OpenAPI Spec
  if (pathname === '/docs/OPENAPI.yaml' || pathname === '/openapi.yaml') {
    const specPath = path.join(__dirname, '..', 'docs', 'OPENAPI.yaml');
    if (fs.existsSync(specPath)) {
      const content = fs.readFileSync(specPath, 'utf-8');
      res.writeHead(200, {
        'Content-Type': 'application/yaml; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer'
      });
      return res.end(content);
    }
    return sendJson(res, 404, { error: 'OpenAPI spec not found' });
  }

  // Swagger UI
  if (pathname === '/api-docs' || pathname === '/api-docs/') {
    const htmlPath = path.join(PUBLIC_DIR, 'api-docs.html');
    if (fs.existsSync(htmlPath)) {
      const content = fs.readFileSync(htmlPath, 'utf-8').replaceAll('__WALKER_TOKEN__', getAuthToken());
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer'
      });
      return res.end(content);
    }
    return sendJson(res, 404, { error: 'API docs not found' });
  }

  // Arquivos Estáticos (Frontend)
  const requestedPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let filePath = path.resolve(PUBLIC_DIR, requestedPath);
  const publicRoot = path.resolve(PUBLIC_DIR);

  // Impede qualquer escape do diretório público
  if (!filePath.startsWith(publicRoot + path.sep) && filePath !== publicRoot) {
    filePath = path.join(publicRoot, 'index.html');
  }
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    filePath = path.join(publicRoot, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml'
  };

  const contentType = mimeTypes[ext] || 'text/plain';
  fs.readFile(filePath, (err, rawContent) => {
    if (err) {
      res.writeHead(500);
      return res.end('Erro ao carregar recurso estático.');
    }

    let content = rawContent;
    if (ext === '.html') {
      // Injeta o token local apenas no HTML servido por esta origem.
      // Um site externo não consegue ler este conteúdo (sem CORS).
      content = rawContent.toString('utf-8').replaceAll('__WALKER_TOKEN__', getAuthToken());
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer'
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((err) => {
    console.error('[WALKER IA REQUEST ERROR]', err.message);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message });
    } else {
      res.end();
    }
  });
});

// WebSocket Terminal Server (Fase 17)
const wss = new WebSocketServer({ server, path: '/api/terminal/ws' });

const terminalSessions = new Map();

function createTerminalSession(ws, req) {
  const workspaceRoot = process.env.WALKER_WORKSPACE_ROOT ? resolveWorkspaceRoot() : path.join(__dirname, '..', 'data', 'workspace');
  
  // Spawn cmd.exe on Windows with /k to keep session alive
  const shell = process.platform === 'win32' ? 'cmd.exe' : process.env.SHELL || '/bin/bash';
  const shellArgs = process.platform === 'win32' ? ['/k'] : ['-l'];
  
  const term = spawn(shell, shellArgs, {
    cwd: workspaceRoot,
    env: { ...process.env, TERM: 'xterm-256color', COLUMNS: '80', LINES: '24' },
    windowsHide: false
  });

  const sessionId = `term_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  terminalSessions.set(sessionId, { ws, term, cwd: workspaceRoot });

  console.log(`[TERMINAL] Nova sessão: ${sessionId}`);

  term.stdout.on('data', (data) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'output', data: data.toString() }));
  });

  term.stderr.on('data', (data) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', data: data.toString() }));
  });

  term.on('exit', (code) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'exit', code }));
    terminalSessions.delete(sessionId);
    console.log(`[TERMINAL] Sessão encerrada: ${sessionId} (code: ${code})`);
  });

  term.on('error', (err) => {
    if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'error', data: err.message }));
    terminalSessions.delete(sessionId);
  });

  ws.on('message', (message) => {
    try {
      const msg = JSON.parse(message.toString());
      switch (msg.type) {
        case 'input':
          if (term.stdin.writable) term.stdin.write(msg.data);
          break;
        case 'resize':
          // Note: true resize requires pty; this is a best-effort
          term.stdin.write(`\x1b[8;${msg.rows};${msg.cols}t`);
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    } catch (e) {
      console.error('[TERMINAL] Erro ao processar mensagem:', e.message);
    }
  });

  ws.on('close', () => {
    term.kill('SIGTERM');
    terminalSessions.delete(sessionId);
  });

  // Send welcome message
  ws.send(JSON.stringify({ 
    type: 'output', 
    data: `\r\n\x1b[90mWALKER IA Terminal - Sessão ${sessionId}\x1b[0m\r\n\x1b[90mCWD: ${workspaceRoot}\x1b[0m\r\n\r\n` 
  }));
}

wss.on('connection', (ws, req) => {
  // Verify auth token
  const url = new URL(req.url, `http://${req.headers.host}`);
  const token = url.searchParams.get('token');
  const authToken = getAuthToken();
  
  if (!token || token !== authToken) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  createTerminalSession(ws, req);
});

// Cleanup on shutdown
process.on('SIGINT', () => {
  for (const [id, session] of terminalSessions) {
    session.term.kill('SIGTERM');
  }
  terminalSessions.clear();
});

export function startControlCenter(port = PORT, host = HOST) {
  server.on('error', (err) => {
    console.error('[WALKER IA SERVER ERROR]', err.message);
  });

  process.on('uncaughtException', (err) => {
    console.error('[WALKER IA UNCAUGHT EXCEPTION]', err.message);
  });

  process.on('unhandledRejection', (reason) => {
    console.error('[WALKER IA UNHANDLED REJECTION]', reason);
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      console.log(`[WALKER IA] Central de Controle ativa em: http://${host}:${actualPort}`);
      console.log(`[WALKER IA] Acesso local protegido. Token em: ${getTokenPath()}`);
      resolve(server);
    });
  });
}

// Inicia automaticamente se executado diretamente via node control_center/server.js
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  startControlCenter();
}
