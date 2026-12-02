import fs from 'node:fs';
import path from 'node:path';

const PERMISSIONS = [
  'file:read', 'file:write', 'test:run', 'deps:install',
  'git:branch', 'git:commit', 'git:push', 'git:pr', 'git:merge',
  'deploy:staging', 'deploy:production'
];

export class AuthorizationManager {
  constructor(workspaceRoot) {
    this.root = workspaceRoot;
    this.file = path.join(workspaceRoot, 'data', 'authorizations.json');
    this.data = { projects: {} };
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        this.data = JSON.parse(fs.readFileSync(this.file, 'utf-8'));
      }
    } catch {}
  }

  _save() {
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  _project(projectId) {
    if (!this.data.projects[projectId]) {
      this.data.projects[projectId] = { permissions: {}, grantedAt: null };
    }
    return this.data.projects[projectId];
  }

  grant(projectId, permission, granted = true) {
    if (!PERMISSIONS.includes(permission)) throw new Error(`Permissão desconhecida: ${permission}`);
    const p = this._project(projectId);
    p.permissions[permission] = granted;
    p.grantedAt = new Date().toISOString();
    this._save();
    return { projectId, permission, granted };
  }

  revoke(projectId, permission) {
    return this.grant(projectId, permission, false);
  }

  revokeAll(projectId) {
    const p = this._project(projectId);
    for (const perm of PERMISSIONS) p.permissions[perm] = false;
    this._save();
  }

  check(projectId, permission) {
    const p = this.data.projects[projectId];
    if (!p) return { allowed: false, reason: 'Projeto não registrado.' };
    const allowed = p.permissions[permission] === true;
    return { allowed, reason: allowed ? 'Autorizado.' : `Permissão '${permission}' não concedida para o projeto.` };
  }

  list(projectId) {
    const p = this._project(projectId);
    return { projectId, permissions: { ...p.permissions } };
  }

  allPermissions() { return [...PERMISSIONS]; }
}

export default AuthorizationManager;
export { PERMISSIONS };
export const authorizationManager = new AuthorizationManager(process.cwd());

/**
 * Permissões exigidas para o Auto GitHub Sync (branch + commit + push + PR).
 */
export const REQUIRED_AUTO_SYNC_PERMISSIONS = ['file:write', 'git:branch', 'git:commit', 'git:push', 'git:pr'];

/**
 * Project ID canônico e ESTÁVEL para autorização.
 *
 * Causa raiz da Fase 4.3: o pipeline checava `contextBus.projectName`, que muda
 * conforme o estado da execução ("Untitled Project" antes de carregar o repo,
 * nome do repositório depois). Uma concessão feita na UI era gravada em um ID
 * e verificada em outro — então o Auto GitHub Sync nunca encontrava as
 * permissões e nunca enviava.
 *
 * Usar sempre `owner/repo` (do comando ou do ambiente) mantém UI, API e
 * pipeline falando do mesmo projeto, independentemente do estado do contexto.
 */
export function resolveProjectId({ owner, repo } = {}) {
  const resolvedOwner = owner || process.env.GITHUB_OWNER || 'walker-ferreira';
  const resolvedRepo = repo || process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
  return `${resolvedOwner}/${resolvedRepo}`;
}

/**
 * Decide, a partir de estado real, se o push automático está autorizado.
 * Pura e testável: recebe o verificador de permissões como função.
 */
export function evaluateAutoSyncGate({
  autoSyncPref = false,
  autonomyLevel = 'high',
  projectId,
  manualPush = false,
  githubConfigured = true,
  check = () => ({ allowed: false })
} = {}) {
  const autonomyAllows = autonomyLevel === 'high' || autonomyLevel === 'balanced';
  const missing = REQUIRED_AUTO_SYNC_PERMISSIONS.filter(p => !check(projectId, p).allowed);
  const permsOk = missing.length === 0;
  // Sem token do GitHub não há como enviar: bloquear (com motivo) em vez de
  // estourar erro no meio do pipeline. O push manual explícito continua
  // tentando e reportando o erro real.
  const autoPush = Boolean(autoSyncPref) && autonomyAllows && permsOk && githubConfigured && !manualPush;
  const pushRequested = Boolean(manualPush) || autoPush;
  return { autoSyncPref: Boolean(autoSyncPref), autonomyAllows, permsOk, githubConfigured, missing, autoPush, pushRequested };
}
