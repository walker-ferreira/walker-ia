--!strict
-- init.server.luau
-- ServerScriptService Entry Point para SKY HATCH LEGENDS

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")

-- Carrega módulos compartilhados
local _InventoryModule = require(ReplicatedStorage.Shared.InventoryModule)
-- EconomyService.luau e CombatService.luau são ModuleScripts filhos deste script.
local EconomyService = require(script.EconomyService)
local CombatService = require(script.CombatService)

print("[WALKER IA] Servidor iniciado com sucesso.")
print("[WALKER IA] Módulos carregados: Inventory, Economy, Combat")

-- Inicializa serviços
EconomyService.init()
CombatService.Init()

-- Evento de teste para verificar integração
Players.PlayerAdded:Connect(function(player)
	print(string.format("[WALKER IA] Jogador %s entrou no jogo.", player.Name))
end)

Players.PlayerRemoving:Connect(function(player)
	print(string.format("[WALKER IA] Jogador %s saiu do jogo.", player.Name))
end)
