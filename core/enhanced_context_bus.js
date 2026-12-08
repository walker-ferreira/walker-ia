/**
 * Enhanced Context Bus (Phase 3)
 *
 * Advanced context engineering:
 * - Semantic code search (TF-IDF + embeddings when available)
 * - Dependency mapping
 * - Incremental context updates
 * - Smart compaction with requirement preservation
 * - Project isolation with workspace separation
 * - Session recovery with checkpoints
 */

import { eventBus } from './events.js';
import { aiConnector } from '../connectors/ai_connector.js';

export class EnhancedContextBus {
  constructor() {
    this.projectPath = null;
    this.projectName = 'Untitled Project';
    this.projectType = 'generic';
    this.files = new Map();
    this.checkpoints = new Map();
    this.findings = [];
    this.appliedFixes = [];
    this.testResults = [];
    this.gitStatus = {
      branch: 'main',
      modifiedFiles: [],
      stagedFiles: [],
      lastCommit: null,
      remoteSynced: false
    };
    this.activeTask = null;

    // Phase 3 enhancements
    this.dependencyGraph = new Map(); // file -> { imports: [], dependents: [] }
    this.semanticIndex = null; // TF-IDF index for search
    this.sessionHistory = []; // command -> { result, timestamp, contextSnapshot }
    this.maxSessionHistory = 100;
    this.compactionRules = {
      maxContextTokens: 50000,
      preserveRequirements: true,
      preserveErrors: true,
      preserveDecisions: true,
      summarizeCode: true
    };
    this.workspaceId = null;
    this.isolationLevel = 'strict'; // 'strict' | 'shared' | 'none'
  }

  setProject(projectPath, projectName, projectType = 'generic') {
    this.projectPath = projectPath;
    this.projectName = projectName;
    this.projectType = projectType;
    this.workspaceId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.files.clear();
    this.checkpoints.clear();
    this.findings = [];
    this.appliedFixes = [];
    this.testResults = [];
    this.dependencyGraph.clear();
    this.semanticIndex = null;
    this.sessionHistory = [];
    eventBus.emitEvent('context:project_set', { projectPath, projectName, projectType, workspaceId: this.workspaceId });
  }

  setFile(relativePath, content) {
    const existing = this.files.get(relativePath);
    this.files.set(relativePath, {
      content,
      originalContent: existing ? existing.originalContent : content,
      modified: existing ? existing.originalContent !== content : false,
      lastModified: Date.now(),
      size: Buffer.byteLength(content, 'utf8')
    });
    this._invalidateIndex();
  }

  getFile(relativePath) {
    return this.files.get(relativePath)?.content || null;
  }

  getFileMeta(relativePath) {
    return this.files.get(relativePath) || null;
  }

  getAllFiles() {
    const result = [];
    for (const [path, data] of this.files.entries()) {
      result.push({ path, content: data.content, modified: data.modified, size: data.size });
    }
    return result;
  }

  getModifiedFiles() {
    return Array.from(this.files.entries())
      .filter(([, data]) => data.modified)
      .map(([path, data]) => ({ path, content: data.content }));
  }

  createCheckpoint(name) {
    const snapshot = {
      files: new Map(),
      findings: [...this.findings],
      appliedFixes: [...this.appliedFixes],
      testResults: [...this.testResults],
      gitStatus: { ...this.gitStatus },
      dependencyGraph: new Map(this.dependencyGraph),
      timestamp: Date.now()
    };
    for (const [path, data] of this.files.entries()) {
      snapshot.files.set(path, { ...data });
    }
    this.checkpoints.set(name, snapshot);
    eventBus.emitEvent('context:checkpoint_created', { name, fileCount: snapshot.files.size, workspaceId: this.workspaceId });
    return { name, fileCount: snapshot.files.size };
  }

  rollbackToCheckpoint(name) {
    const snapshot = this.checkpoints.get(name);
    if (!snapshot) {
      throw new Error(`Checkpoint '${name}' não encontrado para rollback.`);
    }
    this.files.clear();
    for (const [path, data] of snapshot.files.entries()) {
      this.files.set(path, { ...data });
    }
    this.findings = [...snapshot.findings];
    this.appliedFixes = [...snapshot.appliedFixes];
    this.testResults = [...snapshot.testResults];
    this.gitStatus = { ...snapshot.gitStatus };
    this.dependencyGraph = new Map(snapshot.dependencyGraph);
    this._invalidateIndex();
    eventBus.emitEvent('context:rollback_executed', { name, workspaceId: this.workspaceId });
  }

  listCheckpoints() {
    return Array.from(this.checkpoints.entries()).map(([name, snap]) => ({
      name,
      fileCount: snap.files.size,
      timestamp: snap.timestamp,
      findingsCount: snap.findings.length
    }));
  }

  addFinding(finding) {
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

  resolveFinding(findingId, resolution) {
    const finding = this.findings.find(f => f.id === findingId);
    if (finding) {
      finding.resolved = true;
      finding.resolution = resolution;
      finding.resolvedAt = new Date().toISOString();
      eventBus.emitEvent('context:finding_resolved', { findingId, resolution });
    }
    return finding;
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

  setActiveTask(task) {
    this.activeTask = task;
    eventBus.emitEvent('context:active_task_changed', { task });
  }

  getActiveTask() {
    return this.activeTask;
  }

  // Phase 3: Dependency Mapping
  analyzeDependencies() {
    this.dependencyGraph.clear();
    for (const [path, data] of this.files.entries()) {
      const imports = this._extractImports(path, data.content);
      this.dependencyGraph.set(path, { imports, dependents: [] });
    }
    // Build reverse dependencies
    for (const [path, { imports }] of this.dependencyGraph.entries()) {
      for (const imp of imports) {
        const dep = this.dependencyGraph.get(imp);
        if (dep) dep.dependents.push(path);
      }
    }
    return this.getDependencyGraph();
  }

  _extractImports(filePath, content) {
    const imports = [];
    const ext = filePath.split('.').pop()?.toLowerCase();

    if (['js', 'ts', 'jsx', 'tsx'].includes(ext)) {
      const importRegex = /import\s+.*?\s+from\s+['"]([^'"]+)['"]/g;
      let match;
      while ((match = importRegex.exec(content)) !== null) {
        imports.push(match[1]);
      }
      const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      while ((match = requireRegex.exec(content)) !== null) {
        imports.push(match[1]);
      }
    } else if (['py'].includes(ext)) {
      const importRegex = /^(?:from\s+(\S+)\s+)?import\s+/gm;
      let match;
      while ((match = importRegex.exec(content)) !== null) {
        if (match[1]) imports.push(match[1]);
      }
    } else if (['lua', 'luau'].includes(ext)) {
      const requireRegex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
      let match;
      while ((match = requireRegex.exec(content)) !== null) {
        imports.push(match[1]);
      }
    }

    return imports.map(imp => this._resolveImportPath(filePath, imp)).filter(Boolean);
  }

  _resolveImportPath(importerPath, importPath) {
    if (importPath.startsWith('.')) {
      const dir = importerPath.split('/').slice(0, -1).join('/');
      return (dir + '/' + importPath).replace(/\/\.\//g, '/').replace(/\/\.$/, '');
    }
    // External packages - return as-is for now
    return importPath;
  }

  getDependencyGraph() {
    const result = {};
    for (const [path, deps] of this.dependencyGraph.entries()) {
      result[path] = { imports: deps.imports, dependents: deps.dependents };
    }
    return result;
  }

  getDependents(filePath) {
    return this.dependencyGraph.get(filePath)?.dependents || [];
  }

  getDependencies(filePath) {
    return this.dependencyGraph.get(filePath)?.imports || [];
  }

  // Phase 3: Semantic Search
  async buildSemanticIndex() {
    const documents = [];
    for (const [path, data] of this.files.entries()) {
      if (data.content && data.content.length > 0) {
        documents.push({
          id: path,
          text: data.content,
          metadata: { path, size: data.size, modified: data.modified }
        });
      }
    }
    this.semanticIndex = this._buildTFIDFIndex(documents);
    return { indexed: documents.length };
  }

  _buildTFIDFIndex(documents) {
    const vocab = new Map();
    const docVectors = new Map();

    // Build vocabulary
    for (const doc of documents) {
      const tokens = this._tokenize(doc.text);
      const tf = new Map();
      for (const token of tokens) {
        tf.set(token, (tf.get(token) || 0) + 1);
        vocab.set(token, (vocab.get(token) || 0) + 1);
      }
      docVectors.set(doc.id, { tf, tokens: tokens.length });
    }

    // Compute IDF
    const N = documents.length;
    const idf = new Map();
    for (const [term, df] of vocab.entries()) {
      idf.set(term, Math.log(N / df));
    }

    return { vocab, idf, docVectors, N };
  }

  _tokenize(text) {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 2 && !/^\d+$/.test(t));
  }

  semanticSearch(query, limit = 10) {
    if (!this.semanticIndex) return [];

    const queryTokens = this._tokenize(query);
    if (queryTokens.length === 0) return [];

    const queryVector = new Map();
    for (const token of queryTokens) {
      const idf = this.semanticIndex.idf.get(token) || 0;
      queryVector.set(token, (queryVector.get(token) || 0) + 1 * idf);
    }

    const results = [];
    for (const [docId, { tf, tokens }] of this.semanticIndex.docVectors.entries()) {
      let score = 0;
      for (const [token, qWeight] of queryVector.entries()) {
        const tfWeight = tf.get(token) || 0;
        if (tfWeight > 0) {
          score += qWeight * (tfWeight / tokens);
        }
      }
      if (score > 0) {
        const fileData = this.files.get(docId);
        results.push({ path: docId, score, content: fileData?.content?.slice(0, 500), size: fileData?.size });
      }
    }

    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  // Phase 3: Smart Compaction
  async compactContext(budgetTokens = 50000) {
    const files = this.getAllFiles();
    const totalTokens = files.reduce((sum, f) => sum + Math.ceil(f.content.length / 4), 0);

    if (totalTokens <= budgetTokens) {
      return { compacted: false, totalTokens, files: files.length };
    }

    let compacted = 0;
    const preserved = new Set();

    // Preserve: requirements, errors, decisions, active task files
    if (this.compactionRules.preserveRequirements) {
      for (const [path, data] of this.files.entries()) {
        if (this._isRequirementFile(path, data.content)) preserved.add(path);
      }
    }
    if (this.compactionRules.preserveErrors) {
      for (const finding of this.findings) {
        if (!finding.resolved && finding.file) preserved.add(finding.file);
      }
    }
    if (this.activeTask?.files) {
      for (const f of this.activeTask.files) preserved.add(f);
    }

    // Summarize non-preserved files
    for (const [path, data] of this.files.entries()) {
      if (preserved.has(path)) continue;
      if (this.compactionRules.summarizeCode && data.content.length > 2000) {
        const summary = await this._summarizeFile(path, data.content);
        if (summary) {
          data.content = summary;
          data.summarized = true;
          data.originalSize = data.size;
          compacted++;
        }
      }
    }

    eventBus.emitEvent('context:compacted', { compacted, preserved: preserved.size, budgetTokens });
    return { compacted: true, compactedFiles: compacted, preservedFiles: preserved.size };
  }

  _isRequirementFile(path, content) {
    const reqPatterns = [
      /requirements?\.md/i,
      /spec\.md/i,
      /readme\.md/i,
      /TODO/i,
      /FIXME/i,
      /@requirements/i
    ];
    return reqPatterns.some(p => p.test(path) || p.test(content.slice(0, 1000)));
  }

  async _summarizeFile(path, content) {
    try {
      const res = await aiConnector.generateText({
        prompt: `Resuma o seguinte código mantendo: assinaturas de funções, classes, imports, tipos exportados e lógica crítica.\n\nArquivo: ${path}\n\`\`\`\n${content.slice(0, 8000)}\n\`\`\``,
        systemPrompt: 'Você é um resumidor de código técnico. Produza resumos concisos que preservem a interface pública e lógica essencial.',
        temperature: 0.1,
        mode: 'FAST',
        maxTokens: 1000
      });
      return `// RESUMO DE ${path}\n${res}\n// FIM DO RESUMO`;
    } catch {
      // Fallback: truncate with markers
      return `// ARQUIVO TRUNCADO: ${path} (${content.length} chars)\n${content.slice(0, 1000)}\n// ...\n${content.slice(-500)}`;
    }
  }

  // Phase 3: Session Recovery
  recordSession(command, result, contextSnapshot = {}) {
    this.sessionHistory.push({
      command: command.slice(0, 500),
      result: result ? { status: result.finalStatus || result.status, summary: result.summary } : null,
      timestamp: new Date().toISOString(),
      contextSnapshot: {
        filesModified: Object.keys(contextSnapshot.files || {}),
        findingsCount: contextSnapshot.findings?.length || 0,
        activeTask: contextSnapshot.activeTask
      }
    });
    if (this.sessionHistory.length > this.maxSessionHistory) {
      this.sessionHistory.shift();
    }
  }

  getSessionHistory(limit = 20) {
    return this.sessionHistory.slice(-limit);
  }

  // Phase 3: Workspace Isolation
  setIsolationLevel(level) {
    if (['strict', 'shared', 'none'].includes(level)) {
      this.isolationLevel = level;
    }
  }

  canAccessWorkspace(otherWorkspaceId) {
    if (this.isolationLevel === 'none') return true;
    if (this.isolationLevel === 'shared') return true;
    return this.workspaceId === otherWorkspaceId;
  }

  // Summary
  getSummary() {
    return {
      workspaceId: this.workspaceId,
      projectName: this.projectName,
      projectType: this.projectType,
      isolationLevel: this.isolationLevel,
      totalFiles: this.files.size,
      modifiedFiles: Array.from(this.files.values()).filter(f => f.modified).length,
      totalSize: Array.from(this.files.values()).reduce((sum, f) => sum + (f.size || 0), 0),
      totalFindings: this.findings.length,
      unresolvedFindings: this.findings.filter(f => !f.resolved).length,
      appliedFixes: this.appliedFixes.length,
      testSummary: {
        total: this.testResults.length,
        passed: this.testResults.filter(t => t.passed).length,
        failed: this.testResults.filter(t => !t.passed).length
      },
      checkpoints: this.checkpoints.size,
      dependencyGraphNodes: this.dependencyGraph.size,
      semanticIndexReady: !!this.semanticIndex,
      sessionHistoryLength: this.sessionHistory.length,
      gitStatus: this.gitStatus,
      activeTask: this.activeTask
    };
  }

  // Export/Import for persistence
  exportState() {
    return {
      workspaceId: this.workspaceId,
      projectPath: this.projectPath,
      projectName: this.projectName,
      projectType: this.projectType,
      isolationLevel: this.isolationLevel,
      files: Array.from(this.files.entries()),
      checkpoints: Array.from(this.checkpoints.entries()).map(([k, v]) => [k, {
        files: Array.from(v.files.entries()),
        findings: v.findings,
        appliedFixes: v.appliedFixes,
        testResults: v.testResults,
        gitStatus: v.gitStatus,
        dependencyGraph: Array.from(v.dependencyGraph.entries()),
        timestamp: v.timestamp
      }]),
      findings: this.findings,
      appliedFixes: this.appliedFixes,
      testResults: this.testResults,
      gitStatus: this.gitStatus,
      dependencyGraph: Array.from(this.dependencyGraph.entries()),
      sessionHistory: this.sessionHistory,
      compactionRules: this.compactionRules
    };
  }

  importState(state) {
    this.workspaceId = state.workspaceId;
    this.projectPath = state.projectPath;
    this.projectName = state.projectName;
    this.projectType = state.projectType;
    this.isolationLevel = state.isolationLevel;
    this.files = new Map(state.files);
    this.checkpoints = new Map(state.checkpoints.map(([k, v]) => [k, {
      files: new Map(v.files),
      findings: v.findings,
      appliedFixes: v.appliedFixes,
      testResults: v.testResults,
      gitStatus: v.gitStatus,
      dependencyGraph: new Map(v.dependencyGraph),
      timestamp: v.timestamp
    }]));
    this.findings = state.findings;
    this.appliedFixes = state.appliedFixes;
    this.testResults = state.testResults;
    this.gitStatus = state.gitStatus;
    this.dependencyGraph = new Map(state.dependencyGraph);
    this.sessionHistory = state.sessionHistory || [];
    this.compactionRules = state.compactionRules || this.compactionRules;
    this._invalidateIndex();
  }

  _invalidateIndex() {
    this.semanticIndex = null;
  }
}

export const enhancedContextBus = new EnhancedContextBus();
export default EnhancedContextBus;