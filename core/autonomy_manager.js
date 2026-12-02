import { eventBus } from './events.js';

export const AUTONOMY_LEVELS = {
  RESTRICTED: 'restricted', // Exige aprovação para qualquer ação
  BALANCED: 'balanced',     // Executa análise e correções; pede aprovação para push
  HIGH: 'high'              // Executa todo o pipeline automaticamente (padrão Walker IA)
};

export class AutonomyManager {
  constructor(level = AUTONOMY_LEVELS.HIGH) {
    this.level = level;
    this.pendingApprovals = new Map();
    this.actionHistory = [];
  }

  setLevel(newLevel) {
    if (Object.values(AUTONOMY_LEVELS).includes(newLevel)) {
      this.level = newLevel;
      eventBus.emitEvent('autonomy:level_changed', { level: this.level });
    }
  }

  async checkPermission(action, metadata = {}) {
    // 1. REGRA ABSOLUTA — ROBLOX STUDIO
    if (action.includes('roblox_studio') || metadata?.target === 'roblox_studio' || metadata?.command?.toLowerCase().includes('robloxstudio')) {
      const errorMsg = 'VIOLAÇÃO DE DIRETRIZ: Interação com Roblox Studio é terminantemente proibida.';
      eventBus.emitEvent('security:violation', { reason: errorMsg, action, metadata });
      throw new Error(errorMsg);
    }

    // 2. Proteção contra vazamento de credenciais
    if (action === 'git:commit' || action === 'git:push') {
      const leakedSecret = this.scanForSecrets(metadata.files || []);
      if (leakedSecret) {
        const errorMsg = `BLOQUEIO DE SEGURANÇA: Chave secreta potencial detectada em ${leakedSecret.file}. Envio barrado.`;
        eventBus.emitEvent('security:leak_prevented', { errorMsg, details: leakedSecret });
        throw new Error(errorMsg);
      }
    }

    // 3. Avaliação de nível de autonomia
    if (this.level === AUTONOMY_LEVELS.HIGH) {
      // Alto nível de autonomia: autoriza automaticamente operações rotineiras
      this.recordAction(action, metadata, true);
      return { allowed: true, reason: 'Operação autorizada pelo modo de Alta Autonomia.' };
    }

    if (this.level === AUTONOMY_LEVELS.BALANCED) {
      if (action === 'git:push' || action === 'deploy:publish') {
        return this.requestApproval(action, metadata);
      }
      this.recordAction(action, metadata, true);
      return { allowed: true, reason: 'Operação rotineira permitida em modo balanceado.' };
    }

    // Modo restrito
    return this.requestApproval(action, metadata);
  }

  scanForSecrets(files) {
    const SECRET_PATTERNS = [
      /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{36}/, // GitHub token
      /AIzaSy[A-Za-z0-9\\-_]{33}/,                 // Google API Key
      /sk-[A-Za-z0-9]{48}/,                        // OpenAI Key
      /xox[baprs]-[A-Za-z0-9]{10,48}/,             // Slack token
      /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/  // JWT Token
    ];

    for (const file of files) {
      const content = file.content || '';
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.test(content)) {
          return { file: file.path, pattern: pattern.toString() };
        }
      }
    }
    return null;
  }

  requestApproval(action, metadata) {
    const approvalId = `appr_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    const request = {
      id: approvalId,
      action,
      metadata,
      status: 'pending',
      timestamp: new Date().toISOString()
    };
    this.pendingApprovals.set(approvalId, request);
    eventBus.emitEvent('approval:required', request);
    return { allowed: false, approvalRequired: true, approvalId };
  }

  resolveApproval(approvalId, approved) {
    const request = this.pendingApprovals.get(approvalId);
    if (!request) return false;
    request.status = approved ? 'approved' : 'rejected';
    this.pendingApprovals.delete(approvalId);
    eventBus.emitEvent('approval:resolved', request);
    return approved;
  }

  recordAction(action, metadata, allowed) {
    this.actionHistory.push({
      timestamp: new Date().toISOString(),
      action,
      metadata,
      allowed
    });
    if (this.actionHistory.length > 500) this.actionHistory.shift();
  }
}

export const autonomyManager = new AutonomyManager();
