import fs from 'node:fs';
import path from 'node:path';

export class SharedMemory {
  constructor(workspaceRoot) {
    this.root = workspaceRoot;
    this.file = path.join(workspaceRoot, 'data', 'shared_memory.json');
    this.data = { architecture: [], decisions: [], features: [], completedTasks: [], pendingTasks: [], knownBugs: [], changes: [], testResults: [], checkpoints: [], prefs: { autoGithubSync: false } };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        const loaded = JSON.parse(fs.readFileSync(this.file, 'utf-8'));
        this.data = { ...this.data, ...loaded, prefs: { ...this.data.prefs, ...(loaded.prefs || {}) } };
      }
    } catch {}
  }

  _save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  addArchitecture(note) { this.data.architecture.push({ note, at: new Date().toISOString() }); this._save(); }
  addDecision(note) { this.data.decisions.push({ note, at: new Date().toISOString() }); this._save(); }
  addFeature(name) { if (!this.data.features.includes(name)) this.data.features.push(name); this._save(); }
  completeTask(id, summary) { this.data.completedTasks.push({ id, summary, at: new Date().toISOString() }); this.data.pendingTasks = this.data.pendingTasks.filter(t => t.id !== id); this._save(); }
  addPendingTask(id, title) { if (!this.data.pendingTasks.some(t => t.id === id)) this.data.pendingTasks.push({ id, title, at: new Date().toISOString() }); this._save(); }
  addBug(note) { this.data.knownBugs.push({ note, at: new Date().toISOString() }); this._save(); }
  addChange(note) { this.data.changes.push({ note, at: new Date().toISOString() }); this._save(); }
  addTestResult(summary) { this.data.testResults.push({ summary, at: new Date().toISOString() }); this._save(); }
  addCheckpoint(name) { this.data.checkpoints.push({ name, at: new Date().toISOString() }); this._save(); }
  getSummary() { return this.data; }
  getPref(key) { return this.data.prefs ? this.data.prefs[key] : undefined; }
  setPref(key, value) { if (!this.data.prefs) this.data.prefs = {}; this.data.prefs[key] = value; this._save(); }
}

export default SharedMemory;
