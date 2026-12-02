--!strict
-- EconomyService.luau (ModuleScript)
-- Serviço de Economia para SKY HATCH LEGENDS
-- Integrado com Inventário e Sistema de Ovos

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local InventoryModule = require(ReplicatedStorage.Shared.InventoryModule)
local EggSystemModule = require(ReplicatedStorage.Shared.EggSystemModule)

local EconomyService = {}
EconomyService.__index = EconomyService

-- Configurações
local DATA_STORE_NAME = "SkyHatchEconomyData"
local DATA_VERSION = 2
local COIN_KEY = "Coins"
local GEM_KEY = "Gems"
local INVENTORY_KEY = "Inventory"

-- Instância de DataStore
local playerDataStore = DataStoreService:GetDataStore(DATA_STORE_NAME)

-- Cache local (fonte de verdade em memória da sessão)
local playerCache = {}

function EconomyService.new(player: Player)
	local self = setmetatable({}, EconomyService)
	self.Player = player
	self.Coins = 0
	self.Gems = 0
	self.Inventory = InventoryModule.new(30)
	self.EggSystem = EggSystemModule.new()
	self._loaded = false
	return self
end

-- Inicialização chamada pelo entrypoint do servidor.
function EconomyService.init()
	print("[EconomyService] Serviço de economia pronto.")
	return true
end

-- Monta o registro ÚNICO (moedas + gemas + inventário).
function EconomyService:_buildRecord(): { [string]: any }
	return {
		Version = DATA_VERSION,
		[COIN_KEY] = self.Coins,
		[GEM_KEY] = self.Gems,
		[INVENTORY_KEY] = self.Inventory:GetAllItems()
	}
end

function EconomyService:_applyRecord(record: { [string]: any })
	self.Coins = record[COIN_KEY] or 0
	self.Gems = record[GEM_KEY] or 0
	if record[INVENTORY_KEY] then
		self.Inventory = InventoryModule.new(30)
		for itemId, itemData in pairs(record[INVENTORY_KEY]) do
			self.Inventory.Items[itemId] = itemData
		end
	end
	playerCache[self.Player.UserId] = self:_buildRecord()
end

-- Carrega dados do DataStore e MIGRA o formato antigo (duas chaves) para
-- um único registro atômico, preservando moedas, gemas e inventário.
function EconomyService:LoadData()
	local userId = self.Player.UserId
	local key = tostring(userId)
	local success, record = pcall(function()
		return playerDataStore:GetAsync(key)
	end)

	if success and record then
		if record.Version or record[INVENTORY_KEY] ~= nil then
			self:_applyRecord(record)
		else
			-- Formato legado: a chave principal tinha apenas moedas/gemas e o
			-- inventário ficava em "<userId>_Inventory".
			local invSuccess, legacyInventory = pcall(function()
				return playerDataStore:GetAsync(key .. "_Inventory")
			end)
			record[INVENTORY_KEY] = (invSuccess and legacyInventory) or {}
			record.Version = DATA_VERSION
			self:_applyRecord(record)
			self:SaveData() -- migração persistida em um único registro
			print(string.format("[EconomyService] Dados legados migrados para %s", self.Player.Name))
		end
		self._loaded = true
		print(string.format("[EconomyService] Dados carregados para %s: %d moedas, %d gemas", self.Player.Name, self.Coins, self.Gems))
		return
	end

	if success then
		-- Jogador novo (registro nil)
		self.Coins = 100
		self.Gems = 5
		self.Inventory = InventoryModule.new(30)
		self._loaded = true
		playerCache[userId] = self:_buildRecord()
		print(string.format("[EconomyService] Novo jogador %s inicializado", self.Player.Name))
		return
	end

	print(string.format("[EconomyService] Erro ao carregar dados para %s: %s", self.Player.Name, tostring(record)))
	self.Coins = 100
	self.Gems = 5
	self.Inventory = InventoryModule.new(30)
	self._loaded = true
	playerCache[userId] = self:_buildRecord()
end

-- Salva moedas, gemas e inventário juntos em UMA chamada SetAsync.
function EconomyService:SaveData(): boolean
	local userId = self.Player.UserId
	local data = self:_buildRecord()

	local success, err = pcall(function()
		playerDataStore:SetAsync(tostring(userId), data)
	end)

	if not success then
		print(string.format("[EconomyService] Erro ao salvar dados para %s: %s", self.Player.Name, tostring(err)))
		return false
	end

	playerCache[userId] = data
	print(string.format("[EconomyService] Dados salvos para %s", self.Player.Name))
	return true
end

-- Compatibilidade: inventário agora faz parte do mesmo registro.
function EconomyService:SaveInventory(): boolean
	return self:SaveData()
end

-- Compatibilidade: carregar inventário garante o registro unificado carregado.
function EconomyService:LoadInventory()
	if not self._loaded then
		self:LoadData()
	end
end

-- Adiciona moedas
function EconomyService:AddCoins(amount: number)
	if amount > 0 then
		self.Coins = self.Coins + amount
		if playerCache[self.Player.UserId] then
			playerCache[self.Player.UserId][COIN_KEY] = self.Coins
		end
		print(string.format("[EconomyService] %s ganhou %d moedas. Total: %d", self.Player.Name, amount, self.Coins))
	end
end

-- Adiciona gemas
function EconomyService:AddGems(amount: number)
	if amount > 0 then
		self.Gems = self.Gems + amount
		if playerCache[self.Player.UserId] then
			playerCache[self.Player.UserId][GEM_KEY] = self.Gems
		end
		print(string.format("[EconomyService] %s ganhou %d gemas. Total: %d", self.Player.Name, amount, self.Gems))
	end
end

-- Remove moedas
function EconomyService:RemoveCoins(amount: number): boolean
	if amount > 0 and self.Coins >= amount then
		self.Coins = self.Coins - amount
		if playerCache[self.Player.UserId] then
			playerCache[self.Player.UserId][COIN_KEY] = self.Coins
		end
		return true
	end
	return false
end

-- Remove gemas
function EconomyService:RemoveGems(amount: number): boolean
	if amount > 0 and self.Gems >= amount then
		self.Gems = self.Gems - amount
		if playerCache[self.Player.UserId] then
			playerCache[self.Player.UserId][GEM_KEY] = self.Gems
		end
		return true
	end
	return false
end

-- Compra de Ovo: se o inventário estiver cheio, devolve as moedas.
function EconomyService:BuyEgg(): { [string]: any }?
	local cost = 50 -- Custo em moedas
	if not self:RemoveCoins(cost) then
		print(string.format("[EconomyService] %s não tem moedas suficientes para comprar um ovo", self.Player.Name))
		return nil
	end

	local eggData = self.EggSystem:GenerateEggData()
	local added = self.Inventory:AddItem(eggData.Id, 1, {
		Name = eggData.Name,
		Rarity = eggData.Rarity,
		Element = eggData.Element,
		Level = eggData.Level,
		IsDragon = false,
		IncubationTime = eggData.IncubationTime,
		CurrentIncubation = 0,
		IsHatched = false
	})

	if not added then
		-- Inventário cheio: desfaz o desconto e NÃO entrega o ovo.
		self:AddCoins(cost)
		print(string.format("[EconomyService] Inventário cheio para %s; compra cancelada e moedas devolvidas.", self.Player.Name))
		return nil
	end

	print(string.format("[EconomyService] %s comprou um ovo %s", self.Player.Name, eggData.Rarity))
	return eggData
end

-- Incuba um ovo e transfere o dragão para o inventário.
function EconomyService:IncubateEgg(eggId: string, timeElapsed: number): { [string]: any }?
	local eggItem = self.Inventory:GetItem(eggId)
	if not eggItem then
		print(string.format("[EconomyService] Ovo %s não encontrado", eggId))
		return nil
	end

	local metadata = eggItem.Metadata
	if not metadata then
		print(string.format("[EconomyService] Ovo %s sem metadados", eggId))
		return nil
	end
	if metadata.IsHatched then
		print(string.format("[EconomyService] Ovo %s já foi incubado", eggId))
		return nil
	end

	local newEggData = self.EggSystem:Incubate(metadata :: any, timeElapsed)
	eggItem.Metadata = newEggData :: any

	if not newEggData.IsHatched then
		print(string.format("[EconomyService] Ovo %s incubando: %d/%d", eggId, newEggData.CurrentIncubation, newEggData.IncubationTime))
		return newEggData
	end

	local dragon = newEggData.HatchedDragon
	if not dragon then
		print(string.format("[EconomyService] Ovo %s eclodiu sem dragão gerado", eggId))
		return newEggData
	end

	local added = self.Inventory:AddItem(dragon.Id, 1, {
		Name = dragon.Name,
		Rarity = dragon.Rarity,
		Element = dragon.Element,
		Level = dragon.Level,
		IsDragon = true
	})

	if not added then
		-- Inventário cheio: mantém o ovo sem eclodir para não perder o dragão.
		newEggData.IsHatched = false
		newEggData.HatchedDragon = nil
		print(string.format("[EconomyService] Inventário cheio: dragão de %s não transferido; ovo preservado.", self.Player.Name))
		return nil
	end

	-- Consome o ovo já eclodido (o dragão agora é um item separado).
	self.Inventory:RemoveItem(eggId, 1)
	print(string.format("[EconomyService] Ovo %s eclodiu: %s", eggId, dragon.Name))
	return newEggData
end

function EconomyService:GetDragonCount(): number
	return self.Inventory:GetDragonCount()
end

return EconomyService
