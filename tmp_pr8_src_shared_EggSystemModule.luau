--!strict
-- EggSystemModule.luau
-- Sistema de Ovos e Incubação para SKY HATCH LEGENDS

local EggSystemModule = {}
EggSystemModule.__index = EggSystemModule

-- Configurações de Raridade
local RARITY_CHANCES = {
	Comum = 0.50,
	Incomum = 0.30,
	Raro = 0.15,
	Épico = 0.04,
	Lendário = 0.01
}

local RARITY_LEVELS = {
	Comum = { Min = 1, Max = 5 },
	Incomum = { Min = 5, Max = 10 },
	Raro = { Min = 10, Max = 20 },
	Épico = { Min = 20, Max = 40 },
	Lendário = { Min = 40, Max = 80 }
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
	for rarity, chance in pairs(RARITY_CHANCES) do
		cumulative += chance * 100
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
		Id = "egg_" .. tostring(os.time()) .. "_" .. tostring(math.random(1000, 9999)),
		Name = "Ovo de Dragão " .. rarity,
		Rarity = rarity,
		Element = element,
		IncubationTime = self.IncubationTimeSeconds,
		CurrentIncubation = 0,
		IsHatched = false,
		HatchedDragon = nil
	}
end

function EggSystemModule:Incubate(eggData: { [string]: any }, timeElapsed: number): { [string]: any }
	if eggData.IsHatched then return eggData end
	
	local newIncubation = (eggData.CurrentIncubation or 0) + timeElapsed
	if newIncubation >= eggData.IncubationTime then
		eggData.IsHatched = true
		eggData.CurrentIncubation = eggData.IncubationTime
		-- Gera o dragão nascido
		eggData.HatchedDragon = {
			Id = "dragon_" .. tostring(os.time()) .. "_" .. tostring(math.random(1000, 9999)),
			Name = "Dragão " .. eggData.Rarity,
			Rarity = eggData.Rarity,
			Element = eggData.Element,
			Level = math.random(RARITY_LEVELS[eggData.Rarity].Min, RARITY_LEVELS[eggData.Rarity].Max),
			IsDragon = true
		}
	else
		eggData.CurrentIncubation = newIncubation
	end
	
	return eggData
end

return EggSystemModule