import '../core/config.js';
import { orchestrator } from '../core/orchestrator.js';

console.log('=== WALKER IA 2.1 — Teste real de provedores ===');
const providers = await orchestrator.testProviders();
for (const [id, r] of Object.entries(providers)) {
  console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${id}: ${r.ok ? r.model + ' (' + r.latencyMs + 'ms)' : r.error}`);
}

console.log('\n=== Interpretação de comando ===');
const intent = await orchestrator.interpretCommandAsync('Crie um sistema de combate em Luau para Roblox');
console.log(JSON.stringify(intent, null, 2));

console.log('\n=== Geração de plano (Gemini) ===');
const start = Date.now();
try {
  const planRes = await orchestrator.buildPlan({ command: 'Crie um sistema de combate em Luau para Roblox' });
  console.log('duração ms:', Date.now() - start);
  console.log('provedor:', planRes.provider, '| modelo:', planRes.model, '| tentativas:', planRes.attempts);
  console.log('objetivo:', planRes.plan.objective);
  console.log('tarefas:', planRes.plan.tasks.length);
  console.log(JSON.stringify(planRes.plan, null, 2).slice(0, 1500));
} catch (err) {
  console.log('ERRO:', err.message);
}

console.log('\n=== Status final de uso ===');
console.log(JSON.stringify(orchestrator.getSystemStatus().aiUsage, null, 2));
console.log('última chamada:', JSON.stringify(orchestrator.ai.lastCall));
