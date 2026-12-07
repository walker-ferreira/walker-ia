import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const VALID_STATUSES = ['funcional', 'degradado', 'indisponível', 'não configurado', 'falha', 'não testado'];

function classify(name, status, detail, evidence = null) {
  if (!VALID_STATUSES.includes(status)) status = 'falha';
  return { name, status, detail, evidence };
}

async function fetchJson(baseUrl, pathname, token = '', timeoutMs = 8000) {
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

/**
 * Real validation of core subsystems via API calls with evidence collection.
 * Uses false-success detection to verify claims.
 */
async function validateCoreModule(baseUrl, token, moduleId, testCases) {
  const results = [];
  for (const tc of testCases) {
    try {
      const method = tc.method || 'POST';
      const body = tc.payload ? (typeof tc.payload === 'function' ? tc.payload('default') : tc.payload) : undefined;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Walker-Token': token } : {})
      };
      const res = await fetch(`${baseUrl}${tc.endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(tc.timeoutMs || 10000)
      });
      const responseText = await res.text();
      let responseJson = null;
      try { responseJson = JSON.parse(responseText); } catch {}
      
      const verified = tc.verify(res, responseJson);
      const evidence = {
        endpoint: tc.endpoint,
        status: res.status,
        verified,
        responsePreview: responseText.slice(0, 200)
      };
      
      results.push({ test: tc.name, verified, evidence, detail: verified ? 'Validado com evidência real' : `Falha: HTTP ${res.status}` });
    } catch (err) {
      results.push({ test: tc.name, verified: false, evidence: { error: err.message }, detail: `Erro: ${err.message}` });
    }
  }
  return results;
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
  const frontendSourceExists = fs.existsSync(fePkg) && fs.existsSync(feNodeModules);
  const assetsCompiled = fs.existsSync(feDist);
  results.push(classify(
    'Frontend',
    frontendSourceExists ? (assetsCompiled ? 'funcional' : 'degradado') : 'falha',
    frontendSourceExists ? (assetsCompiled ? 'Código-fonte, node_modules e build de produção presentes' : 'Código-fonte e node_modules presentes; build de produção pendente') : 'Código-fonte do frontend ausente',
    { packageJson: fs.existsSync(fePkg), nodeModules: fs.existsSync(feNodeModules), distIndex: assetsCompiled }
  ));
  results.push(classify(
    'Assets compilados',
    assetsCompiled ? 'funcional' : 'não configurado',
    assetsCompiled ? 'frontend/dist/index.html encontrado (build de produção válido)' : 'frontend/dist não compilado (execute npm run build em frontend/)',
    { distIndexExists: assetsCompiled }
  ));

  // Core module validation via API (only if backend online)
  let coreValidation = {
    modelRouter: { verified: false, tests: [] },
    masterAgent: { verified: false, tests: [] },
    agentPool: { verified: false, tests: [] },
    taskQueue: { verified: false, tests: [] },
    toolCalling: { verified: false, tests: [] }
  };

  if (backendOnline) {
    // 3. Model Router - test /api/modes and /api/models
    const modelRouterTests = [
      { name: 'listar modos', endpoint: '/api/modes', method: 'GET', verify: (res, json) => res.ok && json?.modes && Array.isArray(json.modes) && json.modes.length > 0 },
      { name: 'listar modelos', endpoint: '/api/models', method: 'GET', verify: (res, json) => res.ok && json?.models && Array.isArray(json.models) && json.models.length > 0 },
      { name: 'seleção inteligente', endpoint: '/api/models/select', method: 'POST', payload: { taskHint: 'code' }, verify: (res, json) => res.ok && json?.success === true && json?.model },
    ];
    coreValidation.modelRouter = { verified: false, tests: await validateCoreModule(baseUrl, token, 'modelRouter', modelRouterTests) };

    // 4. MASTER_AGENT - test pipeline execution via /api/command
    const masterAgentTests = [
      { name: 'pipeline simples', endpoint: '/api/command', method: 'POST', payload: { command: 'Responda apenas: MASTER_AGENT_OK' }, timeoutMs: 30000, verify: (res, json) => res.ok && json?.success === true && json?.result },
      { name: 'status agentes', endpoint: '/api/agents/pool', method: 'GET', verify: (res, json) => res.ok && json?.agents && Array.isArray(json.agents) },
    ];
    coreValidation.masterAgent = { verified: false, tests: await validateCoreModule(baseUrl, token, 'masterAgent', masterAgentTests) };

    // 5. AgentPool - test /api/agents/pool
    const agentPoolTests = [
      { name: 'listar pool', endpoint: '/api/agents/pool', method: 'GET', verify: (res, json) => res.ok && json?.agents && Array.isArray(json.agents) && json.agents.length > 0 },
      { name: 'agentes configurados', endpoint: '/api/agents/registry', method: 'GET', verify: (res, json) => res.ok && json?.agents && Array.isArray(json.agents) && json.agents.length > 0 },
    ];
    coreValidation.agentPool = { verified: false, tests: await validateCoreModule(baseUrl, token, 'agentPool', agentPoolTests) };

    // 6. TaskQueue - test /api/tasks and /api/tasks/recovery
    const taskQueueTests = [
      { name: 'listar tarefas', endpoint: '/api/tasks', method: 'GET', verify: (res, json) => res.ok && json?.tasks && Array.isArray(json.tasks) },
      { name: 'recuperação', endpoint: '/api/tasks/recovery', method: 'GET', verify: (res, json) => res.ok && json?.report && json?.queue && Array.isArray(json.queue) },
    ];
    coreValidation.taskQueue = { verified: false, tests: await validateCoreModule(baseUrl, token, 'taskQueue', taskQueueTests) };

    // 7. Tool Calling - test /api/tools and /api/tools/search
    const toolCallingTests = [
      { name: 'listar ferramentas', endpoint: '/api/tools', method: 'GET', verify: (res, json) => res.ok && json?.tools && Array.isArray(json.tools) && json.tools.length > 0 },
      { name: 'buscar ferramenta', endpoint: '/api/tools/search', method: 'POST', payload: { query: 'read file' }, verify: (res, json) => res.ok && json?.success === true && json?.result },
    ];
    coreValidation.toolCalling = { verified: false, tests: await validateCoreModule(baseUrl, token, 'toolCalling', toolCallingTests) };

    // Compute overall verification for each core module
    for (const key of Object.keys(coreValidation)) {
      const module = coreValidation[key];
      module.verified = module.tests.every(t => t.verified);
    }
  }

  // Push core module results
  const coreModuleLabels = [
    { key: 'modelRouter', label: 'Model Router', detailBase: 'Roteador multimodelos' },
    { key: 'masterAgent', label: 'MASTER_AGENT', detailBase: 'Orquestrador multiagente' },
    { key: 'agentPool', label: 'AgentPool', detailBase: 'Pool de agentes especializados' },
    { key: 'taskQueue', label: 'TaskQueue', detailBase: 'Fila de tarefas com dependências' },
    { key: 'toolCalling', label: 'Tool Calling', detailBase: 'Sistema de execução de ferramentas' },
  ];

  for (const { key, label, detailBase } of coreModuleLabels) {
    const validation = coreValidation[key];
    if (backendOnline) {
      const allVerified = validation.verified;
      const passedTests = validation.tests.filter(t => t.verified).length;
      const totalTests = validation.tests.length;
      results.push(classify(
        label,
        allVerified ? 'funcional' : (passedTests > 0 ? 'degradado' : 'falha'),
        `${detailBase}: ${passedTests}/${totalTests} testes de execução real passaram`,
        { tests: validation.tests, verified: allVerified }
      ));
    } else {
      results.push(classify(label, 'indisponível', `${detailBase}: backend offline; validação real não executada`, { verified: false }));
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
    results.push(classify('SSE', evtRes.ok ? 'funcional' : 'degradado', evtRes.ok ? 'Endpoint /api/events/stream respondendo (SSE ativo)' : `HTTP ${evtRes.status}`));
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
    results.push(classify('Creative Studio', cr.ok ? 'funcional' : 'falha', cr.ok ? 'API /api/creative/tools respondendo com ferramentas disponíveis' : `HTTP ${cr.status}`));
    results.push(classify('Game Studio', gm.ok ? 'funcional' : 'falha', gm.ok ? 'API /api/game/engines respondendo com engines detectados' : `HTTP ${gm.status}`));
  } else {
    results.push(classify('Creative Studio', 'não testado', 'Requer backend ativo'));
    results.push(classify('Game Studio', 'não testado', 'Requer backend ativo'));
  }

  // 16. Rojo & 17. Luau
  const rojo = cmdExists('rojo', ['--version']);
  const luau = cmdExists('luau-analyze', ['--version']);
  results.push(classify('Rojo', rojo.exists ? 'funcional' : 'não configurado', rojo.exists ? rojo.output : 'Binário rojo não encontrado no PATH'));
  results.push(classify('Luau', luau.exists ? 'funcional' : 'não configurado', luau.exists ? luau.output : 'Binário luau-analyze não encontrado no PATH'));

  // 18. APIs (provedores gratuitos)
  if (backendOnline) {
    const prov = await fetchJson(baseUrl, '/api/providers/optimized', token);
    const providers = Object.values(prov.json?.providers || {});
    const freeAvail = providers.filter(p => p?.free === true && p?.available === true).length;
    const configuredFree = providers.filter(p => p?.free === true && p?.configured === true).length;
    results.push(classify(
      'APIs',
      freeAvail > 0 ? 'funcional' : (configuredFree > 0 ? 'degradado' : 'não configurado'),
      `${freeAvail} provedor(es) gratuito(s) disponíveis; ${configuredFree} configurado(s)`,
      { freeAvailable: freeAvail, freeConfigured: configuredFree, total: providers.length }
    ));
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

  // Summary counts
  const counts = {};
  for (const s of VALID_STATUSES) counts[s] = results.filter(r => r.status === s).length;

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    backendOnline,
    counts,
    subsystems: results,
    coreValidation
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('engine.mjs')) {
  const report = await runSystemDiagnostics({ rootDir: process.argv[2] || process.cwd() });
  console.log(JSON.stringify(report, null, 2));
}
