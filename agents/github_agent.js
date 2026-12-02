import { BaseAgent } from './base_agent.js';
import { githubConnector } from '../connectors/github_connector.js';
import { autonomyManager } from '../core/autonomy_manager.js';
import { eventBus } from '../core/events.js';

const MAX_PUSH_RETRIES = 3;
const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 30000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetryablePushError(err) {
  const msg = String(err?.message || err || '');
  if (/timeout|ETIMEDOUT|ECONNRESET|fetch failed|aborted|network/i.test(msg)) return true;
  if (/5\d\d|server error|bad gateway|service unavailable/i.test(msg)) return true;
  if (/429|rate limit|too many requests/i.test(msg)) return true;
  return false;
}

export class GitHubAgent extends BaseAgent {
  constructor() {
    super('GITHUB_AGENT', 'Gerenciador de Versionamento e GitHub');
  }

  isConfigured() {
    return githubConnector.isConfigured();
  }

  async syncAndPush({ owner = 'user', repo = 'walker-project', branch = 'main', message, contextBus, taskId = '' }) {
    return this.run(`Sincronizar e Enviar para GitHub (${repo})`, async () => {
      const filesToPush = contextBus.getAllFiles();

      // Checagem de autonomia e validação de segurança contra vazamentos
      const commitPerm = await autonomyManager.checkPermission('git:commit', { repo, files: filesToPush });
      if (!commitPerm.allowed) throw new Error(commitPerm.reason || 'Commit não autorizado.');
      const pushPerm = await autonomyManager.checkPermission('git:push', { repo, branch });
      if (!pushPerm.allowed) throw new Error(pushPerm.reason || 'Push não autorizado.');

      const commitMessage = message || `feat(walker-ia): atualização automática com ${contextBus.appliedFixes.length} correções e testes validados`;

      // Fase 4.4: retry com backoff exponencial para falhas de rede/servidor
      let pushResult = null;
      let lastError = null;
      for (let attempt = 0; attempt <= MAX_PUSH_RETRIES; attempt++) {
        try {
          pushResult = await githubConnector.commitAndPushFiles({
            owner,
            repo,
            branch,
            files: filesToPush,
            message: commitMessage,
            taskId
          });
          break;
        } catch (err) {
          lastError = err;
          if (!isRetryablePushError(err) || attempt === MAX_PUSH_RETRIES) throw err;
          const backoff = Math.min(BASE_BACKOFF_MS * Math.pow(2, attempt), MAX_BACKOFF_MS);
          const jitter = Math.floor(Math.random() * 500);
          eventBus.emitEvent('github:push_retry', {
            taskId, attempt: attempt + 1, maxRetries: MAX_PUSH_RETRIES,
            backoffMs: backoff + jitter, error: err.message
          });
          await sleep(backoff + jitter);
        }
      }

      contextBus.gitStatus.lastCommit = pushResult.commitSha;
      contextBus.gitStatus.remoteSynced = Boolean(pushResult.changed);

      const skipped = pushResult.skippedProtected?.length
        ? ` ${pushResult.skippedProtected.length} arquivo(s) protegido(s) ignorado(s) (segredos, dados locais ou workflows).`
        : '';

      if (!pushResult.changed) {
        return {
          summary: `Nenhuma alteração real detectada; nenhum commit foi criado.${skipped}`,
          details: pushResult
        };
      }

      const prInfo = pushResult.pullRequest?.created
        ? `PR #${pushResult.pullRequest.number} aberto: ${pushResult.pullRequest.url}`
        : `PR não aberto (${pushResult.pullRequest?.error || 'motivo desconhecido'}).`;

      return {
        summary: `${pushResult.filesPushed.length} arquivo(s) enviados para a branch '${pushResult.branch}'. ${prInfo}${skipped}`,
        details: pushResult
      };
    }, contextBus);
  }

  async fetchRepoTree(owner, repo, branch = 'main') {
    return this.run(`Carregar Repositório ${owner}/${repo}`, async () => {
      const files = await githubConnector.fetchRepoTree(owner, repo, branch);
      return {
        summary: `${files.length} arquivos carregados de ${owner}/${repo}`,
        files
      };
    });
  }
}

export const githubAgent = new GitHubAgent();
