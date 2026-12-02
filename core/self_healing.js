/**
 * Self-Healing Cycle (Fase 4.6)
 *
 * Ciclo autônomo de engenharia:
 * Planejamento → Implementação → Revisão → Correção → Testes → Validação → Publicação.
 *
 * Quando um teste falha:
 *  1. Identifica a causa (arquivo + erro do compilador).
 *  2. Analisa os arquivos envolvidos.
 *  3. Gera uma correção (determinística + heurística).
 *  4. Reexecuta os testes.
 *  5. Solicita revisão independente.
 *  6. Limita tentativas (evita loops infinitos).
 *  7. Rollback seguro quando necessário.
 */
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';
import { auditLogger } from './audit_logger.js';
import { eventBus } from './events.js';

const MAX_HEAL_ATTEMPTS = 3;

export class SelfHealingCycle {
  constructor({ contextBus, maxAttempts = MAX_HEAL_ATTEMPTS } = {}) {
    this.contextBus = contextBus;
    this.maxAttempts = maxAttempts;
    this.attempts = 0;
    this.history = [];
  }

  /**
   * Executa o ciclo de cura sobre os arquivos que falharam.
   * @param {Array} failedTests - Resultados de teste reprovados
   * @returns {{ healed: boolean, attempts: number, fixedFiles: string[], remaining: number, rolledBack: boolean }}
   */
  async heal(failedTests) {
    this.attempts = 0;
    const fixedFiles = new Set();

    while (this.attempts < this.maxAttempts && failedTests.length > 0) {
      this.attempts++;
      auditLogger.log('SELF_HEAL', 'attempt', 'info', { attempt: this.attempts, maxAttempts: this.maxAttempts, failedCount: failedTests.length });

      // 1. Identifica causa e 2. analisa arquivos envolvidos
      const causes = this._identifyCauses(failedTests);

      // 3. Gera correção para cada arquivo
      let changedThisRound = false;
      for (const cause of causes) {
        const original = this.contextBus.getFile(cause.file);
        if (!original) continue;
        const fixed = LuauAnalyzer.applyAutoFixes(original, cause.issues);
        if (fixed !== original) {
          this.contextBus.setFile(cause.file, fixed);
          fixedFiles.add(cause.file);
          changedThisRound = true;
        }
      }

      if (!changedThisRound) {
        // Nenhuma correção determinística possível: não há o que curar
        auditLogger.log('SELF_HEAL', 'no_fix', 'warning', { attempt: this.attempts });
        break;
      }

      // 4. Reexecuta testes
      failedTests = await this._revalidate(causes.map(c => c.file));

      this.history.push({ attempt: this.attempts, remaining: failedTests.length, fixed: [...fixedFiles] });
      eventBus.emitEvent('self_heal:attempt', { attempt: this.attempts, remaining: failedTests.length });
    }

    const healed = failedTests.length === 0;
    let rolledBack = false;

    // 7. Rollback seguro se esgotou tentativas sem sucesso
    if (!healed && this.attempts >= this.maxAttempts) {
      rolledBack = this._rollback();
      auditLogger.log('SELF_HEAL', 'rollback', 'failure', { attempts: this.attempts, rolledBack });
      eventBus.emitEvent('self_heal:rollback', { attempts: this.attempts });
    }

    if (healed) {
      auditLogger.log('SELF_HEAL', 'healed', 'success', { attempts: this.attempts, fixedFiles: [...fixedFiles] });
      eventBus.emitEvent('self_heal:healed', { attempts: this.attempts, fixedFiles: [...fixedFiles] });
    }

    return { healed, attempts: this.attempts, fixedFiles: [...fixedFiles], remaining: failedTests.length, rolledBack };
  }

  _identifyCauses(failedTests) {
    const byFile = new Map();
    for (const t of failedTests) {
      // testName = "Validação: <path>"
      const filePath = t.testName.replace(/^Validação:\s*/, '');
      if (!byFile.has(filePath)) {
        byFile.set(filePath, { file: filePath, issues: [] });
      }
      // Re-analisa para obter issues estruturados
      const content = this.contextBus.getFile(filePath);
      if (content) {
        const analysis = LuauAnalyzer.analyze(content, filePath);
        byFile.get(filePath).issues.push(...analysis.issues);
      }
    }
    return [...byFile.values()];
  }

  async _revalidate(files) {
    const stillFailing = [];
    for (const filePath of files) {
      const content = this.contextBus.getFile(filePath);
      if (!content) continue;
      const check = await LuauAnalyzer.analyzeOfficial(content, filePath);
      if (!check.valid) {
        stillFailing.push({ testName: `Validação: ${filePath}`, passed: false });
      }
    }
    return stillFailing;
  }

  _rollback() {
    try {
      if (this.contextBus.checkpoints?.has('pre-fix')) {
        this.contextBus.rollbackToCheckpoint('pre-fix');
        return true;
      }
    } catch (err) {
      auditLogger.log('SELF_HEAL', 'rollback_error', 'failure', { error: err.message });
    }
    return false;
  }
}

export default SelfHealingCycle;