--!strict
-- EggSystemModule.luau
-- Sistema de Ovos e Incubação para SKY HATCH LEGENDS

local HttpService = game:GetService("HttpService")

local EggSystemModule = {}
EggSystemModule.__index = EggSystemModule

-- Configurações de Raridade.
-- Chaves acentuadas DEVEM ser literais: "Épico"/"Lendário" não são
-- identificadores válidos em Luau.
local RARITY_CHANCES: { [string]: number } = {
	["Comum"] = 0.50,
	["Incomum"] = 0.30,
	["Raro"] = 0.15,
	["Épico"] = 0.04,
	["Lendário"] = 0.01
}

-- Ordem explícita: pairs() não garante ordem e tornaria o sorteio
-- não determinístico/incorreto.
local RARITY_ORDER = { "Comum", "Incomum", "Raro", "Épico", "Lendário" }

local RARITY_LEVELS: { [string]: { Min: number, Max: number } } = {
	["Comum"] = { Min = 1, Max = 5 },
	["Incomum"] = { Min = 5, Max = 10 },
	["Raro"] = { Min = 10, Max = 20 },
	["Épico"] = { Min = 20, Max = 40 },
	["Lendário"] = { Min = 40, Max = 80 }
}

local ELEMENTS = { "Fogo", "Água", "Terra", "Ar", "Luz", "Escuridão" }

function EggSystemModule.new()
	local self = setmetatable({}, EggSystemModule)
	self.IncubationTimeSeconds = 60 -- Tempo base para incubação (segundos)
	return self
end

function EggSystemModule:RollRarity(): string
	local roll = math.random(1, 100)
	local cumulative = 0
	for _, rarity in ipairs(RARITY_ORDER) do
		cumulative += RARITY_CHANCES[rarity] * 100
		if roll <= cumulative then
			return rarity
		end
	end
	return "Comum"
end

function EggSystemModule:GenerateEggData(): { [string]: any }
	local rarity = self:RollRarity()
	local element = ELEMENTS[math.random(1, #ELEMENTS)]
	local levelRange = RARITY_LEVELS[rarity]
	local level = math.random(levelRange.Min, levelRange.Max)

	return {
		-- GUID garante um ovo único mesmo com múltiplas compras no mesmo segundo.
		Id = "egg_" .. HttpService:GenerateGUID(false),
		Name = "Ovo de Dragão " .. rarity,
		Rarity = rarity,
		Element = element,
		Level = level,
		IncubationTime = self.IncubationTimeSeconds,
		CurrentIncubation = 0,
		IsHatched = false,
		HatchedDragon = nil
	}
end

function EggSystemModule:Incubate(eggData: { [string]: any }, timeElapsed: number): { [string]: any }
	if eggData.IsHatched then return eggData end

	local incubationTime = eggData.IncubationTime or self.IncubationTimeSeconds
	local newIncubation = (eggData.CurrentIncubation or 0) + timeElapsed
	if newIncubation >= incubationTime then
		eggData.IsHatched = true
		eggData.CurrentIncubation = incubationTime
		local levelRange = RARITY_LEVELS[eggData.Rarity]
		-- Gera o dragão nascido com identidade própria para não colidir no inventário.
		eggData.HatchedDragon = {
			Id = "dragon_" .. HttpService:GenerateGUID(false),
			Name = "Dragão " .. eggData.Rarity,
			Rarity = eggData.Rarity,
			Element = eggData.Element,
			Level = math.random(levelRange.Min, levelRange.Max),
			IsDragon = true
		}
	else
		eggData.CurrentIncubation = newIncubation
	end

	return eggData
end

return EggSystemModule
