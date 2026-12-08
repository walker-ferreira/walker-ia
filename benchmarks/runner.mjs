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
  { id: 'multi_objective', label: 'Múltiplos objetivos', endpoint: '/api/plan', payload: (p) => ({ command: '1) Criar config.json 2) Validar JSON 3) Gerar resumo' }) },
  { id: 'constraints', label: 'Restrições', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Responda em no máximo 5 palavras: O que é TypeScript?', mode: 'AUTOFREE' }) },
  { id: 'negative_instructions', label: 'Instruções negativas', endpoint: '/api/chat', payload: (p) => ({ project: p, message: 'Explique HTTP 200 sem usar a palavra "sucesso".', mode: 'AUTOFREE' }) },
  { id: 'planning', label: 'Planejamento', endpoint: '/api/plan', payload: (p) => ({ command: 'Planejar módulo de healthcheck em Node.js' }) },
  { id: 'tool_selection', label: 'Seleção de ferramentas', endpoint: '/api/tools/search', payload: () => ({ query: 'read file' }) },
  { id: 'file_creation', label: 'Criação de arquivos', endpoint: '/api/fs/write?project=default', payload: () => ({ path: 'bench_created.txt', content: 'walker-bench-file-v10.2\n' }) },
  { id: 'code_editing', label: 'Edição de código', endpoint: '/api/fs/write?project=default', payload: () => ({ path: 'bench_edit.js', content: 'export const sum = (a, b) => a + b;\n' }) },
  { id: 'web_dev', label: 'Desenvolvimento web', endpoint: '/api/fs/write?project=default', payload: () => ({ path: 'bench_page.html', content: '<!doctype html><html><body><h1>Bench</h1></body></html>\n' }) },
  { id: 'api_creation', label: 'Criação de APIs', endpoint: '/api/fs/write?project=default', payload: () => ({ path: 'bench_api.js', content: 'export function handler(req, res) { res.end("ok"); }\n' }) },
  { id: 'luau_programming', label: 'Programação Luau', endpoint: '/api/game/generate', payload: (p) => ({ systemId: 'inventory' }) },
  { id: 'modeling_3d', label: 'Modelagem 3D', endpoint: '/api/creative/3d', payload: () => ({ shape: 'cube' }) },
  { id: 'test_execution', label: 'Execução de testes', endpoint: '/api/game/validate', payload: (p) => ({ code: 'print("hello")\n' }) },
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
  timeoutMs = 15000
} = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'X-Walker-Token': token } : {})
  };

  // Quick health check - if server not reachable, return executed: false
  let serverReachable = false;
  try {
    const healthRes = await fetch(`${baseUrl}/api/health`, { 
      method: 'GET', 
      headers, 
      signal: AbortSignal.timeout(3000) 
    });
    serverReachable = healthRes.ok;
  } catch {
    serverReachable = false;
  }

  if (!serverReachable) {
    return {
      ok: true,
      executed: false,
      reason: 'Servidor Walker não acessível',
      results: BENCHMARK_CASES.map(c => ({ 
        id: c.id, 
        label: c.label, 
        status: 'não testado', 
        verified: false, 
        falseSuccess: false, 
        latencyMs: 0, 
        detail: 'Servidor não acessível' 
      })),
      summary: { total: BENCHMARK_CASES.length, passed: 0, falseSuccessCount: 0 },
      score: 0
    };
  }

  const results = [];
  let passed = 0;
  let falseSuccessCount = 0;

  for (const c of BENCHMARK_CASES) {
    const start = performance.now();
    let status = 'falha';
    let verified = false;
    let falseSuccess = false;
    let detail = '';
    let evidence = null;

    try {
      const method = c.method || 'POST';
      const body = c.payload ? (typeof c.payload === 'function' ? c.payload('default') : c.payload) : undefined;
      
      const res = await fetch(`${baseUrl}${c.endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs)
      });

      const responseText = await res.text();
      let responseJson = null;
      try { responseJson = JSON.parse(responseText); } catch {}

      if (res.ok) {
        // Default project workspace is at data/workspace
        // Normalize rootDir to remove trailing slash/backslash
        const normalizedRootDir = rootDir.replace(/[\\/]+$/, '');
        const workspaceDir = path.join(normalizedRootDir, 'data', 'workspace');
        // Verify claims based on endpoint type
        if (c.id === 'file_creation' || c.id === 'code_editing' || c.id === 'web_dev' || c.id === 'api_creation') {
          const filePath = body?.path;
          const expectedContent = body?.content;
          const check = verifyFileCreationClaim({
            claimedSuccess: true,
            filePath: path.join(workspaceDir, filePath),
            minBytes: 1,
            expectedSubstring: expectedContent
          });
          verified = check.verified;
          falseSuccess = check.falseSuccess;
          detail = check.verified ? 'Arquivo criado e verificado em disco' : check.issues.join('; ');
        } else if (c.id === 'modeling_3d') {
          // For 3D modeling, check if file was created
          const outPath = responseJson?.out;
          if (outPath) {
            const check = verify3DModelClaim({ claimedSuccess: true, modelPath: outPath });
            verified = check.verified;
            falseSuccess = check.falseSuccess;
            detail = check.verified ? 'Modelo 3D gerado e verificado' : check.issues.join('; ');
          } else {
            verified = responseJson?.ok === true;
            falseSuccess = !verified;
            detail = verified ? 'Modelo 3D gerado' : 'Falha na geração';
          }
        } else if (c.id === 'simple_chat' || c.id === 'context_comprehension' || c.id === 'long_prompt' || 
                   c.id === 'constraints' || c.id === 'negative_instructions' || c.id === 'bug_fixing') {
          // API returns { success: true, reply: "..." } (ok field may be missing for long prompts)
          verified = responseJson?.success === true && (typeof responseJson?.reply === 'string' && responseJson.reply.length > 0);
          falseSuccess = !verified;
          detail = verified ? 'Resposta válida recebida' : 'Resposta inválida ou vazia';
        } else if (c.id === 'multi_objective' || c.id === 'planning') {
          // API returns { success: true, plan: { tasks: [...], ... } }
          verified = responseJson?.success === true && responseJson?.plan?.tasks && Array.isArray(responseJson.plan.tasks) && responseJson.plan.tasks.length > 0;
          falseSuccess = !verified;
          detail = verified ? 'Plano gerado com tarefas' : 'Plano inválido ou sem tarefas';
        } else if (c.id === 'tool_selection') {
          verified = responseJson?.success === true && responseJson?.result !== undefined;
          falseSuccess = !verified;
          detail = verified ? 'Ferramentas encontradas' : 'Nenhuma ferramenta';
        } else if (c.id === 'luau_programming') {
          // API returns { id, path, code }
          verified = responseJson?.id && typeof responseJson?.code === 'string' && responseJson.code.length > 0;
          falseSuccess = !verified;
          detail = verified ? 'Código Luau gerado' : 'Falha na geração';
        } else if (c.id === 'test_execution') {
          verified = responseJson?.ok === true;
          falseSuccess = !verified;
          detail = verified ? 'Validação executada' : 'Falha na validação';
        } else if (c.id === 'independent_review' || c.id === 'multi_agent' || c.id === 'persistent_memory' || c.id === 'failure_recovery') {
          verified = res.ok && responseJson !== null;
          falseSuccess = !verified;
          detail = verified ? 'Endpoint respondendo' : 'Falha no endpoint';
        } else if (c.id === 'cancellation') {
          verified = res.ok;
          falseSuccess = !verified;
          detail = verified ? 'Cancelamento processado' : 'Falha no cancelamento';
        } else {
          verified = res.ok;
          falseSuccess = !verified;
          detail = verified ? 'OK' : `HTTP ${res.status}`;
        }
      } else {
        detail = `HTTP ${res.status}: ${responseText.slice(0, 200)}`;
      }
    } catch (err) {
      detail = `Erro: ${err.message}`;
    }

    const latency = Math.round(performance.now() - start);
    status = verified ? 'sucesso' : 'falha';
    if (verified) passed++;
    if (falseSuccess) falseSuccessCount++;

    results.push({ id: c.id, label: c.label, status, verified, falseSuccess, latencyMs: latency, detail });
  }

  return {
    ok: true,
    executed: true,
    reason: 'Benchmarks executados com validação de evidências',
    results,
    summary: { total: BENCHMARK_CASES.length, passed, falseSuccessCount },
    score: computeEvidenceScore({
      benchmarkResults: results,
      falseSuccessSummary: { falseSuccessCount }
    })
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('runner.mjs')) {
  const out = await runBenchmarks({ rootDir: process.argv[2] || process.cwd() });
  console.log(JSON.stringify(out, null, 2));
}