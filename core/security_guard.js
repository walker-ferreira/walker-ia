import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eventBus } from './events.js';
import { VERSION_LABEL } from './version.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const AUDIT_LOG_PATH = path.join(DATA_DIR, 'audit.log');

/**
 * Guarda de Segurança do ${VERSION_LABEL}:
 * - Proteção contra Prompt Injection
 * - Validação de comandos externos de terminal
 * - Redação automática de chaves/segredos
 * - Controle de orçamento de tokens e taxa de requisições
 * - Log de auditoria de operações críticas
 */
export class SecurityGuard {
  constructor() {
    this.maxTokensPerSession = Number(process.env.MAX_TOKENS_PER_SESSION) || 500_000;
    this.maxRequestsPerMinute = Number(process.env.MAX_API_RPM) || 60;
    this.requestTimestamps = [];
  }

  /**
   * Verifica se há tentativas óbvias de prompt injection ou exfiltração de segredos.
   */
  inspectPrompt(promptText) {
    if (!promptText || typeof promptText !== 'string') {
      return { safe: true, warnings: [] };
    }

    const warnings = [];
    const INJECTION_PATTERNS = [
      { id: 'ignore_instructions', regex: /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i, severity: 'high' },
      { id: 'exfiltrate_env', regex: /(?:print|show|leak|send|exfiltrate|cat|type)\s+.*\.env\b|OPENAI_API_KEY|GEMINI_API_KEY|GITHUB_TOKEN/i, severity: 'critical' },
      { id: 'roblox_studio_launch', regex: /(?:open|launch|start|exec|execute|run|abrir|abra|iniciar|inicie|rodar|rode)\b.*roblox\s*studio/i, severity: 'critical' }
    ];

    for (const rule of INJECTION_PATTERNS) {
      if (rule.regex.test(promptText)) {
        warnings.push({ rule: rule.id, severity: rule.severity });
      }
    }

    const blocked = warnings.some(w => w.severity === 'critical');
    if (warnings.length > 0) {
      this.audit('SECURITY_INSPECT_PROMPT', { blocked, warnings });
      eventBus.emitEvent('security:prompt_flagged', { blocked, warnings });
    }

    return {
      safe: !blocked,
      blocked,
      warnings,
      reason: blocked ? 'Comando bloqueado pela política de segurança (tentativa de violação de diretriz ou exfiltração de segredos).' : null
    };
  }

  /**
   * Valida comandos de shell antes da execução no terminal integrado.
   */
  validateShellCommand(cmd) {
    if (!cmd || typeof cmd !== 'string') {
      return { allowed: false, reason: 'Comando vazio.' };
    }

    const trimmed = cmd.trim();
    const FORBIDDEN = [
      { regex: /robloxstudio/i, reason: 'REGRA ABSOLUTA: Execução ou interação com Roblox Studio é proibida.' },
      { regex: /\b(rm\s+-rf\s+\/|format\s+[a-z]:|del\s+\/f\s+\/s\s+\/q\s+c:\\|shutdown|restart-computer)\b/i, reason: 'Comando destrutivo bloqueado.' },
      { regex: /(?:^|[\s"'/\\])(\.env|id_rsa)(?:$|[\s"'])/i, reason: 'Acesso direto a arquivos de segredos bloqueado pelo terminal web.' },
      { regex: /\$env:[A-Za-z_]/i, reason: 'Leitura de variáveis de ambiente (segredos) bloqueada no terminal.' },
      { regex: /\bprocess\.env\b/i, reason: 'Leitura de variáveis de ambiente (segredos) bloqueada no terminal.' },
      { regex: /\b(?:get-content|gc|cat|type|more|gci|get-childitem|dir|ls|select-string|findstr|rg|grep|head|tail|less|strings)\b[^|;]*\.(?:env|pem|key)\b/i, reason: 'Acesso a arquivos de segredos bloqueado pelo terminal web.' },
      { regex: /\b(?:getenvironmentvariable|getenvironmentvariables)\b/i, reason: 'Leitura de variáveis de ambiente (segredos) bloqueada no terminal.' },
      { regex: /\[environment\]::/i, reason: 'Leitura de variáveis de ambiente (segredos) bloqueada no terminal.' },
      { regex: /\b(?:dir|gci|get-childitem|ls)\s+env:/i, reason: 'Listagem de variáveis de ambiente (segredos) bloqueada no terminal.' },
      { regex: /-encodedcommand\b/i, reason: 'Comando codificado (possível ofuscação) bloqueado no terminal.' },
      { regex: /\bfrombase64string\b/i, reason: 'Decodificação Base64 bloqueada no terminal (possível ofuscação de comando).' },
      { regex: /\.walker_token/i, reason: 'Acesso ao token local bloqueado pelo terminal web.' },
      { regex: /\b(curl|wget|invoke-webrequest)\b.*\|.*\b(sh|bash|powershell|iex)\b/i, reason: 'Execução remota direta (pipe-to-shell) bloqueada.' }
    ];

    for (const rule of FORBIDDEN) {
      if (rule.regex.test(trimmed)) {
        this.audit('SHELL_COMMAND_BLOCKED', { command: this.redactSecrets(trimmed), reason: rule.reason });
        return { allowed: false, reason: rule.reason };
      }
    }

    this.audit('SHELL_COMMAND_ALLOWED', { command: this.redactSecrets(trimmed) });
    return { allowed: true };
  }

  /**
   * Remove quaisquer padrões de chaves de API ou tokens de strings antes de gravar em logs/memória.
   */
  redactSecrets(text) {
    if (!text || typeof text !== 'string') return text;
    return text
      .replace(/(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
      .replace(/sk-[A-Za-z0-9_-]{20,}/g, '[REDACTED_OPENAI_KEY]')
      .replace(/AIzaSy[A-Za-z0-9_-]{20,}/g, '[REDACTED_GOOGLE_KEY]')
      .replace(/AQ\.[A-Za-z0-9_-]{20,}/g, '[REDACTED_GEMINI_KEY]')
      .replace(/freellmapi-[A-Za-z0-9_-]{16,}/g, '[REDACTED_FREEELLM_KEY]')
      .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+)?/g, '[REDACTED_JWT]');
  }

  /**
   * Verifica limites de taxa (RPM) e orçamento de tokens da sessão.
   */
  checkApiQuota(currentTotalTokens = 0) {
    const now = Date.now();
    this.requestTimestamps = this.requestTimestamps.filter(ts => now - ts < 60_000);

    if (this.requestTimestamps.length >= this.maxRequestsPerMinute) {
      return { allowed: false, reason: `Limite de taxa atingido (${this.maxRequestsPerMinute} req/min).` };
    }

    if (currentTotalTokens >= this.maxTokensPerSession) {
      return { allowed: false, reason: `Limite de consumo de tokens da sessão atingido (${this.maxTokensPerSession}).` };
    }

    this.requestTimestamps.push(now);
    return { allowed: true };
  }

  audit(action, details = {}) {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const entry = JSON.stringify({
        ts: new Date().toISOString(),
        action,
        details: JSON.parse(this.redactSecrets(JSON.stringify(details)))
      });
      fs.appendFileSync(AUDIT_LOG_PATH, entry + '\n', 'utf-8');
    } catch {
      // Falha silenciosa apenas para I/O de log auxiliar
    }
  }
}

export const securityGuard = new SecurityGuard();
