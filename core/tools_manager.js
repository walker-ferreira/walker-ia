import { exec, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { securityGuard } from './security_guard.js';
import { eventBus } from './events.js';
import { VERSION_LABEL } from './version.js';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);

// Shells aceitos pelo terminal integrado. Qualquer outro valor é rejeitado.
const ALLOWED_SHELLS = new Set(['powershell', 'cmd', 'node', 'python']);

const TRACKED_TOOLS = [
  { id: 'node', label: 'Node.js', category: 'runtime', cmd: 'node --version' },
  { id: 'python', label: 'Python', category: 'runtime', cmd: 'python --version' },
  { id: 'powershell', label: 'PowerShell', category: 'shell', cmd: 'powershell -NoProfile -Command "$PSVersionTable.PSVersion.ToString()"' },
  { id: 'cmd', label: 'CMD', category: 'shell', cmd: 'cmd /c ver' },
  { id: 'git', label: 'Git', category: 'vcs', cmd: 'git --version' },
  { id: 'gh', label: 'GitHub CLI', category: 'vcs', cmd: 'gh --version' },
  { id: 'docker', label: 'Docker', category: 'container', cmd: 'docker --version' },
  { id: 'rojo', label: 'Rojo (Roblox)', category: 'gamedev', cmd: 'rojo --version' },
  { id: 'blender', label: 'Blender 3D', category: 'gamedev', cmd: 'blender --version' },
  { id: 'godot', label: 'Godot Engine', category: 'gamedev', cmd: 'godot --version' },
  { id: 'ffmpeg', label: 'FFmpeg (Vídeo/Áudio)', category: 'media', cmd: 'ffmpeg -version' }
];

/**
 * Gerenciador de Ferramentas Avançadas do ${VERSION_LABEL}.
 * Verifica disponibilidade real no ambiente antes de executar e protege contra comandos inseguros.
 */
export class ToolsManager {
  constructor() {
    this.availabilityCache = null;
    this.lastScanAt = 0;
  }

  async detectAvailableTools(force = false) {
    if (!force && this.availabilityCache && Date.now() - this.lastScanAt < 60_000) {
      return this.availabilityCache;
    }

    const results = await Promise.all(
      TRACKED_TOOLS.map(async (tool) => {
        try {
          const { stdout } = await execAsync(tool.cmd, { timeout: 4000, windowsHide: true });
          const versionLine = String(stdout || '').trim().split(/\r?\n/)[0]?.slice(0, 80) || 'disponível';
          return { ...tool, available: true, version: versionLine };
        } catch {
          return { ...tool, available: false, version: null };
        }
      })
    );

    this.availabilityCache = results;
    this.lastScanAt = Date.now();
    return results;
  }

  /**
   * Executa comando seguro em PowerShell, Node, Python ou CMD.
   * Usa execFile com argumentos separados para evitar injeção por aspas/escapes.
   */
  async executeCommand(command, { shell = 'powershell', cwd = process.cwd(), timeoutMs = 15_000 } = {}) {
    const check = securityGuard.validateShellCommand(command);
    if (!check.allowed) {
      throw new Error(check.reason);
    }
    if (!ALLOWED_SHELLS.has(shell)) {
      throw new Error(`Shell não permitido: "${shell}". Use powershell, cmd, node ou python.`);
    }

    const tools = await this.detectAvailableTools();
    const requiredTool = tools.find(t => t.id === shell);
    if (requiredTool && !requiredTool.available) {
      throw new Error(`Ferramenta "${shell}" não está disponível neste ambiente.`);
    }

    const specs = {
      powershell: ['powershell', ['-NoProfile', '-NonInteractive', '-Command', command]],
      cmd: ['cmd', ['/c', command]],
      python: ['python', ['-c', command]],
      node: ['node', ['-e', command]]
    };
    const [file, args] = specs[shell];

    eventBus.emitEvent('tools:exec_start', { shell, command: securityGuard.redactSecrets(command) });

    try {
      const { stdout, stderr } = await execFileAsync(file, args, {
        cwd,
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 2 * 1024 * 1024
      });
      const result = {
        success: true,
        shell,
        stdout: securityGuard.redactSecrets(stdout || ''),
        stderr: securityGuard.redactSecrets(stderr || '')
      };
      eventBus.emitEvent('tools:exec_done', { shell, success: true });
      return result;
    } catch (err) {
      return {
        success: false,
        shell,
        stdout: securityGuard.redactSecrets(err.stdout || ''),
        stderr: securityGuard.redactSecrets(err.stderr || err.message)
      };
    }
  }

  /**
   * Pesquisa na internet via API pública DuckDuckGo Instant Answer (sem simulação).
   */
  async searchWeb(query) {
    if (!query || !query.trim()) throw new Error('Consulta de pesquisa vazia.');
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Falha na pesquisa web (${res.status})`);
    const data = await res.json();

    const related = (data.RelatedTopics || [])
      .filter(t => t.Text && t.FirstURL)
      .slice(0, 5)
      .map(t => ({ title: t.Text.slice(0, 140), url: t.FirstURL }));

    return {
      query,
      heading: data.Heading || '',
      abstract: data.AbstractText || '',
      sourceUrl: data.AbstractURL || '',
      related
    };
  }

  /**
   * Analisa conteúdo de documento enviado/carregado (estatísticas reais).
   */
  analyzeDocument(filename, content) {
    const text = String(content || '');
    const lines = text.split(/\r?\n/);
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const ext = path.extname(filename || '').toLowerCase();

    return {
      filename,
      extension: ext || 'text',
      characters: text.length,
      lines: lines.length,
      words,
      estimatedTokens: Math.ceil(text.length / 4),
      preview: text.slice(0, 400)
    };
  }

  /**
   * Lista servidores MCP configurados localmente se existirem (apenas nomes, sem expor segredos).
   */
  getConfiguredMcpServers() {
    const mcpDir = path.join(os.homedir(), '.gemini', 'antigravity', 'mcp');
    try {
      if (!fs.existsSync(mcpDir)) return [];
      return fs.readdirSync(mcpDir, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => ({ name: d.name, source: 'antigravity-mcp' }));
    } catch {
      return [];
    }
  }
}

export const toolsManager = new ToolsManager();
