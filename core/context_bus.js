import { eventBus } from './events.js';

export class ContextBus {
  constructor() {
    this.projectPath = null;
    this.projectName = 'Untitled Project';
    this.projectType = 'generic'; // 'roblox', 'nodejs', 'python', 'generic'
    this.files = new Map(); // path -> { content, originalContent, modified }
    this.checkpoints = new Map(); // name -> snapshot of files
    this.findings = []; // bugs, warnings, security risks
    this.appliedFixes = []; // list of fixes executed
    this.testResults = []; // results from tests
    this.gitStatus = {
      branch: 'main',
      modifiedFiles: [],
      stagedFiles: [],
      lastCommit: null,
      remoteSynced: false
    };
    this.activeTask = null;
  }

  setProject(projectPath, projectName, projectType = 'generic') {
    this.projectPath = projectPath;
    this.projectName = projectName;
    this.projectType = projectType;
    this.files.clear();
    this.checkpoints.clear();
    this.findings = [];
    this.appliedFixes = [];
    this.testResults = [];
    eventBus.emitEvent('context:project_set', { projectPath, projectName, projectType });
  }

  setFile(relativePath, content) {
    const existing = this.files.get(relativePath);
    this.files.set(relativePath, {
      content,
      originalContent: existing ? existing.originalContent : content,
      modified: existing ? existing.originalContent !== content : false
    });
  }

  getFile(relativePath) {
    return this.files.get(relativePath)?.content || null;
  }

  getAllFiles() {
    const result = [];
    for (const [path, data] of this.files.entries()) {
      result.push({ path, content: data.content, modified: data.modified });
    }
    return result;
  }

  createCheckpoint(name) {
    const snapshot = new Map();
    for (const [path, data] of this.files.entries()) {
      snapshot.set(path, { ...data });
    }
    this.checkpoints.set(name, snapshot);
    eventBus.emitEvent('context:checkpoint_created', { name, fileCount: snapshot.size });
  }

  rollbackToCheckpoint(name) {
    const snapshot = this.checkpoints.get(name);
    if (!snapshot) {
      throw new Error(`Checkpoint '${name}' não encontrado para rollback.`);
    }
    this.files.clear();
    for (const [path, data] of snapshot.entries()) {
      this.files.set(path, { ...data });
    }
    eventBus.emitEvent('context:rollback_executed', { name });
  }

  addFinding(finding) {
    // Fase 4.3: deduplica apontamentos idênticos. Os reviews de segurança e de
    // arquitetura analisam os mesmos arquivos; sem isso cada problema entrava
    // em dobro e inflava a contagem de "correções aplicadas".
    const duplicate = this.findings.find(f =>
      !f.resolved &&
      f.file === finding.file &&
      f.code === finding.code &&
      f.line === finding.line &&
      f.message === finding.message
    );
    if (duplicate) return duplicate;

    const item = {
      id: `find_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      ...finding
    };
    this.findings.push(item);
    eventBus.emitEvent('context:finding_added', item);
    return item;
  }

  recordFix(fix) {
    const item = {
      id: `fix_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      timestamp: new Date().toISOString(),
      ...fix
    };
    this.appliedFixes.push(item);
    eventBus.emitEvent('context:fix_applied', item);
    return item;
  }

  recordTestResult(result) {
    this.testResults.push({
      timestamp: new Date().toISOString(),
      ...result
    });
    eventBus.emitEvent('context:test_result', result);
  }

  getSummary() {
    return {
      projectName: this.projectName,
      projectType: this.projectType,
      totalFiles: this.files.size,
      modifiedFiles: Array.from(this.files.values()).filter(f => f.modified).length,
      totalFindings: this.findings.length,
      unresolvedFindings: this.findings.filter(f => !f.resolved).length,
      appliedFixes: this.appliedFixes.length,
      testSummary: {
        total: this.testResults.length,
        passed: this.testResults.filter(t => t.passed).length,
        failed: this.testResults.filter(t => !t.passed).length
      },
      gitStatus: this.gitStatus
    };
  }
}

export const contextBus = new ContextBus();
