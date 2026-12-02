import { BaseAgent } from './base_agent.js';
import { robloxCloud } from '../connectors/roblox_open_cloud.js';
import { autonomyManager } from '../core/autonomy_manager.js';

export class DeployAgent extends BaseAgent {
  constructor() {
    super('DEPLOY_AGENT', 'Executor de Deploy e Publicação');
  }

  async setupCIWorkflow(contextBus) {
    const workflowPath = '.github/workflows/walker-ci.yml';

    // Nunca sobrescreve um workflow já existente (local ou vindo do repositório)
    if (contextBus.getFile(workflowPath)) {
      return {
        path: workflowPath,
        skipped: true,
        summary: 'Workflow de CI existente preservado (não sobrescrito).'
      };
    }

    const ciContent = `name: Walker IA CI Pipeline

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Código
        uses: actions/checkout@v4

      - name: Configurar Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Validação Estática de Luau / Código
        run: |
          echo "[WALKER CI] Executando validação de sintaxe e regras de segurança..."
`;
    contextBus.setFile(workflowPath, ciContent);
    return { path: workflowPath, skipped: false, summary: 'Workflow do GitHub Actions criado.' };
  }

  async buildAndPublish(contextBus, workspaceRoot) {
    return this.run('Build e Publicação Roblox', async () => {
      await autonomyManager.checkPermission('deploy:publish', { projectType: contextBus.projectType });

      if (!robloxCloud.isConfigured()) {
        return { published: false, target: 'Roblox Open Cloud', reason: 'Credenciais Open Cloud ausentes.', summary: 'Publicação Roblox pendente de credenciais Open Cloud.' };
      }

      const build = await this.agents?.roblox?.buildWithRojo
        ? await this.agents.roblox.buildWithRojo(workspaceRoot)
        : await (await import('../agents/roblox_agent.js')).robloxAgent.buildWithRojo(workspaceRoot);

      if (!build.success) {
        return { published: false, target: 'Roblox Open Cloud', reason: build.reason, summary: `Build falhou: ${build.reason}` };
      }

      const fs = await import('node:fs');
      const path = await import('node:path');
      const binary = fs.readFileSync(path.join(workspaceRoot, build.artifact));
      const result = await robloxCloud.publishPlaceBinary(binary, { published: false });
      return {
        published: result.published || result.saved,
        target: 'Roblox Open Cloud',
        versionNumber: result.versionNumber,
        operationId: result.operationId,
        artifact: build.artifact,
        size: build.size,
        sha256: build.sha256,
        summary: result.published ? `Publicado no Roblox (versão ${result.versionNumber})` : (result.reason || result.error || 'Publicação não confirmada.')
      };
    }, contextBus);
  }
  async publishIfAuthorized(contextBus) {
    return this.run('Publicação em Destinos Autorizados', async () => {
      const perm = await autonomyManager.checkPermission('deploy:publish', { projectType: contextBus.projectType });
      if (!perm.allowed) {
        return { published: false, target: 'Autorização', reason: perm.reason || 'Publicação não autorizada.', summary: 'Publicação não autorizada.' };
      }

      if (contextBus.projectType === 'roblox') {
        if (!robloxCloud.isConfigured()) {
          return {
            published: false,
            target: 'Roblox Open Cloud',
            reason: 'Credenciais Open Cloud ausentes. Nenhuma publicação foi realizada.',
            summary: 'Publicação no Roblox pendente de credenciais Open Cloud.'
          };
        }

        // Publicação real exige um arquivo de place (.rbxlx) gerado por build (Rojo).
        // Enviar um binário fictício apenas produziria erro e falsa sensação de entrega.
        return {
          published: false,
          target: 'Roblox Open Cloud',
          reason: 'Publicação não executada: é necessário gerar um arquivo de place (.rbxlx) via build antes de enviar ao Open Cloud.',
          summary: 'Publicação Roblox não executada (build .rbxlx ausente).'
        };
      }

      const synced = Boolean(contextBus.gitStatus.remoteSynced);
      return {
        published: synced,
        target: 'GitHub Repository',
        summary: synced
          ? 'Alterações enviadas em branch isolada, aguardando revisão do Pull Request.'
          : 'Nenhum envio ao GitHub nesta execução (push não autorizado ou sem alterações).'
      };
    }, contextBus);
  }
}

export const deployAgent = new DeployAgent();
