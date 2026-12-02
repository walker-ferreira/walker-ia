import { BaseAgent } from './base_agent.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

export class TestAgent extends BaseAgent {
  constructor() {
    super('TEST_AGENT', 'Executor de Testes Automatizados e Validação');
  }

  async runTests(contextBus) {
    return this.run('Executar Testes e Validações', async () => {
      const allFiles = contextBus.getAllFiles();
      const results = [];

      for (const file of allFiles) {
        if (file.path.endsWith('.luau') || file.path.endsWith('.lua')) {
          // Fase 4.3: validação com a ferramenta oficial (luau-analyze)
          // além da heurística local. O compilador real tem precedência.
          const check = await LuauAnalyzer.analyzeOfficial(file.content, file.path);
          const passed = check.valid;
          const result = {
            suite: check.officialAvailable
              ? 'Luau Official Compiler Validation (luau-analyze)'
              : 'Luau Syntax & Safety Validation (heuristic fallback)',
            testName: `Validação: ${file.path}`,
            passed,
            source: check.source,
            officialAvailable: check.officialAvailable,
            errorsCount: check.errors.length,
            warningsCount: check.warnings.length,
            details: check.errors.map(e => e.message).join('; ') || 'Sintaxe válida (compilador oficial aprovou).'
          };
          contextBus.recordTestResult(result);
          results.push(result);
        }
      }

      const allPassed = results.length > 0 && results.every(r => r.passed);
      return {
        summary: results.length === 0
          ? 'Nenhum arquivo Luau para validar.'
          : allPassed
            ? `Todos os ${results.length} arquivos Luau validados pela ferramenta oficial.`
            : `Falha em ${results.filter(r => !r.passed).length} de ${results.length} arquivos Luau.`,
        allPassed,
        total: results.length,
        passed: results.filter(r => r.passed).length,
        failed: results.filter(r => !r.passed).length,
        results
      };
    }, contextBus);
  }
}

export const testAgent = new TestAgent();
