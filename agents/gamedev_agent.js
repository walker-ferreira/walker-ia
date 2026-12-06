import { BaseAgent } from './base_agent.js';
import { autonomyManager } from '../core/autonomy_manager.js';
import { VERSION_LABEL } from '../core/version.js';

/**
 * Agente Especializado em Desenvolvimento de Jogos (${VERSION_LABEL}).
 * Gera arquiteturas modulares e seguras para Roblox/Luau/Rojo (combate, NPCs, inventário, multiplayer)
 * e código multi-engine sem nunca abrir Roblox Studio.
 */
export class GameDevAgent extends BaseAgent {
  constructor() {
    super('GAMEDEV_AGENT', 'Especialista em Arquitetura de Jogos (Luau/Rojo/Engines)');
  }

  async generateCombatSystem(contextBus) {
    return this.run('Gerar Sistema de Combate Server-Authoritative (Luau)', async () => {
      const targetPath = 'src/server/CombatService.server.luau';
      await autonomyManager.checkPermission('code:write', { target: targetPath });

      // Nunca sobrescreve código existente sem revisão/diff
      if (contextBus.getFile(targetPath)) {
        return { path: targetPath, skipped: true, summary: 'CombatService existente preservado (não sobrescrito).' };
      }

      const code = `--!strict
-- CombatService.server.luau (Gerado pelo WALKER IA GameDevAgent)
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local CombatService = {}
local COOLDOWN_SECONDS = 0.45
local MAX_REACH_STUDS = 14
local lastAttackTime: { [number]: number } = {}

local function getRemote(): RemoteEvent
\tlocal remotes = ReplicatedStorage:FindFirstChild("Remotes") :: Folder
\tif not remotes then
\t\tremotes = Instance.new("Folder")
\t\tremotes.Name = "Remotes"
\t\tremotes.Parent = ReplicatedStorage
\tend
\tlocal event = remotes:FindFirstChild("AttackRequest") :: RemoteEvent
\tif not event then
\t\tevent = Instance.new("RemoteEvent")
\t\tevent.Name = "AttackRequest"
\t\tevent.Parent = remotes
\tend
\treturn event
end

function CombatService.Init()
\tlocal attackRemote = getRemote()
\tattackRemote.OnServerEvent:Connect(function(player: Player, targetUserId: number)
\t\tlocal now = os.clock()
\t\tif lastAttackTime[player.UserId] and (now - lastAttackTime[player.UserId]) < COOLDOWN_SECONDS then
\t\t\treturn
\t\tend
\t\tlastAttackTime[player.UserId] = now

\t\tlocal targetPlayer = Players:GetPlayerByUserId(targetUserId)
\t\tif not targetPlayer or targetPlayer == player then return end

\t\tlocal char = player.Character
\t\tlocal targetChar = targetPlayer.Character
\t\tif not char or not targetChar then return end

\t\tlocal root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
\t\tlocal targetRoot = targetChar:FindFirstChild("HumanoidRootPart") :: BasePart?
\t\tlocal targetHumanoid = targetChar:FindFirstChildOfClass("Humanoid")
\t\tif not root or not targetRoot or not targetHumanoid or targetHumanoid.Health <= 0 then return end

\t\tif (root.Position - targetRoot.Position).Magnitude <= MAX_REACH_STUDS then
\t\t\ttargetHumanoid:TakeDamage(15)
\t\tend
\tend)

\tPlayers.PlayerRemoving:Connect(function(player: Player)
\t\tlastAttackTime[player.UserId] = nil
\tend)
end

CombatService.Init()
return CombatService
`;
      contextBus.setFile('src/server/CombatService.server.luau', code);
      return { path: 'src/server/CombatService.server.luau', skipped: false, summary: 'CombatService.server.luau criado com validação server-side e anti-exploit de alcance/cooldown.' };
    }, contextBus);
  }

  async generateInventorySystem(contextBus) {
    return this.run('Gerar Sistema de Inventário Modular (Luau)', async () => {
      const targetPath = 'src/shared/InventoryModule.luau';
      await autonomyManager.checkPermission('code:write', { target: targetPath });

      if (contextBus.getFile(targetPath)) {
        return { path: targetPath, skipped: true, summary: 'InventoryModule existente preservado (não sobrescrito).' };
      }

      const code = `--!strict
-- InventoryModule.luau (Gerado pelo WALKER IA GameDevAgent)
export type ItemStack = {
\tId: string,
\tQuantity: number,
\tMetadata: { [string]: any }?
}

local InventoryModule = {}
InventoryModule.__index = InventoryModule

function InventoryModule.new(maxSlots: number)
\tlocal self = setmetatable({}, InventoryModule)
\tself.MaxSlots = maxSlots or 30
\tself.Items = {} :: { [string]: ItemStack }
\treturn self
end

function InventoryModule:AddItem(itemId: string, amount: number): boolean
\tif amount <= 0 then return false end
\tif self.Items[itemId] then
\t\tself.Items[itemId].Quantity += amount
\t\treturn true
\tend
\tlocal count = 0
\tfor _ in pairs(self.Items) do count += 1 end
\tif count >= self.MaxSlots then return false end
\tself.Items[itemId] = { Id = itemId, Quantity = amount }
\treturn true
end

function InventoryModule:RemoveItem(itemId: string, amount: number): boolean
\tlocal stack = self.Items[itemId]
\tif not stack or amount <= 0 or stack.Quantity < amount then return false end
\tstack.Quantity -= amount
\tif stack.Quantity <= 0 then
\t\tself.Items[itemId] = nil
\tend
\treturn true
end

return InventoryModule
`;
      contextBus.setFile('src/shared/InventoryModule.luau', code);
      return { path: 'src/shared/InventoryModule.luau', skipped: false, summary: 'InventoryModule.luau criado com tipagem estrita e controle de slots.' };
    }, contextBus);
  }

  async generateSmartNpcSystem(contextBus) {
    return this.run('Gerar NPC Inteligente com Máquina de Estados (Luau)', async () => {
      const targetPath = 'src/server/SmartNpcController.luau';
      await autonomyManager.checkPermission('code:write', { target: targetPath });

      if (contextBus.getFile(targetPath)) {
        return { path: targetPath, skipped: true, summary: 'SmartNpcController existente preservado (não sobrescrito).' };
      }

      const code = `--!strict
-- SmartNpcController.luau (Gerado pelo WALKER IA GameDevAgent)
local Players = game:GetService("Players")

export type NpcState = "Idle" | "Patrol" | "Chase" | "Attack"

local SmartNpc = {}
SmartNpc.__index = SmartNpc

function SmartNpc.new(model: Model, detectionRadius: number)
\tlocal self = setmetatable({}, SmartNpc)
\tself.Model = model
\tself.State = "Idle" :: NpcState
\tself.DetectionRadius = detectionRadius or 40
\tself.Active = true
\treturn self
end

function SmartNpc:FindNearestTarget(): Player?
\tlocal root = self.Model:FindFirstChild("HumanoidRootPart") :: BasePart?
\tif not root then return nil end
\tlocal closest: Player? = nil
\tlocal minDist = self.DetectionRadius
\tfor _, player in ipairs(Players:GetPlayers()) do
\t\tlocal char = player.Character
\t\tlocal targetRoot = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
\t\tif targetRoot then
\t\t\tlocal d = (root.Position - targetRoot.Position).Magnitude
\t\t\tif d < minDist then
\t\t\t\tminDist = d
\t\t\t\tclosest = player
\t\t\tend
\t\tend
\tend
\treturn closest
end

function SmartNpc:Step()
\tlocal target = self:FindNearestTarget()
\tif target then
\t\tself.State = "Chase"
\telse
\t\tself.State = "Patrol"
\tend
end

return SmartNpc
`;
      contextBus.setFile('src/server/SmartNpcController.luau', code);
      return { path: 'src/server/SmartNpcController.luau', skipped: false, summary: 'SmartNpcController.luau criado com máquina de estados (Idle/Patrol/Chase/Attack).' };
    }, contextBus);
  }
}

export const gameDevAgent = new GameDevAgent();
