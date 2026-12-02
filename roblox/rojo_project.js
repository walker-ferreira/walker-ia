/**
 * Rojo Project Manager
 * Gerencia projetos compatíveis com Rojo sem abrir ou depender do Roblox Studio.
 */
export class RojoProjectManager {
  static createDefaultStructure(gameName = 'WalkerRobloxGame') {
    const projectJson = {
      name: gameName,
      tree: {
        $className: 'DataModel',
        ServerScriptService: {
          $className: 'ServerScriptService',
          Server: {
            $path: 'src/server'
          }
        },
        ReplicatedStorage: {
          $className: 'ReplicatedStorage',
          Shared: {
            $path: 'src/shared'
          }
        },
        StarterPlayer: {
          $className: 'StarterPlayer',
          StarterPlayerScripts: {
            $className: 'StarterPlayerScripts',
            Client: {
              $path: 'src/client'
            }
          }
        }
      }
    };

    const starterFiles = {
      'default.project.json': JSON.stringify(projectJson, null, 2),
      'src/server/init.server.luau': `-- [WALKER IA] ServerScriptService Entry Point
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SharedModules = ReplicatedStorage:WaitForChild("Shared")

print("[WALKER IA] Servidor iniciado com sucesso.")
`,
      'src/client/init.client.luau': `-- [WALKER IA] StarterPlayerScripts Entry Point
local Players = game:GetService("Players")
local localPlayer = Players.LocalPlayer

print("[WALKER IA] Cliente iniciado para: " .. localPlayer.Name)
`,
      'src/shared/NetworkConfig.luau': `-- [WALKER IA] Configuração de Rede Compartilhada
local NetworkConfig = {}
NetworkConfig.VERSION = "1.0.0"

function NetworkConfig.getRemoteNames()
    return {
        SyncPlayerData = "SyncPlayerData",
        PlayerAction = "PlayerAction"
    }
end

return NetworkConfig
`
    };

    return starterFiles;
  }

  static validateProject(filesMap) {
    const hasProjectJson = filesMap.has('default.project.json');
    const luauFiles = Array.from(filesMap.keys()).filter(k => k.endsWith('.luau') || k.endsWith('.lua'));

    const serverFiles = luauFiles.filter(k => k.includes('src/server') || k.endsWith('.server.luau'));
    const clientFiles = luauFiles.filter(k => k.includes('src/client') || k.endsWith('.client.luau'));
    const sharedFiles = luauFiles.filter(k => k.includes('src/shared'));

    return {
      isRojoCompatible: hasProjectJson,
      totalLuauFiles: luauFiles.length,
      distribution: {
        server: serverFiles.length,
        client: clientFiles.length,
        shared: sharedFiles.length
      },
      valid: hasProjectJson && luauFiles.length > 0
    };
  }
}
