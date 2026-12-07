import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const VALID_STATUSES = ['funcional', 'degradado', 'indisponível', 'não configurado', 'falha', 'não testado'];

function classify(name, status, detail, evidence = null) {
  if (!VALID_STATUSES.includes(status)) status = 'falha';
  return { name, status, detail, evidence };
}

async function fetchJson(baseUrl, pathname, token = '', timeoutMs = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = token ? { 'X-Walker-Token': token } : {};
    const res = await fetch(`${baseUrl}${pathname}`, { headers, signal: ctrl.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { ok: res.ok, status: res.status, json, text };
  } catch (err) {
    return { ok: false, status: 0, error: err?.message || String(err) };
  } finally {
    clearTimeout(timer);
  }
}

function cmdExists(cmd, args = ['--version']) {
  try {
    const out = execFileSync(cmd, args, { stdio: 'pipe', timeout: 3000 }).toString('utf-8').trim();
    return { exists: true, output: out.split('\n')[0] };
  } catch {
    return { exists: false, output: null };
  }
}

export async function runSystemDiagnostics({
  rootDir = process.cwd(),
  baseUrl = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750',
  token = process.env.WALKER_TOKEN || process.env.WALKER_AUTH_TOKEN || ''
} = {}) {
  const results = [];
  const startedAt = new Date().toISOString();

  // 1. Backend
  const statusRes = await fetchJson(baseUrl, '/api/status', token);
  const backendOnline = statusRes.ok && statusRes.json !== null;
  if (backendOnline) {
    results.push(classify('Backend', 'funcional', `Respondendo em ${baseUrl}`, { version: statusRes.json?.version || 'N/D' }));
  } else {
    const serverFile = path.join(rootDir, 'control_center', 'server.js');
    results.push(classify(
      'Backend',
      statusRes.status === 0 ? 'indisponível' : 'falha',
      statusRes.error ? `Servidor offline em ${baseUrl} (${statusRes.error})` : `HTTP ${statusRes.status}`,
      { serverFileExists: fs.existsSync(serverFile) }
    ));
  }

  // 2. Frontend & 21. Assets compilados
  const fePkg = path.join(rootDir, 'frontend', 'package.json');
  const feDist = path.join(rootDir, 'frontend', 'dist', 'index.html');
  const feNodeModules = path.join(rootDir, 'frontend', 'node_modules');
  results.push(classify(
    'Frontend',
    fs.existsSync(fePkg) ? (fs.existsSync(feNodeModules) ? 'não testado' : 'degradado') : 'falha',
    fs.existsSync(feNodeModules) ? 'Código-fonte e node_modules presentes' : 'Código-fonte presente; frontend/node_modules ausente (requer npm ci)',
    { packageJson: fs.existsSync(fePkg), nodeModules: fs.existsSync(feNodeModules) }
  ));
  results.push(classify(
    'Assets compilados',
    fs.existsSync(feDist) ? 'não testado' : 'não configurado',
    fs.existsSync(feDist) ? 'frontend/dist/index.html encontrado' : 'frontend/dist não compilado (execute npm run build em frontend/)',
    { distIndexExists: fs.existsSync(feDist) }
  ));

  // 3-7. Core modules (Model Router, MASTER_AGENT, AgentPool, TaskQueue, Tool Calling)
  const coreChecks = [
    ['Model Router', ['core/model-router.js', 'core/model_router.js', 'core/router.js']],
    ['MASTER_AGENT', ['core/master-agent.js', 'agents/master-agent.js', 'agents/master_agent.js']],
    ['AgentPool', ['core/agent-pool.js', 'core/agent_pool.js']],
    ['TaskQueue', ['core/task-queue.js', 'core/task_queue.js']],
    ['Tool Calling', ['tools/', 'core/tool-executor.js', 'core/tool_executor.js', 'core/tool_registry.js']],
  ];
  for (const [label, candidates] of coreChecks) {
    const found = candidates.find(c => fs.existsSync(path.join(rootDir, c)));
    if (backendOnline) {
      results.push(classify(label, found ? 'não testado' : 'degradado', found ? `Módulo ${found} presente; execução ainda não verificada` : 'Módulo não localizado pelo nome padrão'));
    } else {
      results.push(classify(label, found ? 'não testado' : 'indisponível', found ? `Arquivo ${found} existe; runtime não testado (backend offline)` : 'Arquivo não localizado'));
    }
  }

  // 8. Memória
  if (backendOnline) {
    const memRes = await fetchJson(baseUrl, '/api/shared-memory', token);
    results.push(classify('Memória', memRes.ok ? 'funcional' : 'falha', memRes.ok ? 'Endpoint /api/shared-memory operacional' : `HTTP ${memRes.status}`));
  } else {
    results.push(classify('Memória', 'não testado', 'Requer backend ativo para testar /api/shared-memory'));
  }

  // 9. Permissões
  if (backendOnline) {
    const permRes = await fetchJson(baseUrl, '/api/authorization?project=default', token);
    results.push(classify('Permissões', permRes.ok ? 'funcional' : 'falha', permRes.ok ? 'Sistema de autorização respondendo' : `HTTP ${permRes.status}`));
  } else {
    results.push(classify('Permissões', 'não testado', 'Requer backend ativo'));
  }

  // 10. GitHub
  const gitCheck = cmdExists('git', ['--version']);
  results.push(classify('GitHub', gitCheck.exists ? 'não testado' : 'indisponível', gitCheck.exists ? `Git disponível (${gitCheck.output}); conexão GitHub não testada` : 'Git não encontrado no PATH'));

  // 11. Terminal, 12. WebSocket, 13. SSE
  if (backendOnline) {
    const evtRes = await fetchJson(baseUrl, '/api/events', token);
    results.push(classify('Terminal', 'não testado', 'Backend online; sessão de terminal não executada'));
    results.push(classify('WebSocket', fs.existsSync(path.join(rootDir, 'node_modules', 'ws')) ? 'não testado' : 'degradado', 'Dependência ws verificada'));
    results.push(classify('SSE', evtRes.ok ? 'não testado' : 'degradado', evtRes.ok ? 'Endpoint de eventos responde; streaming SSE não testado' : `HTTP ${evtRes.status}`));
  } else {
    results.push(classify('Terminal', 'não testado', 'Requer backend ativo'));
    results.push(classify('WebSocket', 'não testado', 'Requer backend ativo'));
    results.push(classify('SSE', 'não testado', 'Requer backend ativo'));
  }

  // 14. Creative Studio & 15. Game Studio
  if (backendOnline) {
    const [cr, gm] = await Promise.all([
      fetchJson(baseUrl, '/api/creative/tools', token),
      fetchJson(baseUrl, '/api/game/engines', token)
    ]);
    results.push(classify('Creative Studio', cr.ok ? 'não testado' : 'falha', cr.ok ? 'API /api/creative/tools respondendo' : `HTTP ${cr.status}`));
    results.push(classify('Game Studio', gm.ok ? 'não testado' : 'falha', gm.ok ? 'API /api/game/engines respondendo' : `HTTP ${gm.status}`));
  } else {
    results.push(classify('Creative Studio', 'não testado', 'Requer backend ativo'));
    results.push(classify('Game Studio', 'não testado', 'Requer backend ativo'));
  }

  // 16. Rojo & 17. Luau
  const rojo = cmdExists('rojo', ['--version']);
  const luau = cmdExists('luau-analyze', ['--version']);
  results.push(classify('Rojo', rojo.exists ? 'funcional' : 'não configurado', rojo.exists ? rojo.output : 'Binário rojo não encontrado no PATH'));
  results.push(classify('Luau', luau.exists ? 'funcional' : 'não configurado', luau.exists ? luau.output : 'Binário luau-analyze não encontrado no PATH'));

  // 18. APIs
  if (backendOnline) {
    const prov = await fetchJson(baseUrl, '/api/providers/optimized', token);
    const providers = Object.values(prov.json?.providers || {});
    const freeAvail = providers.filter(p => p?.free === true && p?.available === true).length;
    results.push(classify('APIs', freeAvail > 0 ? 'não testado' : 'degradado', `${freeAvail} provedor(es) gratuito(s) listado(s); chamadas reais não testadas`));
  } else {
    results.push(classify('APIs', 'não testado', 'Requer backend ativo'));
  }

  // 19. Hardware
  const totalRamGB = +(os.totalmem() / 1024 ** 3).toFixed(2);
  const cpus = os.cpus();
  results.push(classify('Hardware', 'funcional', `${cpus[0]?.model || 'CPU'} · ${cpus.length} threads · ${totalRamGB} GB RAM`, { totalRamGB, threads: cpus.length }));

  // 20. Dependências
  const rootNm = fs.existsSync(path.join(rootDir, 'node_modules'));
  results.push(classify('Dependências', rootNm ? 'funcional' : 'degradado', rootNm ? 'node_modules raiz instalado' : 'node_modules raiz ausente (execute npm install)'));

  const counts = {};
  for (const s of VALID_STATUSES) counts[s] = results.filter(r => r.status === s).length;

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    backendOnline,
    counts,
    subsystems: results
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('engine.mjs')) {
  const report = await runSystemDiagnostics({ rootDir: process.argv[2] || process.cwd() });
  console.log(JSON.stringify(report, null, 2));
}
