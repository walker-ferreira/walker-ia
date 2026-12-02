--!strict
-- init.client.luau
-- StarterPlayerScripts Entry Point para SKY HATCH LEGENDS

local Players = game:GetService("Players")

local localPlayer = Players.LocalPlayer

print("[WALKER IA] Cliente iniciado para: " .. localPlayer.Name)

-- UIController.luau é filho deste LocalScript (mapeado por src/client)
local UIController = require(script:WaitForChild("UIController"))

-- Inicializa UI (o módulo não se auto-inicializa)
UIController.init()

print("[WALKER IA] Cliente inicializado com sucesso.")
