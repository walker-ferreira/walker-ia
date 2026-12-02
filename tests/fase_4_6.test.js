import { test, describe } from 'node:test';
import assert from 'node:assert';
import { selectAgents, SPECIALIZED_AGENTS } from '../core/agent_registry.js';
import { SelfHealingCycle } from '../core/self_healing.js';
import { ContextBus } from '../core/context_bus.js';
import { ProviderManager, FREE_MODELS } from '../core/provider_manager.js';
import ProjectMemory from '../core/project_memory.js';
import { AiResponseCache } from '../core/ai_cache.js';

describe('Agent Registry (Fase 4.6)', () => {
  test('registra 11 agentes especializados', () => {
    assert.equal(Object.keys(SPECIALIZED_AGENTS).length, 11);
  });

  test('seleciona apenas agentes relevantes ao comando', () => {
    const sel = selectAgents('Crie um sistema de combate para meu jogo Roblox');
    assert.ok(sel.agents.includes('gamedev'));
    assert.ok(sel.agents.includes('roblox'));
    assert.ok(sel.agents.includes('architect')); // base
    assert.ok(sel.agents.includes('qa')); // base
    // Não deve incluir agentes irrelevantes
    assert.ok(!sel.agents.includes('database'));
  });

  test('sempre inclui architect e qa como base', () => {
    const sel = selectAgents('Olá');
    assert.ok(sel.agents.includes('architect'));
    assert.ok(sel.agents.includes('qa'));
  });

  test('detecção de segurança e performance', () => {
    const sel = selectAgents('Otimize a performance e verifique vulnerabilidades de segurança');
    assert.ok(sel.agents.includes('security'));
    assert.ok(sel.agents.includes('performance'));
  });
});

describe('Self-Healing Cycle (Fase 4.6)', () => {
  test('cura erro de :connect e revalida', async () => {
    const ctx = new ContextBus();
    ctx.setFile('test.luau', 'local x = game:GetService("Players")\nx:connect(function() end)');
    const cycle = new SelfHealingCycle({ contextBus: ctx, maxAttempts: 3 });
    const result = await cycle.heal([{ testName: 'Validação: test.luau', passed: false }]);
    assert.ok(result.fixedFiles.includes('test.luau'));
    assert.ok(result.attempts <= 3);
  });

  test('respeita limite de tentativas (sem loop infinito)', async () => {
    const ctx = new ContextBus();
    // Código sem correção determinística possível
    ctx.setFile('bad.luau', 'local x = ');
    const cycle = new SelfHealingCycle({ contextBus: ctx, maxAttempts: 2 });
    const result = await cycle.heal([{ testName: 'Validação: bad.luau', passed: false }]);
    assert.ok(result.attempts <= 2, 'Não deve exceder maxAttempts');
  });
});

describe('Provider Manager (Fase 4.6)', () => {
  test('detecta modelos gratuitos', () => {
    const pm = new ProviderManager();
    const free = pm.detectFreeModels();
    assert.ok(Array.isArray(free));
  });

  test('verifica orçamento', () => {
    const pm = new ProviderManager();
    const check = pm.checkBudget();
    assert.ok(typeof check.allowed === 'boolean');
  });

  test('setBudget atualiza limites', () => {
    const pm = new ProviderManager();
    pm.setBudget({ maxTokensPerSession: 500 });
    assert.equal(pm.budget.maxTokensPerSession, 500);
  });

  test('FREE_MODELS contém modelos sem custo', () => {
    assert.ok(FREE_MODELS.has('free-ai'));
    assert.ok(FREE_MODELS.has('gemini-flash-latest'));
  });

  test('detectProviders retorna estado por provedor', () => {
    const pm = new ProviderManager();
    const providers = pm.detectProviders();
    assert.ok(typeof providers === 'object');
    for (const p of Object.values(providers)) {
      assert.ok('configured' in p);
      assert.ok('available' in p);
    }
  });
});

describe('Project Memory (Fase 4.6)', () => {
  const uid = () => 'test-mem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);

  test('registra e recupera soluções comprovadas', () => {
    const mem = new ProjectMemory(uid());
    mem.recordSolution('erro X', 'solução Y', true);
    const solutions = mem.getProvenSolutions('erro X');
    assert.ok(solutions.length > 0);
    assert.equal(solutions[0].solution, 'solução Y');
  });

  test('evita repetir correções malsucedidas', () => {
    const mem = new ProjectMemory(uid());
    assert.ok(!mem.hasFailedFix('f.luau', 'ERR1'));
    mem.recordFailedFix('f.luau', 'ERR1', 1);
    assert.ok(mem.hasFailedFix('f.luau', 'ERR1'));
  });

  test('getSummary retorna contadores', () => {
    const mem = new ProjectMemory(uid());
    const s = mem.getSummary();
    assert.ok(typeof s.decisions === 'number');
    assert.ok(typeof s.solutions === 'number');
  });
});

describe('AI Cache (Fase 4.6)', () => {
  const uid = () => 'p' + Date.now() + Math.random().toString(36).slice(2, 6);

  test('armazena e recupera resposta', () => {
    const cache = new AiResponseCache();
    const k = uid();
    cache.set(k, 'sys', 'model', 'FAST', 'resposta1');
    const got = cache.get(k, 'sys', 'model', 'FAST');
    assert.equal(got, 'resposta1');
  });

  test('retorna null para cache miss', () => {
    const cache = new AiResponseCache();
    const got = cache.get(uid() + 'x', 'sys', 'model', 'FAST');
    assert.equal(got, null);
  });

  test('invalidate limpa tudo', () => {
    const cache = new AiResponseCache();
    const k = uid();
    cache.set(k, 's', 'm', 'FAST', 'v');
    cache.invalidate();
    assert.equal(cache.get(k, 's', 'm', 'FAST'), null);
  });

  test('chave é determinística e sensível a contexto', () => {
    const cache = new AiResponseCache();
    const k = uid();
    cache.set(k, 's', 'm', 'FAST', 'v1');
    cache.set(k, 's', 'm', 'PRO', 'v2'); // mode diferente
    assert.equal(cache.get(k, 's', 'm', 'FAST'), 'v1');
    assert.equal(cache.get(k, 's', 'm', 'PRO'), 'v2');
  });
});