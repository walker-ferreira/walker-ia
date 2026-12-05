import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityGuard } from './security_guard.js';
import { eventBus } from './events.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const MEMORY_PATH = path.join(DATA_DIR, 'memory.json');

const DEFAULT_MEMORY = {
  version: 2,
  ownerPreferences: {
    language: 'pt-BR',
    neverOpenRobloxStudio: true,
    preferredMode: 'AUTO'
  },
  projects: [],        // { name, repo, type, lastAccessed, summary, progress }
  commands: [],        // { id, ts, summary, mode, status, durationMs }
  technicalDecisions: [], // { ts, project, decision, reason }
  errorsAndSolutions: [], // { ts, error, solution, file }
  pendingTasks: [],    // { id, title, project, status, createdAt }
  conversations: [],   // { id, ts, role, mode, model, text, sessionId? }
  conversationSessions: [] // { id, title, createdAt, updatedAt }
};

/**
 * Gerenciador de Memória Inteligente (Curto e Longo Prazo) do WALKER IA 2.0.
 * Armazena contexto persistente com redação obrigatória de segredos e
 * recuperação seletiva por relevância para economizar tokens.
 */
export class MemoryManager {
  constructor(filePath = MEMORY_PATH) {
    this.filePath = filePath;
    this.shortTerm = []; // Últimas interações da sessão atual
    this.data = this.load();
  }

  load() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        return { ...structuredClone(DEFAULT_MEMORY), ...parsed };
      }
    } catch {
      // Se corrompido, inicia memória limpa
    }
    return structuredClone(DEFAULT_MEMORY);
  }

  save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const sanitized = JSON.parse(securityGuard.redactSecrets(JSON.stringify(this.data)));
      fs.writeFileSync(this.filePath, JSON.stringify(sanitized, null, 2), 'utf-8');
    } catch (err) {
      eventBus.emitEvent('memory:save_error', { error: err.message });
    }
  }

  recordConversation({ role, text, mode = 'AUTO', model = 'local', sessionId = null }) {
    const safeText = securityGuard.redactSecrets(String(text || '').slice(0, 1000000));
    const sid = sessionId || this.currentSessionId || this.createSession('Nova conversa');
    const entry = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ts: new Date().toISOString(),
      role,
      mode,
      model,
      sessionId: sid,
      text: safeText
    };
    this.shortTerm.push(entry);
    if (this.shortTerm.length > 30) this.shortTerm.shift();

    this.data.conversations.push(entry);
    if (this.data.conversations.length > 400) this.data.conversations.shift();
    this.touchSession(sid);
    this.save();
    return entry;
  }

  createSession(title = 'Nova conversa') {
    if (!this.data.conversationSessions) this.data.conversationSessions = [];
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    this.data.conversationSessions.push({ id, title: title.slice(0, 80), createdAt: now, updatedAt: now });
    this.currentSessionId = id;
    this.save();
    return id;
  }

  touchSession(sid) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sid);
    if (s) s.updatedAt = new Date().toISOString();
  }

  listSessions() {
    const sessions = this.data.conversationSessions || [];
    const counts = {};
    for (const c of this.data.conversations || []) {
      if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1;
    }
    return sessions
      .map(s => ({ ...s, messages: counts[s.id] || 0 }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  getSessionMessages(sessionId, limit = 100) {
    return (this.data.conversations || [])
      .filter(c => c.sessionId === sessionId)
      .slice(-limit)
      .map(m => ({ role: m.role, text: m.text, model: m.model, ts: m.ts }));
  }

  renameSession(sessionId, title) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sessionId);
    if (!s) return false;
    s.title = String(title || '').slice(0, 80) || s.title;
    this.save();
    return true;
  }

  deleteSession(sessionId) {
    const before = (this.data.conversationSessions || []).length;
    this.data.conversationSessions = (this.data.conversationSessions || []).filter(x => x.id !== sessionId);
    this.data.conversations = (this.data.conversations || []).filter(c => c.sessionId !== sessionId);
    if (this.currentSessionId === sessionId) this.currentSessionId = null;
    this.save();
    return (this.data.conversationSessions.length < before);
  }

  getConversationHistory(limit = 50) {
    const all = (this.data.conversations || this.shortTerm || []).slice(-limit);
    return all.map(m => ({ role: m.role, text: m.text, model: m.model, ts: m.ts }));
  }

  recordCommand({ command, mode, status, durationMs, projectName }) {
    const safeCmd = securityGuard.redactSecrets(String(command || '').slice(0, 500));
    this.data.commands.push({
      id: `cmd_${Date.now()}`,
      ts: new Date().toISOString(),
      summary: safeCmd,
      mode,
      status,
      durationMs,
      projectName
    });
    if (this.data.commands.length > 100) this.data.commands.shift();
    this.save();
  }

  upsertProject({ name, repo = '', type = 'roblox', progress = '' }) {
    if (!name) return;
    const idx = this.data.projects.findIndex(p => p.name === name);
    const record = {
      name,
      repo,
      type,
      progress,
      lastAccessed: new Date().toISOString()
    };
    if (idx >= 0) {
      this.data.projects[idx] = { ...this.data.projects[idx], ...record };
    } else {
      this.data.projects.push(record);
    }
    this.save();
  }

  recordErrorSolution({ error, solution, file = '' }) {
    this.data.errorsAndSolutions.push({
      ts: new Date().toISOString(),
      error: securityGuard.redactSecrets(String(error).slice(0, 400)),
      solution: securityGuard.redactSecrets(String(solution).slice(0, 400)),
      file
    });
    if (this.data.errorsAndSolutions.length > 80) this.data.errorsAndSolutions.shift();
    this.save();
  }

  recordDecision({ project, decision, reason = '' }) {
    this.data.technicalDecisions.push({
      ts: new Date().toISOString(),
      project,
      decision: securityGuard.redactSecrets(decision),
      reason: securityGuard.redactSecrets(reason)
    });
    if (this.data.technicalDecisions.length > 80) this.data.technicalDecisions.shift();
    this.save();
  }

  addPendingTask(title, project = '') {
    const task = {
      id: `pt_${Date.now()}`,
      title: securityGuard.redactSecrets(title),
      project,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.data.pendingTasks.push(task);
    this.save();
    return task;
  }

  /**
   * Recupera apenas o contexto relevante ao prompt atual (evita desperdício de tokens).
   */
  retrieveRelevantContext(query, limit = 5) {
    const tokens = String(query || '')
      .toLowerCase()
      .split(/\W+/)
      .filter(w => w.length > 3);

    const scoreText = (txt) => {
      if (!txt || tokens.length === 0) return 0;
      const lower = txt.toLowerCase();
      return tokens.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0);
    };

    const relevantProjects = this.data.projects
      .map(p => ({ ...p, score: scoreText(`${p.name} ${p.repo} ${p.type}`) + 1 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const relevantErrors = this.data.errorsAndSolutions
      .map(e => ({ ...e, score: scoreText(`${e.error} ${e.solution} ${e.file}`) }))
      .filter(e => e.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const relevantDecisions = this.data.technicalDecisions
      .map(d => ({ ...d, score: scoreText(`${d.project} ${d.decision} ${d.reason}`) }))
      .filter(d => d.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const recentMessages = this.shortTerm.slice(-4);

    return {
      ownerPreferences: this.data.ownerPreferences,
      relevantProjects,
      relevantErrors,
      relevantDecisions,
      recentMessages,
      pendingTasks: this.data.pendingTasks.filter(t => t.status === 'pending').slice(0, 5)
    };
  }

  getSummary() {
    return {
      projectsCount: this.data.projects.length,
      commandsCount: this.data.commands.length,
      decisionsCount: this.data.technicalDecisions.length,
      errorsLearnedCount: this.data.errorsAndSolutions.length,
      conversationsCount: this.data.conversations.length,
      shortTermCount: this.shortTerm.length,
      recentCommands: this.data.commands.slice(-10).reverse(),
      recentConversations: this.data.conversations.slice(-20),
      projects: this.data.projects
    };
  }
}

export const memoryManager = new MemoryManager();
