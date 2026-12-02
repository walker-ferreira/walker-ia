/**
 * Project Memory (Fase 4.6)
 *
 * Memória persistente por projeto: decisões arquiteturais, erros anteriores
 * e soluções comprovadas. Evita repetir correções malsucedidas. Usa apenas
 * informações verificadas para decisões futuras.
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveWorkspaceRoot } from './workspace.js';
import { auditLogger } from './audit_logger.js';

const MEMORY_FILE = (projectId) => path.join(resolveWorkspaceRoot(), 'data', 'project_memory', `${sanitize(projectId)}.json`);

function sanitize(id) {
  return String(id || 'default').replace(/[^A-Za-z0-9._-]/g, '_');
}

export class ProjectMemory {
  constructor(projectId = 'default') {
    this.projectId = projectId;
    this.file = MEMORY_FILE(projectId);
    this.data = {
      decisions: [],     // decisões arquiteturais
      errors: [],        // erros anteriores
      solutions: [],     // soluções comprovadas
      failedFixes: [],   // correções malsucedidas (evitar repetir)
      verifiedFacts: []  // fatos verificados
    };
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        this.data = { ...this.data, ...JSON.parse(fs.readFileSync(this.file, 'utf-8')) };
      }
    } catch {}
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch {}
  }

  recordDecision(decision, rationale) {
    this.data.decisions.push({ decision, rationale, at: new Date().toISOString() });
    this._save();
    auditLogger.log('PROJECT_MEM', 'decision', 'info', { projectId: this.projectId, decision: String(decision).slice(0, 80) });
  }

  recordError(error, context) {
    this.data.errors.push({ error, context, at: new Date().toISOString() });
    this._save();
  }

  recordSolution(error, solution, verified = true) {
    this.data.solutions.push({ error, solution, verified, at: new Date().toISOString() });
    this._save();
    auditLogger.log('PROJECT_MEM', 'solution', 'info', { projectId: this.projectId, verified });
  }

  recordFailedFix(file, issueCode, attempt) {
    this.data.failedFixes.push({ file, issueCode, attempt, at: new Date().toISOString() });
    this._save();
  }

  /** Verifica se uma correção já falhou antes (evita repetir). */
  hasFailedFix(file, issueCode) {
    return this.data.failedFixes.some(f => f.file === file && f.issueCode === issueCode);
  }

  /** Recupera soluções comprovadas para um erro. */
  getProvenSolutions(error) {
    return this.data.solutions.filter(s => s.verified && s.error === error);
  }

  recordVerifiedFact(fact, source) {
    this.data.verifiedFacts.push({ fact, source, at: new Date().toISOString() });
    this._save();
  }

  getSummary() {
    return {
      projectId: this.projectId,
      decisions: this.data.decisions.length,
      errors: this.data.errors.length,
      solutions: this.data.solutions.length,
      failedFixes: this.data.failedFixes.length,
      verifiedFacts: this.data.verifiedFacts.length
    };
  }
}

export default ProjectMemory;