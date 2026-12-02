--!strict
-- InventoryModule.luau
-- Módulo de Inventário expandido para SKY HATCH LEGENDS
-- Suporta itens comuns e Dragões com metadados avançados

export type DragonData = {
	Id: string,
	Name: string,
	Rarity: string,
	Element: string,
	Level: number,
	IsDragon: boolean
}

export type ItemStack = {
	Id: string,
	Quantity: number,
	Metadata: {
		Name: string?,
		Rarity: string?, -- "Comum", "Incomum", "Raro", "Épico", "Lendário"
		Element: string?, -- "Fogo", "Água", "Terra", "Ar", "Luz", "Escuridão"
		Level: number?,
		IsDragon: boolean?,
		-- Campos de incubação gravados por EconomyService:BuyEgg/IncubateEgg
		IncubationTime: number?,
		CurrentIncubation: number?,
		IsHatched: boolean?,
		HatchedDragon: DragonData?
	}?
}

local InventoryModule = {}
InventoryModule.__index = InventoryModule

function InventoryModule.new(maxSlots: number)
	local self = setmetatable({}, InventoryModule)
	self.MaxSlots = maxSlots or 30
	self.Items = {} :: { [string]: ItemStack }
	return self
end

function InventoryModule:AddItem(itemId: string, amount: number, metadata: { [string]: any }?): boolean
	if amount <= 0 then return false end

	-- Verifica se o item já existe
	if self.Items[itemId] then
		local stack = self.Items[itemId] :: ItemStack
		stack.Quantity = stack.Quantity + amount
		return true
	end

	-- Verifica espaço disponível
	local count = 0
	for _ in pairs(self.Items) do count += 1 end
	if count >= self.MaxSlots then return false end

	-- Cria novo item
	self.Items[itemId] = {
		Id = itemId,
		Quantity = amount,
		Metadata = (metadata or {}) :: any
	}
	return true
end

function InventoryModule:RemoveItem(itemId: string, amount: number): boolean
	local stack = self.Items[itemId] :: ItemStack?
	if not stack or amount <= 0 or stack.Quantity < amount then return false end

	stack.Quantity = stack.Quantity - amount
	if stack.Quantity <= 0 then
		self.Items[itemId] = nil
	end
	return true
end

function InventoryModule:GetItem(itemId: string): ItemStack?
	return self.Items[itemId]
end

function InventoryModule:GetAllItems(): { [string]: ItemStack }
	return self.Items
end

function InventoryModule:Clear()
	self.Items = {}
end

function InventoryModule:GetDragonCount(): number
	local count = 0
	for _, rawItem in pairs(self.Items) do
		local item = rawItem :: ItemStack
		if item.Metadata and item.Metadata.IsDragon then
			count += item.Quantity
		end
	end
	return count
end

return InventoryModule
