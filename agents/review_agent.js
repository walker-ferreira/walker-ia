import { BaseAgent } from './base_agent.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

export class ReviewAgent extends BaseAgent {
  constructor() {
    super('REVIEW_AGENT', 'Auditor de Código e Vulnerabilidades');
  }

  async reviewProject(contextBus) {
    return this.run('Revisar Projeto', async () => {
      const allFiles = contextBus.getAllFiles();
      const findings = [];

      for (const file of allFiles) {
        // 1. Se for arquivo Luau/Lua, executa validação oficial + heurística
        if (file.path.endsWith('.luau') || file.path.endsWith('.lua')) {
          const analysis = await LuauAnalyzer.analyzeOfficial(file.content, file.path);
          for (const issue of analysis.issues) {
            const finding = contextBus.addFinding({
              file: file.path,
              severity: issue.severity,
              code: issue.code,
              line: issue.line,
              message: issue.message,
              fixSuggestion: issue.fixSuggestion,
              resolved: false
            });
            findings.push(finding);
          }
        }

        // 2. Análise geral de segurança (Segredos hardcoded)
        if (file.content.includes('AIzaSy') || file.content.includes('ghp_') || file.content.includes('sk-proj-')) {
          const finding = contextBus.addFinding({
            file: file.path,
            severity: 'critical',
            code: 'SECRET_EXPOSURE',
            line: 1,
            message: 'Possível credencial ou token privado exposto no código!',
            fixSuggestion: 'Remova a chave e utilize variáveis de ambiente.',
            resolved: false
          });
          findings.push(finding);
        }
      }

      return {
        summary: `Revisão concluída. ${findings.length} apontamentos identificados.`,
        totalFindings: findings.length,
        critical: findings.filter(f => f.severity === 'critical' || f.severity === 'error').length,
        warnings: findings.filter(f => f.severity === 'warning').length,
        findings
      };
    }, contextBus);
  }
}

export const reviewAgent = new ReviewAgent();
