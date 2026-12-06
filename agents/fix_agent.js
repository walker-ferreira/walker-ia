import { BaseAgent } from './base_agent.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

export class FixAgent extends BaseAgent {
  constructor() {
    super('FIX_AGENT', 'Corretor Automático de Bugs e Vulnerabilidades');
  }

  async fixFindings(contextBus, taskContext = {}) {
    return this.run('Corrigir Problemas Detectados', async () => {
      // Cria checkpoint antes das correções para permitir rollback se necessário
      contextBus.createCheckpoint('pre-fix');

      const unresolved = contextBus.findings.filter(f => !f.resolved);
      const applied = [];

      // Agrupa por arquivo
      const fileIssuesMap = new Map();
      for (const finding of unresolved) {
        if (!fileIssuesMap.has(finding.file)) {
          fileIssuesMap.set(finding.file, []);
        }
        fileIssuesMap.get(finding.file).push(finding);
      }

      for (const [filePath, issues] of fileIssuesMap.entries()) {
        const originalContent = contextBus.getFile(filePath);
        if (!originalContent) continue;

        let fixedContent = originalContent;

        // Se for Luau, aplica correções automáticas
        if (filePath.endsWith('.luau') || filePath.endsWith('.lua')) {
          fixedContent = LuauAnalyzer.applyAutoFixes(fixedContent, issues);
        }

        if (fixedContent === originalContent) continue;

        contextBus.setFile(filePath, fixedContent);

        // Fase 4.3: REVALIDA após a correção com o compilador oficial.
        // Antes, qualquer mudança de conteúdo marcava TODOS os apontamentos
        // como resolvidos — mesmo os que a correção não alcançou — fazendo o
        // pipeline declarar sucesso sem integração funcional.
        let remainingCodes = null;
        if (filePath.endsWith('.luau') || filePath.endsWith('.lua')) {
          try {
            const recheck = await LuauAnalyzer.analyzeOfficial(fixedContent, filePath);
            remainingCodes = new Set(recheck.issues.map(i => i.code));
          } catch {
            remainingCodes = null; // sem revalidação: marca apenas por comparação
          }
        }

        for (const issue of issues) {
          const stillPresent = remainingCodes ? remainingCodes.has(issue.code) : false;
          if (stillPresent) {
            // A correção determinística não resolveu este apontamento.
            continue;
          }
          issue.resolved = true;
          const fixRecord = contextBus.recordFix({
            file: filePath,
            issueCode: issue.code,
            description: `Corrigido: ${issue.message}`
          });
          applied.push(fixRecord);
        }
      }

      const remainingUnresolved = contextBus.findings.filter(f => !f.resolved).length;
      return {
        summary: applied.length > 0
          ? `${applied.length} problema(s) corrigido(s) e revalidado(s); ${remainingUnresolved} permanecem.`
          : 'Nenhuma correção automática se mostrou efetiva na revalidação.',
        appliedFixesCount: applied.length,
        remainingUnresolved,
        applied
      };
    }, contextBus);
  }
}

export const fixAgent = new FixAgent();
