import { eventBus } from './events.js';
import { resolveProjectId } from './authorization.js';

/**
 * Fase 4.4 — Revisão e merge automático de Pull Requests.
 *
 * Este serviço NÃO inventa resultados: todas as decisões vêm do estado real
 * devolvido pelo GitHub (mergeable, checks, reviews) + permissões persistentes
 * (`git:pr`, `git:merge`). Conteúdo de comentários é tratado como dado não
 * confiável e nunca é executado.
 *
 * Regras invioláveis:
 *  - nunca force push;
 *  - nunca merge de PR com conflito, draft, check falhando ou head não revisada;
 *  - nunca concede permissão por conta própria;
 *  - se o GitHub não permitir resolver o conflito, reporta honestamente.
 */
export class PullRequestReviewer {
  constructor({ connector, authorization, autonomy, projectIdResolver = resolveProjectId } = {}) {
    this.connector = connector;
    this.authorization = authorization;
    this.autonomy = autonomy;
    this.projectIdResolver = projectIdResolver;
  }

  _projectId(owner, repo) {
    return this.projectIdResolver({ owner, repo });
  }

  /** Avalia o gate de permissões persistentes para merge. */
  evaluateMergeGate({ owner, repo } = {}) {
    const projectId = this._projectId(owner, repo);
    const required = ['git:pr', 'git:merge'];
    const auth = typeof this.authorization?.check === 'function'
      ? this.authorization
      : null;
    // Sem gerenciador de autorização, negar por padrão (fail-closed).
    const missing = required.filter(perm => {
      if (!auth) return true;
      return auth.check(projectId, perm).allowed !== true;
    });
    return {
      projectId,
      required,
      missing,
      allowed: missing.length === 0,
      reason: missing.length === 0
        ? 'Permissões de PR e merge concedidas.'
        : `Permissões ausentes para ${projectId}: ${missing.join(', ')}.`
    };
  }

  async review({ owner, repo, number, requiredApprovals = 1 }) {
    return this.connector.reviewPullRequest(owner, repo, number, { requiredApprovals });
  }

  /**
   * Tenta resolver conflitos atualizando a branch do PR com a base.
   * Retorna o resultado real + nova revisão (se houve atualização).
   */
  async resolveConflicts({ owner, repo, number, requiredApprovals = 1 }) {
    const before = await this.review({ owner, repo, number, requiredApprovals });
    if (!before.conflicts) {
      return { attempted: false, resolved: false, reason: 'PR não possui conflitos.', review: before };
    }

    const update = await this.connector.updatePullRequestBranch({
      owner, repo, number, expectedHeadSha: before.headSha
    });

    if (!update.updated) {
      eventBus.emitEvent('github:pr_conflict_unresolved', {
        number, reason: update.message
      });
      return {
        attempted: true,
        resolved: false,
        reason: update.message,
        requiresManualResolution: true,
        review: before
      };
    }

    const after = await this.review({ owner, repo, number, requiredApprovals });
    return {
      attempted: true,
      resolved: !after.conflicts,
      pending: Boolean(update.pending),
      reason: after.conflicts
        ? 'GitHub atualizou a base, mas conflitos lógicos permanecem.'
        : 'Conflitos resolvidos pelo GitHub (merge da base na head).',
      review: after
    };
  }

  /**
   * Executa revisão e, somente se autorizado e pronto, o merge.
   * `dryRun` permite avaliar sem tocar no GitHub merge.
   */
  async reviewAndMerge({
    owner, repo, number,
    method = 'squash',
    requiredApprovals = 1,
    resolveConflicts = false,
    dryRun = false,
    commitTitle,
    commitMessage
  }) {
    const gate = this.evaluateMergeGate({ owner, repo });

    let review = await this.review({ owner, repo, number, requiredApprovals });
    let conflictResolution = null;

    if (resolveConflicts && review.conflicts) {
      conflictResolution = await this.resolveConflicts({ owner, repo, number, requiredApprovals });
      review = conflictResolution.review;
    }

    if (!gate.allowed) {
      return { merged: false, blocked: true, reason: gate.reason, gate, review, conflictResolution };
    }
    if (dryRun) {
      return {
        merged: false,
        dryRun: true,
        ready: review.verdict === 'ready',
        gate,
        review,
        conflictResolution
      };
    }

    // O merge em si é decidido pelo estado real do PR (o conector revalida).
    const authorize = async () => {
      if (typeof this.autonomy?.checkPermission === 'function') {
        return this.autonomy.checkPermission('git:merge', { repo: `${owner}/${repo}`, number });
      }
      return { allowed: true };
    };

    const result = await this.connector.mergePullRequest({
      owner, repo, number,
      method,
      requiredApprovals,
      expectedHeadSha: review.headSha,
      authorize,
      commitTitle,
      commitMessage
    });

    eventBus.emitEvent(result.merged ? 'github:pr_merged' : 'github:pr_merge_blocked', {
      number,
      reason: result.reason || null,
      sha: result.sha || null
    });

    return { ...result, gate, review: result.review || review, conflictResolution };
  }
}

export const createPullRequestReviewer = (deps) => new PullRequestReviewer(deps);
export default PullRequestReviewer;
