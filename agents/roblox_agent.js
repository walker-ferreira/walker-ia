import { BaseAgent } from './base_agent.js';
import fs from 'node:fs';
import path from 'node:path';
import { RojoProjectManager } from '../roblox/rojo_project.js';
import { LuauAnalyzer } from '../roblox/luau_analyzer.js';

export class RobloxAgent extends BaseAgent {
  constructor() {
    super('ROBLOX_AGENT', 'Especialista em Luau e Arquitetura Rojo');
  }

  async detectRojo() {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const fs = await import('node:fs');
    const execAsync = promisify(execFile);
    const candidates = [
      'rojo',
      `${process.env.LOCALAPPDATA}\\WalkerTools\\rojo\\rojo.exe`,
      `${process.env.LOCALAPPDATA}\\WalkerTools\\bin\\rojo.exe`
    ];
    for (const bin of candidates) {
      try {
        const r = await execAsync(bin, ['--version'], { timeout: 5000, windowsHide: true });
        return { available: true, version: (r.stdout || r.stderr || '').trim().split(/\r?\n/)[0], binary: bin };
      } catch {}
    }
    return { available: false, error: 'Rojo não encontrado.', installHint: 'Instale via: cargo install rojo  ou  https://rojo.space/docs/installation/' };
  }

  async buildWithRojo(workspaceRoot) {
    const detection = await this.detectRojo();
    if (!detection.available) {
      return { success: false, reason: 'Rojo não está instalado.', installHint: detection.installHint };
    }
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const execAsync = promisify(execFile);
    const projectFile = 'default.project.json';
    const outPath = 'build.rbxlx';
    try {
      const r = await execAsync(detection.binary, ['build', projectFile, '-o', outPath], { cwd: workspaceRoot, timeout: 120000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
      const fullPath = path.join(workspaceRoot, outPath);
      if (!fs.existsSync(fullPath)) {
        return { success: false, reason: 'Build concluído mas artefato não encontrado.', stdout: r.stdout, stderr: r.stderr };
      }
      const stat = fs.statSync(fullPath);
      const buf = fs.readFileSync(fullPath);
      const hash = (await import('node:crypto')).createHash('sha256').update(buf).digest('hex');
      return { success: true, artifact: outPath, size: stat.size, sha256: hash, stdout: (r.stdout || '').slice(0, 2000) };
    } catch (err) {
      return { success: false, reason: err.message, stdout: err.stdout, stderr: err.stderr };
    }
  }
  async scaffoldRojoProject(gameName, contextBus) {
    return this.run(`Scaffold Rojo: ${gameName}`, async () => {
      // REGRA ABSOLUTA: Roblox Studio NUNCA é aberto ou manipulado.
      const files = RojoProjectManager.createDefaultStructure(gameName);
      let created = 0;
      let preserved = 0;
      for (const [path, content] of Object.entries(files)) {
        if (contextBus.getFile(path)) {
          preserved += 1;
          continue;
        }
        contextBus.setFile(path, content);
        created += 1;
      }
      contextBus.projectType = 'roblox';
      return {
        summary: `Estrutura Rojo: ${created} arquivo(s) criado(s), ${preserved} preservado(s).`,
        structure: ['src/server', 'src/client', 'src/shared', 'default.project.json'],
        created,
        preserved
      };
    }, contextBus);
  }

  async createServerService(serviceName, contextBus) {
    return this.run(`Criar Serviço Server: ${serviceName}`, async () => {
      const path = `src/server/${serviceName}Service.server.luau`;
      if (contextBus.getFile(path)) {
        return { path, skipped: true, summary: `Serviço ${serviceName}Service já existe; preservado.` };
      }
      const code = `-- [WALKER IA] ${serviceName} Service
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local ${serviceName}Service = {}
${serviceName}Service.__index = ${serviceName}Service

function ${serviceName}Service.init()
    print("[${serviceName}Service] Inicializado no ServerScriptService.")
end

function ${serviceName}Service.onPlayerAdded(player)
    print("[${serviceName}Service] Jogador conectado: " .. player.Name)
end

Players.PlayerAdded:Connect(${serviceName}Service.onPlayerAdded)
${serviceName}Service.init()

return ${serviceName}Service
`;
      contextBus.setFile(path, code);
      return { path, summary: `Serviço ${serviceName}Service criado com sucesso.` };
    }, contextBus);
  }

  async createClientController(controllerName, contextBus) {
    return this.run(`Criar Controller Client: ${controllerName}`, async () => {
      const path = `src/client/${controllerName}Controller.client.luau`;
      if (contextBus.getFile(path)) {
        return { path, skipped: true, summary: `Controller ${controllerName}Controller já existe; preservado.` };
      }
      const code = `-- [WALKER IA] ${controllerName} Controller
local Players = game:GetService("Players")
local localPlayer = Players.LocalPlayer

local ${controllerName}Controller = {}

function ${controllerName}Controller.init()
    print("[${controllerName}Controller] Inicializado para " .. localPlayer.Name)
end

${controllerName}Controller.init()

return ${controllerName}Controller
`;
      contextBus.setFile(path, code);
      return { path, summary: `Controller ${controllerName}Controller criado com sucesso.` };
    }, contextBus);
  }
}

export const robloxAgent = new RobloxAgent();
