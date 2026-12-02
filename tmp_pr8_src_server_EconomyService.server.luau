--!strict
-- EconomyService.server.luau
-- Serviço de Economia para SKY HATCH LEGENDS
-- Integrado com Inventário e Sistema de Ovos

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local InventoryModule = require(ReplicatedStorage.Shared.InventoryModule)
local EggSystemModule = require(ReplicatedStorage.Shared.EggSystemModule)

local EconomyService = {}
EconomyService.__index = EconomyService

-- Configurações
local DATA_STORE_NAME = "SkyHatchEconomyData"
local COIN_KEY = "Coins"
local GEM_KEY = "Gems"

-- Instâncias de DataStore
local playerDataStore = DataStoreService:GetDataStore(DATA_STORE_NAME)

-- Tabela local para cache de dados dos jogadores
local playerCache = {}

function EconomyService.new(player: Player)
	local self = setmetatable({}, EconomyService)
	self.Player = player
	self.Coins = 0
	self.Gems = 0
	self.Inventory = InventoryModule.new(30)
	self.EggSystem = EggSystemModule.new()
	return self
end

-- Carrega dados do DataStore
function EconomyService:LoadData()
	local userId = self.Player.UserId
	local success, data = pcall(function()
		return playerDataStore:GetAsync(tostring(userId))
	end)
	
	if success and data then
		self.Coins = data[COIN_KEY] or 0
		self.Gems = data[GEM_KEY] or 0
		playerCache[userId] = { Coins = self.Coins, Gems = self.Gems }
		print(string.format("[EconomyService] Dados carregados para %s: %d moedas, %d gemas", self.Player.Name, self.Coins, self.Gems))
	else
		print(string.format("[EconomyService] Erro ao carregar dados para %s: %s", self.Player.Name, tostring(data)))
		-- Valores padrão para novos jogadores
		self.Coins = 100
		self.Gems = 5
		playerCache[userId] = { Coins = self.Coins, Gems = self.Gems }
	end
end

-- Salva dados no DataStore
function EconomyService:SaveData()
	local userId = self.Player.UserId
	local data = {
		[COIN_KEY] = self.Coins,
		[GEM_KEY] = self.Gems
	}
	
	local success, err = pcall(function()
		playerDataStore:SetAsync(tostring(userId), data)
	end)
	
	if not success then
		print(string.format("[EconomyService] Erro ao salvar dados para %s: %s", self.Player.Name, tostring(err)))
	else
		print(string.format("[EconomyService] Dados salvos para %s", self.Player.Name))
	end
end

-- Adiciona moedas
function EconomyService:AddCoins(amount: number)
	if amount > 0 then
		self.Coins += amount
		playerCache[self.Player.UserId][COIN_KEY] = self.Coins
		print(string.format("[EconomyService] %s ganhou %d moedas. Total: %d", self.Player.Name, amount, self.Coins))
	end
end

-- Adiciona gemas
function EconomyService:AddGems(amount: number)
	if amount > 0 then
		self.Gems += amount
		playerCache[self.Player.UserId][GEM_KEY] = self.Gems
		print(string.format("[EconomyService] %s ganhou %d gemas. Total: %d", self.Player.Name, amount, self.Gems))
	end
end

-- Remove moedas
function EconomyService:RemoveCoins(amount: number): boolean
	if amount > 0 and self.Coins >= amount then
		self.Coins -= amount
		playerCache[self.Player.UserId][COIN_KEY] = self.Coins
		return true
	end
	return false
end

-- Remove gemas
function EconomyService:RemoveGems(amount: number): boolean
	if amount > 0 and self.Gems >= amount then
		self.Gems -= amount
		playerCache[self.Player.UserId][GEM_KEY] = self.Gems
		return true
	end
	return false
end

-- Compra de Ovo
function EconomyService:BuyEgg(): { [string]: any }?
	local cost = 50 -- Custo em moedas
	if self:RemoveCoins(cost) then
		local eggData = self.EggSystem:GenerateEggData()
		self.Inventory:AddItem(eggData.Id, 1, {
			Name = eggData.Name,
			Rarity = eggData.Rarity,
			Element = eggData.Element,
			IsDragon = false,
			IncubationTime = eggData.IncubationTime,
			CurrentIncubation = 0,
			IsHatched = false
		})
		print(string.format("[EconomyService] %s comprou um ovo %s", self.Player.Name, eggData.Rarity))
		return eggData
	else
		print(string.format("[EconomyService] %s não tem moedas suficientes para comprar um ovo", self.Player.Name))
		return nil
	end
end

-- Incuba um ovo
function EconomyService:IncubateEgg(eggId: string, timeElapsed: number): { [string]: any }?
	local eggItem = self.Inventory:GetItem(eggId)
	if not eggItem then
		print(string.format("[EconomyService] Ovo %s não encontrado", eggId))
		return nil
	end
	
	if not eggItem.Metadata or not eggItem.Metadata.IsHatched then
		local newEggData = self.EggSystem:Incubate(eggItem.Metadata, timeElapsed)
		self.Inventory.Items[eggId].Metadata = newEggData
		print(string.format("[EconomyService] Ovo %s incubado. Tempo: %d", eggId, timeElapsed))
		return newEggData
	else
		print(string.format("[EconomyService] Ovo %s já foi incubado", eggId))
		return nil
	end
end

-- Salva inventário no DataStore
function EconomyService:SaveInventory()
	local userId = self.Player.UserId
	local inventoryData = self.Inventory:GetAllItems()
	
	local success, err = pcall(function()
		playerDataStore:SetAsync(tostring(userId) .. "_Inventory", inventoryData)
	end)
	
	if not success then
		print(string.format("[EconomyService] Erro ao salvar inventário para %s: %s", self.Player.Name, tostring(err)))
	else
		print(string.format("[EconomyService] Inventário salvo para %s", self.Player.Name))
	end
end

-- Carrega inventário do DataStore
function EconomyService:LoadInventory()
	local userId = self.Player.UserId
	local success, data = pcall(function()
		return playerDataStore:GetAsync(tostring(userId) .. "_Inventory")
	end)
	
	if success and data then
		self.Inventory = InventoryModule.new(30)
		for itemId, itemData in pairs(data) do
			self.Inventory.Items[itemId] = itemData
		end
		print(string.format("[EconomyService] Inventário carregado para %s", self.Player.Name))
	else
		print(string.format("[EconomyService] Erro ao carregar inventário para %s: %s", self.Player.Name, tostring(data)))
	end
end

return EconomyService