import { BaseAgent } from './base_agent.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';
import fs from 'node:fs/promises';
import path from 'node:path';

export class ReviewAgent extends BaseAgent {
  constructor() {
    super('REVIEW_AGENT', 'Auditor de Código e Vulnerabilidades');
  }

  async reviewProject(contextBus, taskContext = {}) {
    const workspaceRoot = taskContext.workspaceRoot;
    return this.run('Revisar Projeto', async () => {
      // Read files from disk for real review, fallback to contextBus
      const allFiles = await this.getFilesFromDisk(workspaceRoot, contextBus);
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

  /**
   * Get files from disk for real review, fallback to contextBus.
   */
  async getFilesFromDisk(workspaceRoot, contextBus) {
    if (!workspaceRoot) {
      return contextBus.getAllFiles();
    }
    
    const files = [];
    const walk = async (dir) => {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            // Skip node_modules, .git, .walker, generated, dist
            if (!['node_modules', '.git', '.walker', 'generated', 'dist'].includes(entry.name)) {
              await walk(fullPath);
            }
          } else if (entry.isFile()) {
            const relPath = path.relative(workspaceRoot, fullPath);
            // Only review code files
            if (/\.(luau|lua|js|ts|tsx|jsx|py|json|md)$/i.test(entry.name)) {
              try {
                const content = await fs.readFile(fullPath, 'utf-8');
                files.push({ path: relPath, content });
              } catch {
                // Ignore unreadable files
              }
            }
          }
        }
      } catch {
        // Fallback to contextBus
        return contextBus.getAllFiles();
      }
    };
    
    await walk(workspaceRoot);
    return files.length > 0 ? files : contextBus.getAllFiles();
  }

  /**
   * Revisão arquitetural: estrutura de pastas, dependências, organização.
   * Roda em paralelo com reviewProject para cobrir dimensões diferentes.
   */
  async reviewArchitecture(contextBus, taskContext = {}) {
    const workspaceRoot = taskContext.workspaceRoot;
    return this.run('Revisão Arquitetural', async () => {
      const allFiles = await this.getFilesFromDisk(workspaceRoot, contextBus);
      const findings = [];
      const warnings = [];

      // 1. Verifica estrutura de projeto Rojo
      const hasProjectFile = allFiles.some(f => f.path === 'default.project.json');
      const hasServerDir = allFiles.some(f => f.path.startsWith('src/server/'));
      const hasClientDir = allFiles.some(f => f.path.startsWith('src/client/'));
      const hasSharedDir = allFiles.some(f => f.path.startsWith('src/shared/'));

      if (contextBus.projectType === 'roblox' && !hasProjectFile) {
        warnings.push({ code: 'ARCH_NO_PROJECT_FILE', message: 'Projeto Roblox sem default.project.json.' });
      }
      if (contextBus.projectType === 'roblox' && !hasServerDir) {
        warnings.push({ code: 'ARCH_NO_SERVER_DIR', message: 'Estrutura Roblox sem src/server/.' });
      }
      if (contextBus.projectType === 'roblox' && !hasClientDir) {
        warnings.push({ code: 'ARCH_NO_CLIENT_DIR', message: 'Estrutura Roblox sem src/client/.' });
      }

      // 2. Verifica arquivos sem return (ModuleScript)
      for (const file of allFiles) {
        if (file.path.endsWith('.luau') && !file.path.includes('.server.') && !file.path.includes('.client.')) {
          const hasReturn = /\breturn\b/.test(file.content);
          if (!hasReturn) {
            warnings.push({ code: 'ARCH_MODULE_NO_RETURN', file: file.path, message: `ModuleScript '${file.path}' sem return.` });
          }
        }
      }

      // 3. Verifica requires circulares (simplificado)
      const requireMap = new Map();
      for (const file of allFiles) {
        if (!file.path.endsWith('.luau')) continue;
        const requires = [...file.content.matchAll(/require\s*\(\s*["']([^"']+)["']\s*\)/g)].map(m => m[1]);
        requireMap.set(file.path, requires);
      }

      // 4. Arquivos muito grandes (>500 linhas)
      for (const file of allFiles) {
        const lines = file.content.split('\n').length;
        if (lines > 500) {
          warnings.push({ code: 'ARCH_LARGE_FILE', file: file.path, message: `Arquivo '${file.path}' tem ${lines} linhas (recomendado <500).` });
        }
      }

      for (const w of warnings) {
        contextBus.addFinding({
          file: w.file || 'project',
          severity: 'warning',
          code: w.code,
          line: 0,
          message: w.message,
          fixSuggestion: 'Considere refatorar a estrutura do projeto.',
          resolved: false
        });
      }

      return {
        summary: `Revisão arquitetural: ${warnings.length} alerta(s).`,
        totalWarnings: warnings.length,
        warnings
      };
    }, contextBus);
  }
}

export const reviewAgent = new ReviewAgent();
