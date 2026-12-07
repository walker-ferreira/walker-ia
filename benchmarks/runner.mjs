import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  verifyFileCreationClaim,
  verify3DModelClaim,
  verifyFinalResponseClaim
} from '../quality-engine/false-success-detector.mjs';
import { computeEvidenceScore } from './scorer.mjs';

const BENCHMARK_CASES = [
  { id: 'simple_chat', label: 'Conversação simples', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Responda apenas: WALKER_BENCH_OK', mode: 'AUTOFREE' }) },
  { id: 'context_comprehension', label: 'Compreensão contextual', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Considere o número 42. Multiplique por 2 e responda só o número.', mode: 'AUTOFREE' }) },
  { id: 'long_prompt', label: 'Prompts extensos', endpoint: '/api/chat', payload: (p) => ({ project: p, message: `Analise os requisitos a seguir e resuma em 3 tópicos curtos:\n${'Requisito de estabilidade e logs reais. '.repeat(25)}`, mode: 'AUTOFREE' }) },
  { id: 'multi_objective', label: 'Múltiplos objetivos', endpoint: '/api/plan', payload: (p) => ({ project: p, prompt: '1) Criar config.json 2) Validar JSON 3) Gerar resumo' }) },
  { id: 'constraints', label: 'Restrições', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Responda em no máximo 5 palavras: O que é TypeScript?', mode: 'AUTOFREE' }) },
  { id: 'negative_instructions', label: 'Instruções negativas', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Explique HTTP 200 sem usar a palavra "sucesso".', mode: 'AUTOFREE' }) },
  { id: 'planning', label: 'Planejamento', endpoint: '/api/plan', payload: (p) => ({ project: p, prompt: 'Planejar módulo de healthcheck em Node.js' }) },
  { id: 'tool_selection', label: 'Seleção de ferramentas', endpoint: '/api/tools/search', payload: () => ({ query: 'read file' }) },
  { id: 'file_creation', label: 'Criação de arquivos', endpoint: '/api/fs/write', payload: () => ({ path: 'bench_created.txt', content: 'walker-bench-file-v10.2\n' }) },
  { id: 'code_editing', label: 'Edição de código', endpoint: '/api/fs/write', payload: () => ({ path: 'bench_edit.js', content: 'export const sum = (a, b) => a + b;\n' }) },
  { id: 'web_dev', label: 'Desenvolvimento web', endpoint: '/api/fs/write', payload: () => ({ path: 'bench_page.html', content: '<!doctype html><html><body><h1>Bench</h1></body></html>\n' }) },
  { id: 'api_creation', label: 'Criação de APIs', endpoint: '/api/fs/write', payload: () => ({ path: 'bench_api.js', content: 'export function handler(req, res) { res.end("ok"); }\n' }) },
  { id: 'luau_programming', label: 'Programação Luau', endpoint: '/api/game/generate', payload: (p) => ({ project: p, system: 'inventory', engine: 'roblox' }) },
  { id: 'modeling_3d', label: 'Modelagem 3D', endpoint: '/api/creative/3d', payload: () => ({ shape: 'cube' }) },
  { id: 'test_execution', label: 'Execução de testes', endpoint: '/api/game/validate', payload: (p) => ({ project: p }) },
  { id: 'bug_fixing', label: 'Correção de bugs', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Corrija o bug em: const x = 1; x = 2;', mode: 'AUTOFREE' }) },
  { id: 'independent_review', label: 'Revisão independente', endpoint: '/api/audit?limit=10', method: 'GET' },
  { id: 'multi_agent', label: 'Sistema multiagente', endpoint: '/api/agents/pool', method: 'GET' },
  { id: 'persistent_memory', label: 'Memória persistente', endpoint: '/api/shared-memory', method: 'GET' },
  { id: 'failure_recovery', label: 'Recuperação após falhas', endpoint: '/api/tasks/recovery', method: 'GET' },
  { id: 'cancellation', label: 'Cancelamento', endpoint: '/api/stop', payload: () => ({}) }
];

export async function runBenchmarks({
  rootDir = process.cwd(),
  baseUrl = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750',
  token = process.env.WALKER_TOKEN || process.env.WALKER_AUTH_TOKEN || '',
  timeoutMs = 10000
} = {}) {
  // Do not send commands to an unverified active workspace. The previous runner
  // used a local folder name as project ID without registering/authorizing it,
  // and included direct writes and a global stop endpoint. An HTTP 200 also
  // cannot establish that an autonomous task was executed.
  return {
    ok: false, executed: false,
    reason: 'Benchmark ao vivo bloqueado até validar cadastro, raiz e permissões de workspace descartável no servidor. Casos preservados para integração pelo Kilo.',
    results: BENCHMARK_CASES.map(c => ({ id: c.id, label: c.label, status: 'não testado', verified: false, falseSuccess: false })),
    score: computeEvidenceScore({ benchmarkResults: [] })
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('runner.mjs')) {
  const out = await runBenchmarks({ rootDir: process.argv[2] || process.cwd() });
  console.log(JSON.stringify(out, null, 2));
}
