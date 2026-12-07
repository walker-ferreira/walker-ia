import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityGuard } from './security_guard.js';
import { eventBus } from './events.js';
import { VERSION_LABEL } from './version.js';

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
 * Gerenciador de Memória Inteligente (Curto e Longo Prazo) do ${VERSION_LABEL}.
 * Armazena contexto persistente com redação obrigatória de segredos e
 * recuperação seletiva por relevância para economizar tokens.
 */
export class MemoryManager {
  constructor(filePath = MEMORY_PATH) {
    this.filePath = filePath;
    this.shortTerm = []; // Últimas interações da sessão atual
    this.data = this.load();
    this._cleanupInterval = null;
    this._startPeriodicCleanup();
  }

  _startPeriodicCleanup(intervalMs = 5 * 60 * 1000) {
    if (this._cleanupInterval) return;
    this._cleanupInterval = setInterval(() => {
      this.cleanup();
    }, intervalMs);
    this._cleanupInterval.unref();
  }

  stopPeriodicCleanup() {
    if (this._cleanupInterval) {
      clearInterval(this._cleanupInterval);
      this._cleanupInterval = null;
    }
  }

  /**
   * Limpa dados antigos para evitar consumo excessivo de memória.
   * - Mantém últimas 2000 conversas
   * - Mantém últimas 100 comandos
   * - Mantém últimos 80 erros/soluções
   * - Mantém últimas 80 decisões técnicas
   * - Remove sessões vazias antigas (>30 dias)
   */
  cleanup() {
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

    if (this.data.conversations.length > 2000) {
      this.data.conversations = this.data.conversations.slice(-2000);
    }
    if (this.data.commands.length > 100) {
      this.data.commands = this.data.commands.slice(-100);
    }
    if (this.data.errorsAndSolutions.length > 80) {
      this.data.errorsAndSolutions = this.data.errorsAndSolutions.slice(-80);
    }
    if (this.data.technicalDecisions.length > 80) {
      this.data.technicalDecisions = this.data.technicalDecisions.slice(-80);
    }
    // Remove sessões antigas sem mensagens
    if (this.data.conversationSessions) {
      const counts = {};
      for (const c of this.data.conversations || []) {
        if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1;
      }
      this.data.conversationSessions = this.data.conversationSessions.filter(s => {
        if (counts[s.id] && counts[s.id] > 0) return true;
        if (s.pinned) return true;
        const age = now - new Date(s.createdAt).getTime();
        return age < thirtyDaysMs;
      });
    }
    this.save();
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

  static generateAutoTitle(text) {
    const cleaned = String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[#*_~>\[\]()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return 'Nova conversa';
    if (cleaned.length <= 48) return cleaned;
    const sliced = cleaned.slice(0, 48);
    const lastSpace = sliced.lastIndexOf(' ');
    return (lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trim() + '…';
  }

  recordConversation({ role, text, mode = 'AUTO', model = 'local', sessionId = null, project = 'default' }) {
    const safeText = securityGuard.redactSecrets(String(text || '').slice(0, 1000000));
    const proj = String(project || 'default').trim() || 'default';
    const sid = sessionId || this.currentSessionId || this.createSession('Nova conversa', proj, false);
    const entry = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ts: new Date().toISOString(),
      role,
      mode,
      model,
      sessionId: sid,
      project: proj,
      text: safeText
    };
    this.shortTerm.push(entry);
    if (this.shortTerm.length > 30) this.shortTerm.shift();

    if (!Array.isArray(this.data.conversations)) this.data.conversations = [];
    this.data.conversations.push(entry);
    if (this.data.conversations.length > 2000) this.data.conversations.shift();

    const sess = (this.data.conversationSessions || []).find(x => x.id === sid);
    if (sess && role === 'user' && !sess.customTitle && (!sess.title || sess.title === 'Nova conversa' || sess.title === 'Sem título')) {
      const autoTitle = MemoryManager.generateAutoTitle(safeText);
      if (autoTitle && autoTitle !== 'Nova conversa') {
        sess.title = autoTitle.slice(0, 80);
      }
    }
    this.touchSession(sid);
    this.save();
    return entry;
  }

  createSession(title = 'Nova conversa', project = 'default', customTitle = false) {
    if (!this.data.conversationSessions) this.data.conversationSessions = [];
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const cleanTitle = String(title || 'Nova conversa').trim().slice(0, 80) || 'Nova conversa';
    const proj = String(project || 'default').trim() || 'default';
    const isCustom = Boolean(customTitle && cleanTitle !== 'Nova conversa');
    const session = {
      id,
      title: cleanTitle,
      project: proj,
      customTitle: isCustom,
      pinned: false,
      archived: false,
      createdAt: now,
      updatedAt: now
    };
    this.data.conversationSessions.push(session);
    this.currentSessionId = id;
    this.save();
    return id;
  }

  touchSession(sid) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sid);
    if (s) s.updatedAt = new Date().toISOString();
  }

  listSessions({ project = null } = {}) {
    const sessions = this.data.conversationSessions || [];
    const counts = {};
    for (const c of this.data.conversations || []) {
      if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1;
    }
    const targetProject = project ? String(project).trim() : null;
    return sessions
      .filter(s => {
        if (!targetProject || targetProject === 'all') return true;
        return (s.project || 'default') === targetProject;
      })
      .map(s => ({
        ...s,
        project: s.project || 'default',
        pinned: Boolean(s.pinned),
        archived: Boolean(s.archived),
        customTitle: Boolean(s.customTitle),
        messages: counts[s.id] || 0
      }))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      });
  }

  getSessionMessages(sessionId, limit = 100) {
    return (this.data.conversations || [])
      .filter(c => c.sessionId === sessionId)
      .slice(-limit)
      .map(m => ({ id: m.id, role: m.role, text: m.text, model: m.model, ts: m.ts }));
  }

  renameSession(sessionId, title) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sessionId);
    if (!s) return false;
    const clean = String(title || '').trim().slice(0, 80);
    if (!clean) return false;
    s.title = clean;
    s.customTitle = true;
    s.updatedAt = new Date().toISOString();
    this.save();
    return true;
  }

  pinSession(sessionId, pinned = true) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sessionId);
    if (!s) return false;
    s.pinned = Boolean(pinned);
    this.save();
    return true;
  }

  archiveSession(sessionId, archived = true) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sessionId);
    if (!s) return false;
    s.archived = Boolean(archived);
    if (s.archived) s.pinned = false;
    this.save();
    return true;
  }

  duplicateSession(sessionId) {
    const s = (this.data.conversationSessions || []).find(x => x.id === sessionId);
    if (!s) return { ok: false, error: 'Sessão não encontrada.' };
    const newId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const copyTitle = `${s.title || 'Nova conversa'} (cópia)`.slice(0, 80);
    const cloned = {
      id: newId,
      title: copyTitle,
      project: s.project || 'default',
      customTitle: true,
      pinned: false,
      archived: false,
      createdAt: now,
      updatedAt: now
    };
    this.data.conversationSessions.push(cloned);
    const msgs = (this.data.conversations || []).filter(c => c.sessionId === sessionId);
    for (const m of msgs) {
      this.data.conversations.push({
        ...m,
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sessionId: newId
      });
    }
    this.save();
    return { ok: true, id: newId, session: { ...cloned, messages: msgs.length } };
  }

  deleteSession(sessionId) {
    const before = (this.data.conversationSessions || []).length;
    this.data.conversationSessions = (this.data.conversationSessions || []).filter(x => x.id !== sessionId);
    this.data.conversations = (this.data.conversations || []).filter(c => c.sessionId !== sessionId);
    if (this.currentSessionId === sessionId) this.currentSessionId = null;
    this.save();
    return (this.data.conversationSessions.length < before);
  }

  deleteSessions(sessionIds = []) {
    const ids = new Set((Array.isArray(sessionIds) ? sessionIds : []).map(String));
    if (ids.size === 0) return { ok: true, deletedCount: 0 };
    const before = (this.data.conversationSessions || []).length;
    this.data.conversationSessions = (this.data.conversationSessions || []).filter(x => !ids.has(x.id));
    this.data.conversations = (this.data.conversations || []).filter(c => !ids.has(c.sessionId));
    if (this.currentSessionId && ids.has(this.currentSessionId)) this.currentSessionId = null;
    const deletedCount = before - this.data.conversationSessions.length;
    this.save();
    return { ok: true, deletedCount };
  }

  deleteEmptySessions(project = null) {
    const counts = {};
    for (const c of this.data.conversations || []) {
      if (c.sessionId) counts[c.sessionId] = (counts[c.sessionId] || 0) + 1;
    }
    const targetProject = project ? String(project).trim() : null;
    const emptyIds = (this.data.conversationSessions || [])
      .filter(s => {
        if (targetProject && targetProject !== 'all' && (s.project || 'default') !== targetProject) return false;
        return (counts[s.id] || 0) === 0;
      })
      .map(s => s.id);
    return this.deleteSessions(emptyIds);
  }

  clearSessions(project = null) {
    const targetProject = project ? String(project).trim() : null;
    const targetIds = (this.data.conversationSessions || [])
      .filter(s => !targetProject || targetProject === 'all' || (s.project || 'default') === targetProject)
      .map(s => s.id);
    return this.deleteSessions(targetIds);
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
