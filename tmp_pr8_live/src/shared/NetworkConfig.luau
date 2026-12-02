-- [WALKER IA] Configuração de Rede Compartilhada
local NetworkConfig = {}
NetworkConfig.VERSION = "1.0.0"

function NetworkConfig.getRemoteNames()
    return {
        SyncPlayerData = "SyncPlayerData",
        PlayerAction = "PlayerAction"
    }
end

return NetworkConfig
