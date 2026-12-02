--!strict
-- init.client.luau
-- StarterPlayerScripts Entry Point para SKY HATCH LEGENDS

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local localPlayer = Players.LocalPlayer

print("[WALKER IA] Cliente iniciado para: " .. localPlayer.Name)

-- Carrega módulos
local UIController = require(ReplicatedStorage.Shared.UIController)

-- Inicializa UI
UIController.init()

print("[WALKER IA] Cliente inicializado com sucesso.")