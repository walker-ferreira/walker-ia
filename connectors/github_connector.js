import crypto from 'node:crypto';
import { eventBus } from '../core/events.js';
import { getUserAgent } from '../core/version.js';

/**
 * Calcula o SHA de um blob Git exatamente como o Git faz:
 * sha1("blob <tamanho>\0" + conteúdo)
 * Usado para detectar alterações reais antes de criar commits.
 */
export function computeGitBlobSha(content) {
  const buffer = Buffer.from(String(content ?? ''), 'utf-8');
  return crypto.createHash('sha1')
    .update(`blob ${buffer.length}\0`)
    .update(buffer)
    .digest('hex');
}

function sanitizeBranchPart(value) {
  return String(value || '')
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'task';
}

/**
 * Sanitiza um nome de branch completo preservando as barras (walker/task_123).
 * Cada segmento é limpo individualmente; barras consecutivas e vazias são removidas.
 */
function sanitizeBranchName(value) {
  const segments = String(value || '')
    .split('/')
    .map(segment => segment
      .replace(/[^A-Za-z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, ''))
    .filter(segment => segment && segment !== '.' && segment !== '..');
  return segments.join('/').slice(0, 200) || 'walker/task';
}

// Caminhos que nunca podem ser enviados pelo agente:
// segredos, dados locais, backups, dependências e arquivos de controle do Git.
const BLOCKED_EXACT_PATHS = new Set(['.env', '.env.local', '.env.production', '.env.development', 'data/.walker_token']);
const BLOCKED_PREFIXES = ['.git/', 'node_modules/', 'data/', 'backups/'];

/**
 * Valida um caminho antes de enviá-lo ao repositório remoto.
 * Rejeita caminhos absolutos, travessia (..), segredos e diretórios locais.
 */
export function isSafeRepoPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = filePath.replace(/\\/g, '/').replace(/^\.\//, '').trim();
  if (!normalized) return false;
  if (normalized.startsWith('/')) return false;
  if (/^[A-Za-z]:/.test(normalized)) return false;
  if (normalized.split('/').some(segment => segment === '..' || segment === '.' || segment === '')) return false;

  const lower = normalized.toLowerCase();
  if (BLOCKED_EXACT_PATHS.has(lower)) return false;
  if (lower.startsWith('.env.')) return false;
  if (BLOCKED_PREFIXES.some(prefix => lower.startsWith(prefix))) return false;
  return true;
}

// Workflows são protegidos por padrão: o agente não sobrescreve CI existente.
const WORKFLOW_PREFIX = '.github/workflows/';


export class GitHubConnector {
  constructor() {
    this.token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
    this.owner = process.env.GITHUB_OWNER || '';
    this.apiBase = 'https://api.github.com';
    this.localMockRepos = new Map();
  }

  setToken(token, owner = '') {
    this.token = token;
    if (owner) this.owner = owner;
    eventBus.emitEvent('github:token_updated', { configured: Boolean(token), owner: this.owner });
  }

  isConfigured() {
    return Boolean(this.token);
  }

  getHeaders() {
    return {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': getUserAgent(),
      'Authorization': `token ${this.token}`
    };
  }

  async listUserRepos() {
    if (!this.isConfigured()) {
      return Array.from(this.localMockRepos.values());
    }

    try {
      const res = await fetch(`${this.apiBase}/user/repos?sort=updated&per_page=30`, {
        headers: this.getHeaders()
      });
      if (!res.ok) throw new Error(`Falha ao listar repositórios (${res.status})`);
      const repos = await res.json();
      return repos.map(r => ({
        id: r.id,
        name: r.name,
        fullName: r.full_name,
        private: r.private,
        defaultBranch: r.default_branch,
        url: r.html_url,
        description: r.description
      }));
    } catch (err) {
      eventBus.emitEvent('github:error', { operation: 'listUserRepos', error: err.message });
      return Array.from(this.localMockRepos.values());
    }
  }

  async getRepo(owner, repo) {
    if (!this.isConfigured()) {
      const key = `${owner}/${repo}`;
      return this.localMockRepos.get(key) || {
        name: repo,
        fullName: key,
        defaultBranch: 'main',
        isLocalSimulated: true
      };
    }

    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}`, {
      headers: this.getHeaders()
    });
    if (!res.ok) throw new Error(`Repositório ${owner}/${repo} não encontrado (${res.status})`);
    return await res.json();
  }

  async getFileContent(owner, repo, filePath, ref = 'main') {
    if (!this.isConfigured()) return null;

    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/contents/${filePath}?ref=${ref}`, {
      headers: this.getHeaders()
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.content && data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return null;
  }

  async fetchRepoTree(owner, repo, branch = 'main') {
    if (!this.isConfigured()) return [];
    try {
      const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`, {
        headers: this.getHeaders()
      });
      if (!res.ok) return [];
      const data = await res.json();
      const files = [];
      const relevantBlobs = (data.tree || []).filter(item =>
        item.type === 'blob' &&
        (item.path.endsWith('.luau') || item.path.endsWith('.lua') || item.path.endsWith('.json') || item.path.endsWith('.md') || item.path.endsWith('.toml') || item.path.endsWith('.js') || item.path.endsWith('.ts') || item.path.endsWith('.py'))
      ).slice(0, 60);

      for (const item of relevantBlobs) {
        const content = await this.getFileContent(owner, repo, item.path, branch);
        if (content !== null) {
          files.push({ path: item.path, content });
        }
      }
      return files;
    } catch (err) {
      eventBus.emitEvent('github:error', { operation: 'fetchRepoTree', error: err.message });
      return [];
    }
  }

  async listBranches(owner, repo) {
    if (!this.isConfigured()) return [];
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/branches?per_page=30`, {
      headers: this.getHeaders()
    });
    if (!res.ok) throw new Error(`Falha ao listar branches (${res.status})`);
    const data = await res.json();
    return data.map(b => ({ name: b.name, sha: b.commit?.sha, protected: b.protected }));
  }

  async createBranch(owner, repo, branchName, fromBranch = 'main') {
    if (!this.isConfigured()) {
      return { success: false, reason: 'GitHub Token não configurado.' };
    }
    const refRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs/heads/${fromBranch}`, {
      headers: this.getHeaders()
    });
    if (!refRes.ok) throw new Error(`Branch base '${fromBranch}' não encontrada.`);
    const refData = await refRes.json();

    const createRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: `refs/heads/${branchName}`, sha: refData.object.sha })
    });
    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Erro ao criar branch '${branchName}': ${errText.slice(0, 200)}`);
    }
    return await createRes.json();
  }

  async listCommits(owner, repo, branch = 'main', limit = 15) {
    if (!this.isConfigured()) return [];
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=${limit}`, {
      headers: this.getHeaders()
    });
    if (!res.ok) throw new Error(`Falha ao listar commits (${res.status})`);
    const data = await res.json();
    return data.map(c => ({
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: c.commit?.message,
      author: c.commit?.author?.name,
      date: c.commit?.author?.date,
      url: c.html_url
    }));
  }

  async listWorkflows(owner, repo) {
    if (!this.isConfigured()) return [];
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/actions/workflows`, {
      headers: this.getHeaders()
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.workflows || []).map(w => ({ id: w.id, name: w.name, state: w.state, path: w.path }));
  }

  async triggerWorkflow(owner, repo, workflowId, ref = 'main', inputs = {}) {
    if (!this.isConfigured()) throw new Error('GitHub Token não configurado.');
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/actions/workflows/${workflowId}/dispatches`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref, inputs })
    });
    if (!res.ok) throw new Error(`Erro ao disparar workflow (${res.status})`);
    return { success: true, workflowId, ref };
  }

  /**
   * Cria uma referência de branch apontando para um commit específico.
   * Tenta nomes únicos (walker/<taskId>, -2, -3...) para não sobrescrever branches.
   *
   * REGRA DE SEGURANÇA (Fase 4.3): NUNCA usa force push. Se a branch já existir
   * e não for atualizável em fast-forward, um nome único é gerado no lugar —
   * assim nenhum commit existente é perdido.
   */
  async createBranchFromSha(owner, repo, branchName, sha) {
    const base = sanitizeBranchName(branchName);

    // Tenta o nome base e, se ocupado, variantes -2, -3, ... até achar uma livre.
    for (let attempt = 1; attempt <= 25; attempt++) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;
      const exists = await this._refExists(owner, repo, candidate);

      if (!exists) {
        const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs`, {
          method: 'POST',
          headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: `refs/heads/${candidate}`, sha })
        });
        if (res.ok) return candidate;
        // Corrida: outra criação entre o check e o POST -> tenta a próxima variante.
        if (res.status === 422) continue;
        const errText = await res.text();
        throw new Error(`Falha ao criar branch '${candidate}' (${res.status}): ${errText.slice(0, 200)}`);
      }

      // Branch existe: só aceita se for atualização fast-forward (ancestral).
      const isFastForward = await this._isAncestor(owner, repo, candidate, sha);
      if (isFastForward) {
        const upd = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs/heads/${candidate}`, {
          method: 'PATCH',
          headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ sha, force: false })
        });
        if (upd.ok) return candidate;
        // Se falhou (ex.: branch protegida), segue para a próxima variante.
      }
      // Branch existe e não é fast-forward: NÃO força. Usa outro nome.
    }

    throw new Error(
      `Não foi possível criar a branch '${base}' sem force push. ` +
      'Nenhuma branch existente foi modificada.'
    );
  }

  /** Verifica se uma ref de branch já existe no repositório remoto. */
  async _refExists(owner, repo, branchName) {
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/ref/heads/${branchName}`, {
      headers: this.getHeaders()
    });
    return res.ok;
  }

  /**
   * Retorna true se `ancestorSha` é ancestral (ou igual) de `descendantSha`.
   * Usado para permitir apenas atualizações fast-forward.
   */
  async _isAncestor(owner, repo, branchName, descendantSha) {
    try {
      const res = await fetch(
        `${this.apiBase}/repos/${owner}/${repo}/compare/${branchName}...${descendantSha}`,
        { headers: this.getHeaders() }
      );
      if (!res.ok) return false;
      const data = await res.json();
      // status 'ahead' ou 'identical' => descendant contém o histórico da branch.
      return data.status === 'ahead' || data.status === 'identical';
    } catch {
      return false;
    }
  }

  /**
   * Envia alterações para uma branch nova e abre Pull Request.
   * - Nunca escreve diretamente na branch principal.
   * - Não cria commit se nenhum arquivo realmente mudou.
   * - Nunca simula sucesso sem token configurado.
   * - Nunca envia segredos, dados locais ou sobrescreve workflows sem autorização.
   */
  async commitAndPushFiles({ owner, repo, branch = 'main', files = [], message, taskId = '', allowWorkflowChanges = false }) {
    if (!this.isConfigured()) {
      throw new Error(
        'GitHub não configurado: GITHUB_TOKEN ausente. Nenhum commit foi criado e nenhuma alteração foi enviada.'
      );
    }

    const baseBranch = branch || 'main';

    const unsafePaths = files.filter(f => !isSafeRepoPath(f.path)).map(f => f.path);
    const safeFiles = files.filter(f => isSafeRepoPath(f.path));
    const protectedWorkflows = allowWorkflowChanges
      ? []
      : safeFiles.filter(f => f.path.toLowerCase().startsWith(WORKFLOW_PREFIX)).map(f => f.path);
    const candidates = safeFiles.filter(f =>
      allowWorkflowChanges || !f.path.toLowerCase().startsWith(WORKFLOW_PREFIX)
    );

    eventBus.emitEvent('github:commit_start', {
      owner, repo, baseBranch, fileCount: candidates.length, message,
      skippedProtected: [...unsafePaths, ...protectedWorkflows]
    });

    const refRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs/heads/${baseBranch}`, {
      headers: this.getHeaders()
    });
    if (!refRes.ok) {
      throw new Error(`Branch base '${baseBranch}' não encontrada em ${owner}/${repo} (${refRes.status}).`);
    }
    const baseSha = (await refRes.json()).object.sha;

    const baseCommitRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/commits/${baseSha}`, {
      headers: this.getHeaders()
    });
    if (!baseCommitRes.ok) {
      throw new Error(`Não foi possível ler o commit base ${baseSha.slice(0, 8)} (${baseCommitRes.status}).`);
    }
    const baseTreeSha = (await baseCommitRes.json()).tree.sha;

    // Mapa path -> sha dos blobs já existentes na branch base
    const remoteTreeRes = await fetch(
      `${this.apiBase}/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
      { headers: this.getHeaders() }
    );
    const remoteTreeData = remoteTreeRes.ok ? await remoteTreeRes.json() : { tree: [], truncated: true };
    const remoteBlobs = new Map(
      (remoteTreeData.tree || []).filter(item => item.type === 'blob').map(item => [item.path, item.sha])
    );

    // Só entram no commit arquivos cujo conteúdo realmente mudou
    const changedFiles = candidates.filter(f => remoteBlobs.get(f.path) !== computeGitBlobSha(f.content));

    if (changedFiles.length === 0) {
      const result = {
        success: true,
        changed: false,
        mode: 'no_changes',
        message: message || '',
        branch: baseBranch,
        commitSha: baseSha,
        filesPushed: [],
        skippedProtected: [...unsafePaths, ...protectedWorkflows],
        pullRequest: null,
        timestamp: new Date().toISOString()
      };
      eventBus.emitEvent('github:commit_skipped', {
        reason: unsafePaths.length || protectedWorkflows.length
          ? 'Nenhuma alteração segura a enviar (arquivos protegidos foram ignorados).'
          : 'Nenhuma alteração real em relação à branch base.',
        baseBranch,
        fileCount: files.length,
        skippedProtected: result.skippedProtected
      });
      return result;
    }

    const treeItems = [];
    for (const file of changedFiles) {
      const blobRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/blobs`, {
        method: 'POST',
        headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: file.content, encoding: 'utf-8' })
      });
      if (!blobRes.ok) {
        const errText = await blobRes.text();
        throw new Error(`Falha ao criar blob de '${file.path}' (${blobRes.status}): ${errText.slice(0, 200)}`);
      }
      const blobData = await blobRes.json();
      treeItems.push({ path: file.path, mode: '100644', type: 'blob', sha: blobData.sha });
    }

    const createTreeRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/trees`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
    });
    if (!createTreeRes.ok) {
      const errText = await createTreeRes.text();
      throw new Error(`Falha ao criar árvore Git (${createTreeRes.status}): ${errText.slice(0, 200)}`);
    }
    const newTreeData = await createTreeRes.json();

    const commitMessage = message || `chore(walker-ia): ${changedFiles.length} arquivo(s) atualizado(s)`;
    const newCommitRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/commits`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: commitMessage, tree: newTreeData.sha, parents: [baseSha] })
    });
    if (!newCommitRes.ok) {
      const errText = await newCommitRes.text();
      throw new Error(`Falha ao criar commit (${newCommitRes.status}): ${errText.slice(0, 200)}`);
    }
    const newCommitData = await newCommitRes.json();

    // Branch isolada estável (reutilizada em execuções subsequentes)
    const branchName = await this.createBranchFromSha(
      owner,
      repo,
      `walker/auto-sync`,
      newCommitData.sha
    );

    // Pull Request para revisão humana (reutiliza se já existir)
    let pullRequest = null;
    try {
      const existingPrs = await this.listPullRequests(owner, repo, 'open');
      const existing = existingPrs.find(pr => pr.head?.ref === branchName);
      if (existing) {
        pullRequest = { created: false, reused: true, number: existing.number, url: existing.html_url };
      } else {
        const prRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls`, {
        method: 'POST',
        headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: commitMessage.split('\n')[0].slice(0, 120),
          body: [
            'Alterações geradas pelo WALKER IA.',
            '',
            `- Tarefa: ${taskId || 'n/d'}`,
            `- Arquivos alterados: ${changedFiles.length}`,
            ...changedFiles.slice(0, 30).map(f => `  - ${f.path}`)
          ].join('\n'),
          head: branchName,
          base: baseBranch
        })
      });
      if (prRes.ok) {
        const pr = await prRes.json();
        pullRequest = { created: true, number: pr.number, url: pr.html_url };
      } else {
        const errText = await prRes.text();
        pullRequest = { created: false, error: `HTTP ${prRes.status}: ${errText.slice(0, 160)}` };
      }
    }
    } catch (err) {
      pullRequest = { created: false, error: err.message };
    }

    const result = {
      success: true,
      changed: true,
      mode: 'github_branch_and_pr',
      commitSha: newCommitData.sha,
      message: commitMessage,
      branch: branchName,
      baseBranch,
      filesPushed: changedFiles.map(f => f.path),
      skippedProtected: [...unsafePaths, ...protectedWorkflows],
      pullRequest,
      timestamp: new Date().toISOString()
    };

    eventBus.emitEvent('github:commit_success', result);
    return result;
  }

  async listPullRequests(owner, repo, state = 'open') {
    if (!this.isConfigured()) return [];
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls?state=${state}`, {
      headers: this.getHeaders()
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map(pr => ({
      number: pr.number,
      title: pr.title,
      state: pr.state,
      url: pr.html_url,
      head: pr.head?.ref,
      base: pr.base?.ref
    }));
  }

  async createPullRequest({ owner, repo, title, body, head, base = 'main' }) {
    if (!this.isConfigured()) {
      throw new Error('GitHub não configurado: GITHUB_TOKEN ausente. Nenhum Pull Request foi criado.');
    }

    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body, head, base })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao criar Pull Request (${res.status}): ${errText.slice(0, 200)}`);
    }
    return await res.json();
  }

  // ------------------------------------------------------------------
  // Fase 4.4 — GitHub inteligente (revisão, conflitos e merge seguro)
  // ------------------------------------------------------------------

  _requireConfigured() {
    if (!this.isConfigured()) {
      throw new Error('GitHub não configurado: GITHUB_TOKEN ausente. Nenhuma operação foi executada.');
    }
  }

  /** Lê um PR com estado de mergeabilidade e metadados normalizados. */
  async getPullRequest(owner, repo, number) {
    this._requireConfigured();
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}`, {
      headers: this.getHeaders()
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Falha ao ler PR #${number} (${res.status}): ${errText.slice(0, 160)}`);
    }
    return normalizePullRequest(await res.json());
  }

  async getPullRequestFiles(owner, repo, number) {
    this._requireConfigured();
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}/files?per_page=100`, {
      headers: this.getHeaders()
    });
    if (!res.ok) return [];
    return (await res.json()).map(f => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      changes: f.changes
    }));
  }

  async getPullRequestReviews(owner, repo, number) {
    this._requireConfigured();
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`, {
      headers: this.getHeaders()
    });
    if (!res.ok) return [];
    return (await res.json()).map(r => ({
      user: r.user?.login,
      state: r.state,
      body: r.body || '',
      submittedAt: r.submitted_at
    }));
  }

  async getPullRequestComments(owner, repo, number) {
    this._requireConfigured();
    const [reviewRes, issueRes] = await Promise.all([
      fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}/comments?per_page=100`, { headers: this.getHeaders() }),
      fetch(`${this.apiBase}/repos/${owner}/${repo}/issues/${number}/comments?per_page=100`, { headers: this.getHeaders() })
    ]);
    const reviewComments = reviewRes.ok
      ? (await reviewRes.json()).map(c => ({
        user: c.user?.login,
        path: c.path,
        line: c.line || c.original_line || null,
        body: c.body || '',
        createdAt: c.created_at
      }))
      : [];
    const issueComments = issueRes.ok
      ? (await issueRes.json()).map(c => ({
        user: c.user?.login,
        body: c.body || '',
        createdAt: c.created_at
      }))
      : [];
    return { reviewComments, issueComments };
  }

  async getCommitChecks(owner, repo, sha) {
    this._requireConfigured();
    const [checksRes, statusRes] = await Promise.all([
      fetch(`${this.apiBase}/repos/${owner}/${repo}/commits/${sha}/check-runs?per_page=100`, { headers: this.getHeaders() }),
      fetch(`${this.apiBase}/repos/${owner}/${repo}/commits/${sha}/status`, { headers: this.getHeaders() })
    ]);
    const checkRuns = checksRes.ok ? (await checksRes.json()).check_runs || [] : [];
    const combined = statusRes.ok ? await statusRes.json() : { state: 'unknown', statuses: [] };
    return {
      checkRuns: checkRuns.map(c => ({
        name: c.name,
        status: c.status,
        conclusion: c.conclusion,
        url: c.html_url
      })),
      statuses: (combined.statuses || []).map(s => ({
        context: s.context,
        state: s.state,
        description: s.description
      })),
      combinedState: combined.state || 'unknown'
    };
  }

  /**
   * Revisão agregada e SOMENTE LEITURA de um PR. Não executa instruções
   * contidas em comentários (conteúdo de revisão é dado não confiável).
   * Devolve um veredito determinístico: ready | needs_work | blocked | unknown.
   */
  async reviewPullRequest(owner, repo, number, { requiredApprovals = 1 } = {}) {
    this._requireConfigured();
    const pr = await this.getPullRequest(owner, repo, number);
    const [files, reviews, comments, checks] = await Promise.all([
      this.getPullRequestFiles(owner, repo, number),
      this.getPullRequestReviews(owner, repo, number),
      this.getPullRequestComments(owner, repo, number),
      this.getCommitChecks(owner, repo, pr.headSha)
    ]);

    // Estado mais recente por revisor (evita contar APPROVED antigo após
    // um CHANGES_REQUESTED posterior).
    const latestByUser = new Map();
    for (const r of reviews) {
      if (!r.user) continue;
      latestByUser.set(r.user, r);
    }
    const latest = [...latestByUser.values()];
    const approvals = latest.filter(r => r.state === 'APPROVED').length;
    const changesRequested = latest.filter(r => r.state === 'CHANGES_REQUESTED').length;

    const failingChecks = checks.checkRuns.filter(c =>
      ['failure', 'timed_out', 'cancelled', 'action_required'].includes(c.conclusion)
    );
    const failedStatuses = checks.statuses.filter(s => s.state === 'failure' || s.state === 'error');
    const pendingChecks = checks.checkRuns.filter(c => c.status !== 'completed');
    const pendingStatuses = checks.statuses.filter(s => s.state === 'pending');

    const conflicts = pr.mergeable === false || pr.mergeableState === 'dirty';
    const reasons = [];

    if (pr.state !== 'open') reasons.push(`PR não está aberto (estado: ${pr.state}).`);
    if (pr.draft) reasons.push('PR está em rascunho (draft).');
    if (pr.mergeable === null) reasons.push('GitHub ainda calculando mergeabilidade.');
    if (conflicts) reasons.push('Conflitos de merge detectados.');
    if (failingChecks.length) reasons.push(`${failingChecks.length} check(s) com falha.`);
    if (failedStatuses.length) reasons.push(`${failedStatuses.length} status check(s) com falha.`);
    if (changesRequested > 0) reasons.push(`${changesRequested} revisor(es) solicitaram mudanças.`);
    if (approvals < requiredApprovals) reasons.push(`Aprovações insuficientes (${approvals}/${requiredApprovals}).`);
    if (pendingChecks.length || pendingStatuses.length) {
      reasons.push(`${pendingChecks.length + pendingStatuses.length} check(s) ainda pendentes.`);
    }

    let verdict = 'ready';
    if (pr.state !== 'open' || pr.mergeable === null) verdict = 'unknown';
    else if (conflicts || failingChecks.length || failedStatuses.length) verdict = 'blocked';
    else if (pr.draft || changesRequested > 0 || approvals < requiredApprovals || pendingChecks.length || pendingStatuses.length) {
      verdict = 'needs_work';
    }

    return {
      number,
      title: pr.title,
      state: pr.state,
      draft: pr.draft,
      headSha: pr.headSha,
      baseSha: pr.baseSha,
      head: pr.head,
      base: pr.base,
      mergeable: pr.mergeable,
      mergeableState: pr.mergeableState,
      conflicts,
      verdict,
      reasons,
      approvals,
      changesRequested,
      requiredApprovals,
      checks: {
        total: checks.checkRuns.length + checks.statuses.length,
        failing: failingChecks.length + failedStatuses.length,
        pending: pendingChecks.length + pendingStatuses.length,
        combinedState: checks.combinedState
      },
      files,
      commentCount: comments.reviewComments.length + comments.issueComments.length,
      reviewedAt: new Date().toISOString()
    };
  }

  /**
   * Pede ao GitHub para atualizar a branch do PR com a base (resolve
   * conflitos quando possível). Não usa force e não descarta commits.
   */
  async updatePullRequestBranch({ owner, repo, number, expectedHeadSha }) {
    this._requireConfigured();
    const body = {};
    if (expectedHeadSha) body.expected_head_sha = expectedHeadSha;
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}/update-branch`, {
      method: 'PUT',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (res.status === 202) {
      return { updated: true, pending: true, message: 'Atualização da branch solicitada ao GitHub.' };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        updated: false,
        message: data.message || `GitHub recusou atualizar a branch (${res.status}).`,
        requiresManualResolution: true
      };
    }
    return { updated: true, pending: false, message: data.message || 'Branch atualizada.' };
  }

  /**
   * Merge seguro e gateado:
   *  - exige autorização externa (`authorize`) quando fornecida;
   *  - rejeita se o PR não estiver `ready`;
   *  - envia `sha` esperado para impedir merge de head alterado;
   *  - nunca force push / nunca ignora checks.
   * Não faz merge parcial silencioso: se o GitHub recusar, retorna o motivo.
   */
  async mergePullRequest({
    owner, repo, number, method = 'squash',
    commitTitle, commitMessage, expectedHeadSha,
    requiredApprovals = 1, authorize = null
  }) {
    this._requireConfigured();
    if (!['merge', 'squash', 'rebase'].includes(method)) {
      throw new Error(`Método de merge inválido: ${method}`);
    }

    if (typeof authorize === 'function') {
      const gate = await authorize();
      if (!gate || gate.allowed !== true) {
        return {
          merged: false,
          blocked: true,
          reason: gate?.reason || 'Merge não autorizado pelo gate de permissões.',
          review: null
        };
      }
    }

    const review = await this.reviewPullRequest(owner, repo, number, { requiredApprovals });
    if (expectedHeadSha && review.headSha !== expectedHeadSha) {
      return {
        merged: false,
        blocked: true,
        reason: 'A head do PR mudou desde a revisão; merge abortado para não mesclar conteúdo não revisado.',
        review
      };
    }
    if (review.verdict !== 'ready') {
      return {
        merged: false,
        blocked: true,
        reason: `PR não está pronto para merge (veredito: ${review.verdict}).`,
        review
      };
    }

    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/pulls/${number}/merge`, {
      method: 'PUT',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        merge_method: method,
        sha: review.headSha,
        ...(commitTitle ? { commit_title: commitTitle } : {}),
        ...(commitMessage ? { commit_message: commitMessage } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.merged !== true) {
      return {
        merged: false,
        blocked: true,
        reason: data.message || `GitHub recusou o merge (${res.status}).`,
        review
      };
    }
    return {
      merged: true,
      sha: data.sha,
      message: data.message,
      review
    };
  }

  async addPullRequestComment(owner, repo, number, body) {
    this._requireConfigured();
    const res = await fetch(`${this.apiBase}/repos/${owner}/${repo}/issues/${number}/comments`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ body })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Falha ao comentar no PR #${number} (${res.status}): ${errText.slice(0, 160)}`);
    }
    return await res.json();
  }

  /**
   * Cria um commit em uma branch JÁ EXISTENTE e faz fast-forward da ref.
   * Usado para corrigir PRs abertos (ex.: PR #8) sem force push e sem
   * reescrever histórico. Se a ref não puder avançar, falha e não altera nada.
   */
  async commitToExistingBranch({ owner, repo, branch, files = [], deletions = [], message }) {
    this._requireConfigured();
    if (!branch || branch === 'main' || branch === 'master') {
      throw new Error('commitToExistingBranch recusa escrever diretamente na branch principal.');
    }

    const refRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/ref/heads/${branch}`, {
      headers: this.getHeaders()
    });
    if (!refRes.ok) throw new Error(`Branch '${branch}' não encontrada (${refRes.status}).`);
    const headSha = (await refRes.json()).object.sha;

    const commitRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/commits/${headSha}`, {
      headers: this.getHeaders()
    });
    if (!commitRes.ok) throw new Error(`Falha ao ler commit ${headSha.slice(0, 8)}.`);
    const baseTreeSha = (await commitRes.json()).tree.sha;

    const treeRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`, {
      headers: this.getHeaders()
    });
    const existing = treeRes.ok ? await treeRes.json() : { tree: [] };
    const remoteBlobs = new Map(
      (existing.tree || []).filter(i => i.type === 'blob').map(i => [i.path, i.sha])
    );

    const safeFiles = files.filter(f => isSafeRepoPath(f.path));
    const blocked = files.filter(f => !isSafeRepoPath(f.path)).map(f => f.path);
    const changed = safeFiles.filter(f => remoteBlobs.get(f.path) !== computeGitBlobSha(f.content));
    const removals = deletions.filter(p => remoteBlobs.has(p));

    if (changed.length === 0 && removals.length === 0) {
      return {
        changed: false,
        branch,
        commitSha: headSha,
        filesPushed: [],
        deleted: [],
        blocked,
        message: 'Nenhuma alteração real; commit não criado.'
      };
    }

    const treeItems = [];
    for (const file of changed) {
      const blobRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/blobs`, {
        method: 'POST',
        headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: file.content, encoding: 'utf-8' })
      });
      if (!blobRes.ok) throw new Error(`Falha ao criar blob de '${file.path}'.`);
      const blob = await blobRes.json();
      treeItems.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    for (const p of removals) {
      treeItems.push({ path: p, mode: '100644', type: 'blob', sha: null });
    }

    const createTree = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/trees`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ base_tree: baseTreeSha, tree: treeItems })
    });
    if (!createTree.ok) {
      const errText = await createTree.text();
      throw new Error(`Falha ao criar árvore (${createTree.status}): ${errText.slice(0, 160)}`);
    }
    const newTree = await createTree.json();

    const newCommitRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/commits`, {
      method: 'POST',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message || `chore(walker-ia): ${changed.length} arquivo(s) corrigido(s)`,
        tree: newTree.sha,
        parents: [headSha]
      })
    });
    if (!newCommitRes.ok) throw new Error('Falha ao criar commit.');
    const newCommit = await newCommitRes.json();

    // Atualização fast-forward apenas. force=false garante que o Git rejeite
    // qualquer tentativa de reescrever a branch.
    const patchRes = await fetch(`${this.apiBase}/repos/${owner}/${repo}/git/refs/heads/${branch}`, {
      method: 'PATCH',
      headers: { ...this.getHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ sha: newCommit.sha, force: false })
    });
    if (!patchRes.ok) {
      const errText = await patchRes.text();
      throw new Error(`Falha ao avançar a branch '${branch}' sem force (${patchRes.status}): ${errText.slice(0, 160)}`);
    }

    eventBus.emitEvent('github:branch_commit', {
      owner, repo, branch, commitSha: newCommit.sha,
      files: changed.map(f => f.path), deleted: removals
    });

    return {
      changed: true,
      branch,
      commitSha: newCommit.sha,
      previousHeadSha: headSha,
      filesPushed: changed.map(f => f.path),
      deleted: removals,
      blocked
    };
  }
}

function normalizePullRequest(pr) {
  return {
    number: pr.number,
    title: pr.title,
    state: pr.state,
    draft: Boolean(pr.draft),
    mergeable: typeof pr.mergeable === 'boolean' ? pr.mergeable : null,
    mergeableState: pr.mergeable_state || 'unknown',
    head: pr.head?.ref,
    headSha: pr.head?.sha,
    base: pr.base?.ref,
    baseSha: pr.base?.sha,
    commits: pr.commits,
    changedFiles: pr.changed_files,
    additions: pr.additions,
    deletions: pr.deletions,
    createdAt: pr.created_at,
    updatedAt: pr.updated_at,
    htmlUrl: pr.html_url
  };
}


export const githubConnector = new GitHubConnector();
