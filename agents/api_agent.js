import { BaseAgent } from './base_agent.js';
import { githubConnector } from '../connectors/github_connector.js';
import { robloxCloud } from '../connectors/roblox_open_cloud.js';
import { aiConnector } from '../connectors/ai_connector.js';

export class ApiAgent extends BaseAgent {
  constructor() {
    super('API_AGENT', 'Integrador de Serviços Externos e APIs');
  }

  async checkIntegrationsStatus() {
    return this.run('Verificar Status de Integrações', async () => {
      const status = {
        github: {
          configured: githubConnector.isConfigured(),
          owner: githubConnector.owner || 'Não configurado'
        },
        robloxCloud: {
          configured: robloxCloud.isConfigured(),
          universeId: robloxCloud.universeId || 'Não configurado',
          placeId: robloxCloud.placeId || 'Não configurado'
        },
        aiProviders: aiConnector.getProviderStatus()
      };
      return { summary: 'Status das APIs coletado.', status };
    });
  }
}

export const apiAgent = new ApiAgent();
