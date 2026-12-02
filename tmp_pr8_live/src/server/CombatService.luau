--!strict
-- CombatService.luau (ModuleScript)
-- Serviço de combate do SKY HATCH LEGENDS
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local CombatService = {}
local COOLDOWN_SECONDS = 0.45
local MAX_REACH_STUDS = 14
local lastAttackTime: { [number]: number } = {}

local function getRemote(): RemoteEvent
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	if not remotes then
		local folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = ReplicatedStorage
		remotes = folder
	end
	local event = remotes:FindFirstChild("AttackRequest")
	if not event then
		local remote = Instance.new("RemoteEvent")
		remote.Name = "AttackRequest"
		remote.Parent = remotes
		event = remote
	end
	return event :: RemoteEvent
end

function CombatService.Init()
	local attackRemote = getRemote()
	attackRemote.OnServerEvent:Connect(function(player: Player, targetUserId: number)
		local now = os.clock()
		if lastAttackTime[player.UserId] and (now - lastAttackTime[player.UserId]) < COOLDOWN_SECONDS then
			return
		end
		lastAttackTime[player.UserId] = now

		local targetPlayer = Players:GetPlayerByUserId(targetUserId)
		if not targetPlayer or targetPlayer == player then return end

		local char = player.Character
		local targetChar = targetPlayer.Character
		if not char or not targetChar then return end

		local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
		local targetRoot = targetChar:FindFirstChild("HumanoidRootPart") :: BasePart?
		local targetHumanoid = targetChar:FindFirstChildOfClass("Humanoid")
		if not root or not targetRoot or not targetHumanoid or targetHumanoid.Health <= 0 then return end

		if (root.Position - targetRoot.Position).Magnitude <= MAX_REACH_STUDS then
			targetHumanoid:TakeDamage(15)
		end
	end)

	Players.PlayerRemoving:Connect(function(player: Player)
		lastAttackTime[player.UserId] = nil
	end)
end

-- A inicialização é feita pelo entrypoint (init.server.luau) para evitar
-- dupla inicialização quando o módulo é exigido mais de uma vez.
return CombatService
