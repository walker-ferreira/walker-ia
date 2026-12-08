/**
 * Self-Correction Cycle (Phase 3)
 *
 * Implements controlled auto-correction loop:
 * Code -> Test -> Failure -> Diagnosis -> Fix -> Retest -> Review
 *
 * Features:
 * - Attempt limits with checkpoints
 * - Preservation of work on unsolvable problems
 * - Real blocker recording (no infinite loops)
 * - Evidence-based validation
 */

import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';
import { resilienceManager } from './resilience.js';
import { failureRecovery } from './failure_recovery.js';
import { aiConnector } from '../connectors/ai_connector.js';
import { ToolRegistry } from './tool_registry.js';

const DIAGNOSIS_SCHEMA = `{
  "rootCause": "string",
  "category": "syntax|logic|dependency|runtime|test|security|performance",
  "severity": "critical|major|minor",
  "affectedFiles": ["string"],
  "suggestedFixes": [
    { "file": "string", "description": "string", "confidence": 0.0, "type": "replace|insert|delete|modify" }
  ],
  "requiresHumanIntervention": false,
  "blockerReason": null
}`;

const FIX_SCHEMA = `{
  "changes": [
    { "file": "string", "action": "replace|insert|delete|modify", "content": "string", "lineStart": 0, "lineEnd": 0, "rationale": "string" }
  ],
  "summary": "string",
  "confidence": 0.0,
  "validationRequired": true
}`;

export class SelfCorrectionCycle {
  constructor() {
    this.activeCycles = new Map();
    this.maxAttempts = 3;
    this.checkpointPrefix = 'self_correction_';
  }

  async runCorrectionCycle({ codeGeneration, testCommand, workspaceRoot, context = {}, maxAttempts = this.maxAttempts }) {
    const cycleId = `correction_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const startTime = Date.now();

    const cycleState = {
      cycleId,
      workspaceRoot,
      context,
      maxAttempts,
      attempts: [],
      currentCode: codeGeneration,
      status: 'running',
      startedAt: new Date().toISOString()
    };

    this.activeCycles.set(cycleId, cycleState);

    try {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (context.signal?.aborted) {
          throw new Error('Ciclo cancelado pelo operador.');
        }

        resilienceManager.checkpointGuard(cycleId, `attempt_${attempt}_start`);

        const attemptResult = await this.executeAttempt(cycleState, attempt, testCommand);
        cycleState.attempts.push(attemptResult);

        if (attemptResult.status === 'success') {
          cycleState.status = 'completed';
          cycleState.completedAt = new Date().toISOString();
          cycleState.totalDurationMs = Date.now() - startTime;
          cycleState.finalCode = attemptResult.code;

          await this.recordCycleHistory(cycleState);

          return {
            ok: true,
            cycleId,
            attempts: attempt,
            finalCode: attemptResult.code,
            testResults: attemptResult.testResults,
            evidence: attemptResult.evidence,
            totalDurationMs: cycleState.totalDurationMs
          };
        }

        if (attempt < maxAttempts) {
          const diagnosis = await this.diagnoseFailure(attemptResult, cycleState);
          if (diagnosis.requiresHumanIntervention || diagnosis.blockerReason) {
            cycleState.status = 'blocked';
            cycleState.blockerReason = diagnosis.blockerReason || 'Intervenção humana necessária';
            cycleState.diagnosis = diagnosis;
            await this.recordCycleHistory(cycleState);
            return {
              ok: false,
              cycleId,
              status: 'blocked',
              blockerReason: cycleState.blockerReason,
              diagnosis,
              attempts: cycleState.attempts,
              partialCode: cycleState.currentCode
            };
          }

          const fixResult = await this.applyFix(diagnosis, cycleState);
          if (!fixResult.ok) {
            cycleState.status = 'fix_failed';
            cycleState.lastError = fixResult.error;
            continue;
          }

          cycleState.currentCode = fixResult.fixedCode;
        }
      }

      cycleState.status = 'max_attempts_exceeded';
      cycleState.completedAt = new Date().toISOString();
      cycleState.totalDurationMs = Date.now() - startTime;
      await this.recordCycleHistory(cycleState);

      return {
        ok: false,
        cycleId,
        status: 'max_attempts_exceeded',
        attempts: cycleState.attempts,
        partialCode: cycleState.currentCode,
        lastError: cycleState.attempts[cycleState.attempts.length - 1]?.error
      };
    } catch (err) {
      cycleState.status = 'error';
      cycleState.error = err.message;
      cycleState.failedAt = new Date().toISOString();
      await this.recordCycleHistory(cycleState);
      throw err;
    } finally {
      this.activeCycles.delete(cycleId);
    }
  }

  async executeAttempt(cycleState, attemptNumber, testCommand) {
    const attemptStart = Date.now();
    const { workspaceRoot, currentCode, context } = cycleState;

    const toolRegistry = new ToolRegistry(workspaceRoot);

    try {
      if (currentCode?.files) {
        for (const file of currentCode.files) {
          if (file.content) {
            await toolRegistry.execute('write_file', { path: file.path, content: file.content });
          }
        }
      }

      const testResult = await this.runTests(testCommand, workspaceRoot, context);

      const evidence = {
        attemptNumber,
        filesWritten: currentCode?.files?.map(f => f.path) || [],
        testCommand,
        testExitCode: testResult.exitCode,
        testStdout: testResult.stdout,
        testStderr: testResult.stderr,
        durationMs: Date.now() - attemptStart
      };

      if (testResult.exitCode === 0 && !testResult.stderr.includes('FAIL')) {
        return {
          attemptNumber,
          status: 'success',
          code: currentCode,
          testResults: testResult,
          evidence,
          durationMs: Date.now() - attemptStart
        };
      }

      return {
        attemptNumber,
        status: 'failed',
        code: currentCode,
        testResults: testResult,
        error: `Testes falharam (exit code: ${testResult.exitCode}): ${testResult.stderr || testResult.stdout}`,
        evidence,
        durationMs: Date.now() - attemptStart
      };
    } catch (err) {
      return {
        attemptNumber,
        status: 'error',
        code: currentCode,
        error: err.message,
        evidence: { attemptNumber, error: err.message, durationMs: Date.now() - attemptStart },
        durationMs: Date.now() - attemptStart
      };
    }
  }

  async runTests(testCommand, workspaceRoot, context) {
    const { executeTool } = await import('./tool_executor.js');

    if (testCommand) {
      return await executeTool({
        tool: 'run_command',
        args: { command: testCommand, cwd: workspaceRoot, timeoutMs: 60000 }
      }, workspaceRoot);
    }

    const pkgPath = `${workspaceRoot}/package.json`;
    const fs = await import('node:fs');
    if (fs.existsSync(pkgPath)) {
      return await executeTool({
        tool: 'run_command',
        args: { command: 'npm test', cwd: workspaceRoot, timeoutMs: 60000 }
      }, workspaceRoot);
    }

    return { exitCode: 0, stdout: 'Nenhum teste configurado', stderr: '' };
  }

  async diagnoseFailure(attemptResult, cycleState) {
    const { testResults, code, error } = attemptResult;

    try {
      const prompt = [
        `Diagnostique a falha nos testes e proponha correções.`,
        `Erro: ${error}`,
        `Exit Code: ${testResults?.exitCode}`,
        `Stdout: ${(testResults?.stdout || '').slice(0, 5000)}`,
        `Stderr: ${(testResults?.stderr || '').slice(0, 5000)}`,
        `Código atual: ${JSON.stringify(code, null, 2).slice(0, 8000)}`,
        `Tentativa: ${attemptResult.attemptNumber}/${cycleState.maxAttempts}`,
        ``,
        `Identifique causa raiz, categoria, severidade, arquivos afetados e correções sugeridas.`,
        `Se não for solucionável automaticamente, marque requiresHumanIntervention=true e explique em blockerReason.`,
        `Produza JSON estruturado. Não inclua texto fora do JSON.`
      ].join('\n');

      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt: `Você é um diagnosticador especialista. Identifique causas raiz precisas e proponha correções cirúrgicas. Se o problema exigir conhecimento de domínio não disponível, peça intervenção humana. Responda APENAS JSON válido.`,
        temperature: 0.1,
        mode: 'ULTRA',
        taskHint: 'diagnóstico de falha',
        schemaHint: DIAGNOSIS_SCHEMA,
        maxTokens: 4096
      });

      if (!res.ok) {
        throw new Error(`Falha no diagnóstico: ${res.error}`);
      }

      return res.data;
    } catch (err) {
      auditLogger.log('SELF_CORRECTION', 'diagnosis_failed', 'failure', { error: err.message });
      return {
        rootCause: `Erro no diagnóstico: ${err.message}`,
        category: 'unknown',
        severity: 'critical',
        affectedFiles: [],
        suggestedFixes: [],
        requiresHumanIntervention: true,
        blockerReason: `Diagnóstico falhou: ${err.message}`
      };
    }
  }

  async applyFix(diagnosis, cycleState) {
    const { currentCode, workspaceRoot, context } = cycleState;

    try {
      const prompt = [
        `Aplique as correções diagnosticadas ao código.`,
        `Diagnóstico: ${JSON.stringify(diagnosis, null, 2)}`,
        `Código atual: ${JSON.stringify(currentCode, null, 2).slice(0, 8000)}`,
        ``,
        `Produza apenas as mudanças necessárias (substituições cirúrgicas).`,
        `Não reescreva arquivos inteiros se não for necessário.`,
        `Produza JSON estruturado. Não inclua texto fora do JSON.`
      ].join('\n');

      const res = await aiConnector.generateJson({
        prompt,
        systemPrompt: `Você é um engenheiro de correção automatizada. Aplique mudanças mínimas, precisas e testáveis. Responda APENAS JSON válido.`,
        temperature: 0.1,
        mode: 'PRO',
        taskHint: 'aplicação de correção',
        schemaHint: FIX_SCHEMA,
        maxTokens: 6144
      });

      if (!res.ok) {
        throw new Error(`Falha na geração de correção: ${res.error}`);
      }

      const fix = res.data;
      const fixedCode = this.applyChangesToCode(currentCode, fix.changes);

      const toolRegistry = new ToolRegistry(workspaceRoot);
      for (const change of fix.changes) {
        if (change.action === 'replace' || change.action === 'modify') {
          await toolRegistry.execute('write_file', { path: change.file, content: this.getFileContent(fixedCode, change.file) });
        } else if (change.action === 'delete') {
          await toolRegistry.execute('delete_file', { path: change.file });
        }
      }

      return {
        ok: true,
        fixedCode,
        changes: fix.changes,
        summary: fix.summary
      };
    } catch (err) {
      auditLogger.log('SELF_CORRECTION', 'fix_failed', 'failure', { error: err.message });
      return { ok: false, error: err.message };
    }
  }

  applyChangesToCode(codeGeneration, changes) {
    if (!codeGeneration || !codeGeneration.files) return codeGeneration;

    const fixed = { ...codeGeneration, files: [...codeGeneration.files] };

    for (const change of changes) {
      const fileIndex = fixed.files.findIndex(f => f.path === change.file);
      if (fileIndex >= 0) {
        if (change.action === 'delete') {
          fixed.files.splice(fileIndex, 1);
        } else {
          fixed.files[fileIndex] = {
            ...fixed.files[fileIndex],
            content: change.content,
            action: change.action
          };
        }
      } else if (change.action !== 'delete') {
        fixed.files.push({
          path: change.file,
          content: change.content,
          action: change.action,
          reason: change.rationale
        });
      }
    }

    return fixed;
  }

  getFileContent(codeGeneration, filePath) {
    if (!codeGeneration || !codeGeneration.files) return '';
    const file = codeGeneration.files.find(f => f.path === filePath);
    return file?.content || '';
  }

  async recordCycleHistory(cycleState) {
    auditLogger.log('SELF_CORRECTION', 'cycle_completed', cycleState.status === 'completed' ? 'info' : 'warning', {
      cycleId: cycleState.cycleId,
      status: cycleState.status,
      attempts: cycleState.attempts.length,
      totalDurationMs: cycleState.totalDurationMs,
      blockerReason: cycleState.blockerReason
    });
  }

  getActiveCycles() {
    return Array.from(this.activeCycles.values());
  }
}

export const selfCorrectionCycle = new SelfCorrectionCycle();
export default SelfCorrectionCycle;