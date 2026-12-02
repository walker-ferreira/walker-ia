/**
 * TESTE DEFINITIVO DE AUTONOMIA — FASE 5.0 (IA REAL)
 *
 * Executa o próprio Walker IA em um workspace isolado com um comando real
 * de desenvolvimento. Usa provedores REAIS (sem mocks). O Kilo Code apenas
 * inicia, observa e valida — NÃO implementa a aplicação no lugar do Walker.
 *
 * Uso: node tests/manual/autonomy_real.mjs
 * (fora da suíte determinística `node --test tests/` por usar IA real/lenta)
 */
import '../../core/config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MasterAgent } from '../../agents/master_agent.js';
import { ContextBus } from '../../core/context_bus.js';
import { aiConnector } from '../../connectors/ai_connector.js';

const COMMAND = process.argv[2] ||
  'Crie um módulo Luau para Roblox: um InventoryService com funções addItem e removeItem, usando tabela simples e validação de quantidade.';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-autonomy-real-'));
console.log('=== TESTE DE AUTONOMIA REAL (Fase 5.0) ===');
console.log('Workspace isolado:', tmpRoot);
console.log('Comando:', COMMAND);
console.log('Provedores configurados:',
  Object.entries(aiConnector.getProviderStatus()).filter(([, v]) => v.configured).map(([k]) => k).join(', '));
console.log('Cache de IA:', aiConnector.cacheEnabled ? 'ON' : 'OFF');

const t0 = Date.now();
const master = new MasterAgent();
const ctx = new ContextBus();

let report;
try {
  report = await master.executeCommand(COMMAND, ctx, {
    workspaceRoot: tmpRoot,
    skipGithubFetch: true,
    enableAiAnalysis: true,
    enableCodeGeneration: true,
    intent: {
      intent: 'create_code',
      mode: 'SMART',
      requiresPipeline: true,
      requiresCodeChanges: true,
      confidence: 1,
      rationale: 'teste de autonomia real'
    },
    timeoutMs: 300000
  });
} catch (err) {
  console.log('FALHA NO PIPELINE:', err.message);
  report = null;
}

const durationMs = Date.now() - t0;

console.log('\n=== RESULTADO ===');
if (report) {
  console.log('Status final:', report.finalStatus);
  console.log('Duração total:', durationMs, 'ms');
  console.log('Etapas executadas:', report.steps?.length || 0);
  for (const s of report.steps || []) {
    console.log(`  - [${s.agent}] ${s.name} (${s.durationMs}ms)`);
  }
  console.log('Agentes selecionados:', (report.agentSelection?.agents || []).join(', '));
  console.log('Modelo escolhido:', report.modelSelection?.provider + '/' + report.modelSelection?.model);
  console.log('Testes:', JSON.stringify(report.testSummary || {}));
  if (report.selfHealing) {
    console.log('Autocorreção:', JSON.stringify(report.selfHealing));
  }
  console.log('Tokens da sessão:', aiConnector.usage.totalTokens);
} else {
  console.log('Nenhum relatório produzido.');
}

console.log('\n=== ARQUIVOS GERADOS NO WORKSPACE ===');
function walk(dir, prefix = '') {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(p, prefix + e.name + '/'));
    else out.push(prefix + e.name + ' (' + fs.statSync(p).size + ' bytes)');
  }
  return out;
}
const files = walk(tmpRoot);
console.log(files.length ? files.join('\n') : '(nenhum arquivo gerado)');

console.log('\n=== EVIDÊNCIA (primeiros arquivos de código) ===');
for (const f of files) {
  const rel = f.split(' (')[0];
  const full = path.join(tmpRoot, rel);
  const ext = path.extname(full).toLowerCase();
  if (['.luau', '.lua', '.js', '.ts', '.json'].includes(ext)) {
    const content = fs.readFileSync(full, 'utf-8');
    console.log(`\n--- ${rel} ---`);
    console.log(content.slice(0, 600));
  }
}

console.log('\nWorkspace preservado em:', tmpRoot);
console.log('=== FIM ===');