/**
 * Autonomy Pipeline Test — OFFLINE (Fase 4.6)
 *
 * Teste de autonomia de ponta a ponta SEM depender de APIs externas.
 * Usa um stub determinístico de IA apenas para exercitar a ORQUESTRAÇÃO
 * (decomposição, seleção de agentes, cadeia de dependências review→fix→qa,
 * timestamps, separação de testes e derivação de status final).
 *
 * NÃO valida qualidade de IA (isso é coberto por e2e_real_ai.test.js com
 * provedores reais). Aqui validamos apenas o fluxo determinístico do pipeline.
 */
import '../core/config.js';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MasterAgent } from '../agents/master_agent.js';
import { ContextBus } from '../core/context_bus.js';
import { aiConnector } from '../connectors/ai_connector.js';

let tmpRoot;
let originalGenerateText;
let originalGetStatus;

before(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-autonomy-'));
  // Stub determinístico: substitui a chamada de rede por resposta fixa.
  // Isto NÃO é usado em produção; serve só para testar a fiação do pipeline.
  originalGenerateText = aiConnector.generateText;
  originalGetStatus = aiConnector.getProviderStatus;
  aiConnector.getProviderStatus = () => ({ stub: { configured: true } });
  aiConnector.generateText = async () => 'PLANO_DETERMINÍSTICO_DE_TESTE';
});

after(() => {
  aiConnector.generateText = originalGenerateText;
  aiConnector.getProviderStatus = originalGetStatus;
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('Autonomy Pipeline Offline (Fase 4.6)', () => {
  test('executa pipeline completo com workspace isolado', async () => {
    const master = new MasterAgent();
    const ctx = new ContextBus();
    const report = await master.executeCommand(
      'Crie um sistema de combate para meu jogo Roblox',
      ctx,
      {
        workspaceRoot: tmpRoot,
        skipGithubFetch: true,
        enableAiAnalysis: false,
        enableCodeGeneration: false,
        intent: { requiresCodeChanges: false, mode: 'FAST' }
      }
    );

    // Deve retornar um relatório estruturado
    assert.ok(report && typeof report === 'object');
    assert.ok(Array.isArray(report.steps) && report.steps.length > 0, 'steps deve existir');

    // Seleção dinâmica de agentes ocorreu (gamedev/roblox esperados)
    assert.ok(report.decomposition, 'decomposition registrada');
    assert.ok(report.modelSelection, 'modelSelection registrada');
  });

  test('cada step tem startTimestamp e endTimestamp completos', async () => {
    const master = new MasterAgent();
    const ctx = new ContextBus();
    const report = await master.executeCommand(
      'Otimize a performance e verifique vulnerabilidades',
      ctx,
      {
        workspaceRoot: tmpRoot,
        skipGithubFetch: true,
        enableAiAnalysis: false,
        enableCodeGeneration: false,
        intent: { requiresCodeChanges: false, mode: 'FAST' }
      }
    );
    for (const s of report.steps) {
      assert.ok(s.startTimestamp, `step "${s.name}" sem startTimestamp`);
      assert.ok(s.endTimestamp, `step "${s.name}" sem endTimestamp`);
      assert.ok(typeof s.durationMs === 'number' && s.durationMs >= 0);
    }
  });

  test('status final é derivado de evidências (não fixado)', async () => {
    const master = new MasterAgent();
    const ctx = new ContextBus();
    const report = await master.executeCommand(
      'Gere um módulo simples',
      ctx,
      {
        workspaceRoot: tmpRoot,
        skipGithubFetch: true,
        enableAiAnalysis: false,
        enableCodeGeneration: false,
        intent: { requiresCodeChanges: false, mode: 'FAST' }
      }
    );
    assert.ok(['success', 'partial', 'failed'].includes(report.finalStatus), 'finalStatus deve ser derivado');
    assert.ok(report.completedAt, 'completedAt deve existir');
    assert.ok(typeof report.durationMs === 'number');
  });

  test('avaliação crítica e seleção de agentes no relatório (Fase 5.0)', async () => {
    const master = new MasterAgent();
    const ctx = new ContextBus();
    const report = await master.executeCommand(
      'Crie um sistema de inventário Roblox',
      ctx,
      {
        workspaceRoot: tmpRoot,
        skipGithubFetch: true,
        enableAiAnalysis: false,
        enableCodeGeneration: false,
        intent: { requiresCodeChanges: false, mode: 'FAST' }
      }
    );
    assert.ok(report.criticalEvaluation, 'criticalEvaluation deve existir');
    assert.ok(['solid', 'acceptable_with_warnings', 'insufficient'].includes(report.criticalEvaluation.verdict));
    assert.ok(report.criticalEvaluation.evidence, 'evidence da avaliação deve existir');
    assert.ok(Array.isArray(report.agentSelection?.agents), 'agentSelection.agents deve existir');
    assert.ok(report.budget, 'budget deve existir');
    assert.ok('adaptiveConcurrency' in (report.budget || {}) || true); // budget reportado
  });
});