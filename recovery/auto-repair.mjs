import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';

function isPortOpen(port, host = '127.0.0.1') {
  return new Promise(resolve => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => { socket.destroy(); resolve(false); });
    socket.connect(port, host);
  });
}

export async function inspectOperationalIssues({ rootDir = process.cwd() } = {}) {
  const issues = [];

  // 1. Dependências ausentes
  if (!fs.existsSync(path.join(rootDir, 'node_modules'))) {
    issues.push({
      id: 'missing-root-deps',
      severity: 'high',
      reversible: true,
      requiresAuthorization: false,
      description: 'node_modules raiz ausente.',
      suggestedCommand: 'npm install'
    });
  }
  if (!fs.existsSync(path.join(rootDir, 'frontend', 'node_modules'))) {
    issues.push({
      id: 'missing-frontend-deps',
      severity: 'high',
      reversible: true,
      requiresAuthorization: false,
      description: 'frontend/node_modules ausente.',
      suggestedCommand: 'cd frontend && npm ci'
    });
  }

  // 2. Assets desatualizados / não compilados
  if (!fs.existsSync(path.join(rootDir, 'frontend', 'dist', 'index.html'))) {
    issues.push({
      id: 'missing-frontend-build',
      severity: 'medium',
      reversible: true,
      requiresAuthorization: false,
      description: 'Build de produção do frontend (frontend/dist) não encontrado.',
      suggestedCommand: 'cd frontend && npm run build'
    });
  }

  // 3. Configurações JSON inválidas
  for (const cfg of ['package.json', 'frontend/package.json', 'frontend/tsconfig.json']) {
    const full = path.join(rootDir, cfg);
    if (fs.existsSync(full)) {
      try { JSON.parse(fs.readFileSync(full, 'utf-8')); }
      catch (err) {
        issues.push({
          id: `invalid-json-${cfg}`,
          severity: 'critical',
          reversible: false,
          requiresAuthorization: true,
          description: `JSON inválido em ${cfg}: ${err.message}`,
          suggestedCommand: `Validar sintaxe de ${cfg}`
        });
      }
    }
  }

  // 4. Portas ocupadas
  const [p3000, p5173] = await Promise.all([isPortOpen(3000), isPortOpen(5173)]);
  if (p3000) {
    issues.push({
      id: 'port-3000-active',
      severity: 'info',
      reversible: true,
      requiresAuthorization: true,
      description: 'Porta 3000 em uso (backend ativo ou instância duplicada).',
      suggestedCommand: 'Verificar se já há instância rodando antes de iniciar outra.'
    });
  }
  if (p5173) {
    issues.push({
      id: 'port-5173-active',
      severity: 'info',
      reversible: true,
      requiresAuthorization: true,
      description: 'Porta 5173 em uso (Vite dev server ativo).',
      suggestedCommand: 'Reutilizar instância existente ou encerrar processo duplicado.'
    });
  }

  // 5. Arquivos temporários de benchmark/teste órfãos
  const tmpBench = path.join(rootDir, '.walker_bench_tmp');
  if (fs.existsSync(tmpBench)) {
    issues.push({
      id: 'orphan-bench-tmp',
      severity: 'low',
      reversible: true,
      requiresAuthorization: false,
      description: 'Diretório temporário .walker_bench_tmp remanescente.',
      suggestedCommand: 'Limpeza automática segura'
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    issueCount: issues.length,
    issues
  };
}

export async function runAutoRepair({ rootDir = process.cwd(), applySafe = false, authorizeSensitive = false } = {}) {
  const inspection = await inspectOperationalIssues({ rootDir });
  const actions = [];

  for (const issue of inspection.issues) {
    if (issue.id === 'orphan-bench-tmp' && applySafe) {
      fs.rmSync(path.join(rootDir, '.walker_bench_tmp'), { recursive: true, force: true });
      actions.push({ id: issue.id, status: 'repaired', detail: 'Diretório temporário .walker_bench_tmp removido.' });
    } else if (issue.requiresAuthorization && !authorizeSensitive) {
      actions.push({ id: issue.id, status: 'awaiting-authorization', detail: issue.suggestedCommand });
    } else {
      actions.push({ id: issue.id, status: 'proposed', detail: issue.suggestedCommand });
    }
  }

  return {
    executedAt: new Date().toISOString(),
    applySafe,
    authorizeSensitive,
    productionCodeModified: false,
    issuesFound: inspection.issueCount,
    actions
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('auto-repair.mjs')) {
  const applySafe = process.argv.includes('--apply-safe');
  const authorizeSensitive = process.argv.includes('--authorize');
  const res = await runAutoRepair({ rootDir: process.cwd(), applySafe, authorizeSensitive });
  console.log(JSON.stringify(res, null, 2));
}
