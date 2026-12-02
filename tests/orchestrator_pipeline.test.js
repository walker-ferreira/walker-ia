import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { orchestrator } from '../core/orchestrator.js';

// Isola memória/task queue em diretório temporário: a preferência de Auto
// GitHub Sync começa desligada e o estado real do usuário não é tocado.
const isolatedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-pipeline-'));
process.env.WALKER_WORKSPACE_ROOT = isolatedRoot;

test.after(() => {
  delete process.env.WALKER_WORKSPACE_ROOT;
  try { fs.rmSync(isolatedRoot, { recursive: true, force: true }); } catch {}
});

test('Orchestrator executa o pipeline local completo sem publicar no GitHub', async () => {
  // Prepara o contexto com um script Luau contendo erros intencionais
  orchestrator.contextBus.setProject('/mock/roblox', 'TestGame', 'roblox');
  orchestrator.contextBus.setFile('src/server/EconomyService.server.luau', `
-- Serviço de Economia com bugs para teste
local Players = game:GetService("Players")

Players.PlayerAdded:connect(function(player)
    print("Jogador: " .. player.Name)
`); // Falta o 'end)' e usa ':connect' legado

  const command = 'Revise meu jogo Roblox e corrija os problemas.';
  const result = await orchestrator.runCommand(command, { repo: 'test-roblox-experience', enableCodeGeneration: false });

  assert.equal(result.command, command);

  // As etapas essenciais do pipeline precisam ter rodado de verdade
  const stepNames = result.steps.map(s => s.name).join(' | ');
  assert.ok(result.steps.length >= 5, `Pipeline deve executar todas as etapas essenciais (executou: ${stepNames})`);
  assert.match(stepNames, /Análise Estática e Auditoria de Segurança/i);
  assert.match(stepNames, /Correção Automática de Falhas/i);
  assert.match(stepNames, /Validação Estática e Testes/i);
  assert.match(stepNames, /Integração Contínua/i);

  assert.ok(result.reviewSummary.totalFindings > 0, 'Review Agent deve identificar falhas');
  assert.ok(result.fixesSummary.appliedFixesCount > 0, 'Fix Agent deve corrigir falhas');
  assert.ok(result.testSummary.allPassed, 'Test Agent deve aprovar após correções');

  // Sem autorização explícita, nada pode ser enviado ao GitHub
  assert.equal(result.githubSummary, null, 'Nenhum envio ao GitHub sem pushToGithub=true');

  // Deploy não pode fingir publicação
  assert.equal(result.deploySummary.published, false);
  assert.match(result.deploySummary.summary, /não executada|Nenhum envio|pendente/i);
});
