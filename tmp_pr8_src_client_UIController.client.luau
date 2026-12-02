--!strict
-- UIController.client.luau
-- Controlador de UI para SKY HATCH LEGENDS
-- Interface principal com abas e feedback visual

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")

local localPlayer = Players.LocalPlayer

local UIController = {}

-- Configuração de UI
local UI_CONFIG = {
	TabWidth = 100,
	TabHeight = 50,
	Padding = 10,
	Colors = {
		Comum = Color3.fromRGB(200, 200, 200),
		Incomum = Color3.fromRGB(100, 255, 100),
		Raro = Color3.fromRGB(100, 100, 255),
		Épico = Color3.fromRGB(200, 100, 255),
		Lendário = Color3.fromRGB(255, 200, 100)
	}
}

function UIController.init()
	print("[UIController] Inicializado para " .. localPlayer.Name)
	
	-- Cria a estrutura básica da UI
	local screenGui = Instance.new("ScreenGui")
	screenGui.Name = "SkyHatchUI"
	screenGui.ResetOnSpawn = false
	screenGui.Parent = localPlayer:WaitForChild("PlayerGui")
	
	-- Cria as abas
	local tabContainer = Instance.new("Frame")
	tabContainer.Name = "TabContainer"
	tabContainer.Size = UDim2.new(0, 400, 0, 50)
	tabContainer.Position = UDim2.new(0, 10, 0, 10)
	tabContainer.BackgroundColor3 = Color3.fromRGB(50, 50, 50)
	tabContainer.BorderSizePixel = 0
	tabContainer.Parent = screenGui
	
	local tabs = { "Inventário", "Ovos", "Loja", "Perfil" }
	for i, tabName in ipairs(tabs) do
		local button = Instance.new("TextButton")
		button.Name = tabName
		button.Size = UDim2.new(0, UI_CONFIG.TabWidth, 0, UI_CONFIG.TabHeight)
		button.Position = UDim2.new(0, (i - 1) * (UI_CONFIG.TabWidth + UI_CONFIG.Padding), 0, 0)
		button.BackgroundColor3 = Color3.fromRGB(70, 70, 70)
		button.Text = tabName
		button.TextColor3 = Color3.fromRGB(255, 255, 255)
		button.TextSize = 14
		button.Font = Enum.Font.SourceSansBold
		button.BorderSizePixel = 0
		button.Parent = tabContainer
		
		-- Adiciona evento de clique
		button.MouseButton1Click:Connect(function()
			print("[UIController] Tab clicada: " .. tabName)
			-- Aqui seria implementada a lógica de troca de abas
		end)
	end
	
	-- Cria área de conteúdo
	local contentFrame = Instance.new("Frame")
	contentFrame.Name = "ContentFrame"
	contentFrame.Size = UDim2.new(0, 400, 0, 300)
	contentFrame.Position = UDim2.new(0, 10, 0, 70)
	contentFrame.BackgroundColor3 = Color3.fromRGB(40, 40, 40)
	contentFrame.BorderSizePixel = 0
	contentFrame.Parent = screenGui
	
	-- Cria label de status
	local statusLabel = Instance.new("TextLabel")
	statusLabel.Name = "StatusLabel"
	statusLabel.Size = UDim2.new(1, 0, 0, 30)
	statusLabel.Position = UDim2.new(0, 0, 0, 0)
	statusLabel.BackgroundColor3 = Color3.fromRGB(60, 60, 60)
	statusLabel.Text = "Bem-vindo ao Sky Hatch Legends!"
	statusLabel.TextColor3 = Color3.fromRGB(255, 255, 255)
	statusLabel.TextSize = 14
	statusLabel.Font = Enum.Font.SourceSans
	statusLabel.TextWrapped = true
	statusLabel.Parent = contentFrame
	
	print("[UIController] UI criada com sucesso.")
end

function UIController:UpdateStatus(message: string)
	local screenGui = localPlayer:FindFirstChild("PlayerGui"):FindFirstChild("SkyHatchUI")
	if screenGui then
		local contentFrame = screenGui:FindFirstChild("ContentFrame")
		if contentFrame then
			local statusLabel = contentFrame:FindFirstChild("StatusLabel")
			if statusLabel then
				statusLabel.Text = message
			end
		end
	end
end

function UIController:ShowItem(item: { [string]: any })
	local screenGui = localPlayer:FindFirstChild("PlayerGui"):FindFirstChild("SkyHatchUI")
	if screenGui then
		local contentFrame = screenGui:FindFirstChild("ContentFrame")
		if contentFrame then
			local statusLabel = contentFrame:FindFirstChild("StatusLabel")
			if statusLabel then
				local rarityColor = UI_CONFIG.Colors[item.Metadata.Rarity] or Color3.fromRGB(255, 255, 255)
				statusLabel.Text = string.format("Item: %s (Raridade: %s)", item.Metadata.Name, item.Metadata.Rarity)
				statusLabel.TextColor3 = rarityColor
			end
		end
	end
end

UIController.init()

return UIController