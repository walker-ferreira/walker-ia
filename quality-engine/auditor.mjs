import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.vite', 'backups', 'validation_screenshots', 'tmp_pr8_live', 'tmp_pr8_branch', 'assets', 'workspace']);
const SKIP_FILES = new Set(['test-chat-attachment.js', 'test-chat-attachment2.js', 'test-command.js', 'test-upload.js', 'test_endpoint.mjs', 'test_endpoints.mjs']);
const CODE_EXTS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx']);

function walkFiles(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    if (SKIP_FILES.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walkFiles(full, out);
    } else if (CODE_EXTS.has(path.extname(e.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

function addFinding(findings, { severity, category, file, line = 1, cause, suggestion }) {
  findings.push({ severity, category, file, line, cause, suggestion });
}

function checkSyntax(rootDir, files, findings) {
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (ext !== '.js' && ext !== '.mjs' && ext !== '.cjs') continue;
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe', timeout: 5000 });
    } catch (err) {
      const stderr = String(err?.stderr || err?.message || '');
      const m = stderr.match(/:(\d+)/);
      addFinding(findings, {
        severity: 'critical',
        category: 'syntax-error',
        file: path.relative(rootDir, f).replace(/\\/g, '/'),
        line: m ? Number(m[1]) : 1,
        cause: `Erro de sintaxe JavaScript: ${stderr.split('\n')[0]}`,
        suggestion: 'Corrigir a sintaxe do arquivo antes de iniciar o servidor.'
      });
    }
  }
}

function resolveImportTarget(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.mjs`,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.jsx`,
    `${base}.json`,
    path.join(base, 'index.js'),
    path.join(base, 'index.mjs'),
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  return candidates.some(c => fs.existsSync(c));
}

function checkImportsAndDeps(rootDir, files, findings) {
  const pkgPaths = [path.join(rootDir, 'package.json'), path.join(rootDir, 'frontend', 'package.json')];
  const declaredDeps = new Set();
  for (const pp of pkgPaths) {
    if (fs.existsSync(pp)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pp, 'utf-8'));
        Object.keys(pkg.dependencies || {}).forEach(d => declaredDeps.add(d));
        Object.keys(pkg.devDependencies || {}).forEach(d => declaredDeps.add(d));
      } catch {}
    }
  }

  const importRe = /(?:import\s+(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
  for (const f of files) {
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    if (rel.startsWith('tests/')) continue;
    const content = fs.readFileSync(f, 'utf-8');
    // Strip template strings to avoid false positives
    const stripped = content.replace(new RegExp('`[\\s\\S]*?`', 'g'), '');
    let m;
    while ((m = importRe.exec(stripped)) !== null) {
      const spec = m[1] || m[2];
      if (!spec) continue;
      const line = content.slice(0, m.index).split('\n').length;
      if (spec.startsWith('./') || spec.startsWith('../')) {
        if (!resolveImportTarget(f, spec)) {
          addFinding(findings, {
            severity: 'high',
            category: 'missing-import',
            file: rel,
            line,
            cause: `Import relativo inexistente: "${spec}"`,
            suggestion: 'Verificar caminho relativo ou criar/restaurar o módulo referenciado.'
          });
        }
      } else if (!spec.startsWith('node:') && !spec.startsWith('/')) {
        const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        if (!declaredDeps.has(pkgName) && !['fs', 'path', 'http', 'https', 'url', 'os', 'crypto', 'child_process', 'stream', 'events', 'util', 'net', 'readline'].includes(pkgName)) {
          addFinding(findings, {
            severity: 'medium',
            category: 'undeclared-dependency',
            file: rel,
            line,
            cause: `Dependência "${pkgName}" importada sem declaração em package.json`,
            suggestion: `Adicionar "${pkgName}" em package.json ou remover import não utilizado.`
          });
      }
    }
  }
  }
}

function checkSecurityAndLeaks(rootDir, files, findings) {
  const secretRe = /(?:api[_-]?key|token|secret|password)\s*[:=]\s*['"](?!<|\$\{|process\.env)[A-Za-z0-9_\-]{16,}['"]/i;
  for (const f of files) {
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    if (rel.startsWith('quality-engine/') || rel.startsWith('tests/')) continue;
    const content = fs.readFileSync(f, 'utf-8');
    const lines = content.split('\n');

    let intervals = 0;
    let clears = 0;

    lines.forEach((ln, idx) => {
      const lineNo = idx + 1;
      // Skip regex patterns and detection rules (e.g., { id: 'EVAL_USAGE', re: /\beval\s*\(/ })
      if (/\bre\s*:\s*\//.test(ln) || /VULN_RULES|DETECTION_RULES/.test(ln)) {
        return;
      }
      if (/\beval\s*\(/.test(ln) || /\bnew\s+Function\s*\(/.test(ln)) {
        addFinding(findings, {
          severity: 'high',
          category: 'security-eval',
          file: rel,
          line: lineNo,
          cause: 'Uso de eval() ou new Function() detectado.',
          suggestion: 'Substituir por parsing seguro ou dispatch explícito.'
        });
      }
      if (/rejectUnauthorized\s*:\s*false/.test(ln)) {
        addFinding(findings, {
          severity: 'high',
          category: 'security-tls',
          file: rel,
          line: lineNo,
          cause: 'Validação de certificado TLS desabilitada (rejectUnauthorized: false).',
          suggestion: 'Remover override de TLS para evitar ataques MITM.'
        });
      }
      if (secretRe.test(ln) && !ln.includes('example') && !ln.includes('placeholder')) {
        addFinding(findings, {
          severity: 'critical',
          category: 'security-secret',
          file: rel,
          line: lineNo,
          cause: 'Possível credencial/token hardcoded encontrado no código.',
          suggestion: 'Mover segredo para variável de ambiente (.env) e rotacionar a chave.'
        });
      }
      if (/dangerouslySetInnerHTML/.test(ln)) {
        addFinding(findings, {
          severity: 'medium',
          category: 'security-xss',
          file: rel,
          line: lineNo,
          cause: 'Uso de dangerouslySetInnerHTML sem sanitização explícita.',
          suggestion: 'Sanitizar HTML ou renderizar componentes React seguros.'
        });
      }
      if (/\bsetInterval\s*\(/.test(ln)) intervals++;
      if (/\bclearInterval\s*\(/.test(ln)) clears++;
      if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(ln)) {
        addFinding(findings, {
          severity: 'low',
          category: 'swallowed-error',
          file: rel,
          line: lineNo,
          cause: 'Bloco catch vazio suprimindo falhas silenciosamente.',
          suggestion: 'Registrar o erro ou propagar estado de falha explícito para a UI/logs.'
        });
      }
      // Skip placeholder attributes in JSX/HTML (standard input attribute)
      if (/placeholder\s*=/.test(ln)) {
        // This is a legitimate JSX/HTML placeholder attribute, not a TODO marker
      } else if (/TODO:|FIXME:/i.test(ln) && !rel.endsWith('.md')) {
        addFinding(findings, {
          severity: 'medium',
          category: 'incomplete-feature',
          file: rel,
          line: lineNo,
          cause: `Marcador de funcionalidade incompleta/stub: "${ln.trim().slice(0, 80)}"`,
          suggestion: 'Implementar funcionalidade real ou documentar como indisponível.'
        });
      }
    });

    if (intervals > clears) {
      addFinding(findings, {
        severity: 'medium',
        category: 'timer-leak',
        file: rel,
        line: 1,
        cause: `${intervals} setInterval(s) vs ${clears} clearInterval(s) — risco de timer não encerrado.`,
        suggestion: 'Garantir clearInterval no cleanup de useEffect ou shutdown do módulo.'
      });
    }
  }
}

function checkFrontendBackendCompatibility(rootDir, findings) {
  const serverFile = path.join(rootDir, 'control_center', 'server.js');
  const frontendDir = path.join(rootDir, 'frontend', 'src');
  if (!fs.existsSync(serverFile) || !fs.existsSync(frontendDir)) return;

  const serverCode = fs.readFileSync(serverFile, 'utf-8');
  const backendRoutes = new Set();
  const routeRe = /pathname\s*===\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = routeRe.exec(serverCode)) !== null) {
    backendRoutes.add(m[1]);
  }

  const feFiles = walkFiles(frontendDir);
  const apiCallRe = /(?:api(?:<[^>]+>)?|fetch)\(\s*[`'"]([^`'"]+)[`'"]/g;
  for (const f of feFiles) {
    const content = fs.readFileSync(f, 'utf-8');
    // Strip template strings to avoid false positives
    const stripped = content.replace(new RegExp('`[\\s\\S]*?`', 'g'), '');
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    let cm;
    while ((cm = apiCallRe.exec(stripped)) !== null) {
      const rawUrl = cm[1];
      if (!rawUrl.startsWith('/api/')) continue;
      const cleanPath = rawUrl.split('?')[0];
      if (!backendRoutes.has(cleanPath)) {
        const line = content.slice(0, cm.index).split('\n').length;
        addFinding(findings, {
          severity: 'high',
          category: 'endpoint-mismatch',
          file: rel,
          line,
          cause: `Frontend chama "${cleanPath}", mas rota não encontrada em control_center/server.js.`,
          suggestion: 'Implementar rota no backend ou ajustar frontend para endpoint compatível existente.'
        });
      }
    }
  }
}

function checkDuplicateBlocks(rootDir, files, findings) {
  const hashes = new Map();
  for (const f of files) {
    const rel = path.relative(rootDir, f).replace(/\\/g, '/');
    if (rel.startsWith('tests/') || rel.startsWith('quality-engine/')) continue;
    const lines = fs.readFileSync(f, 'utf-8').split('\n').map(l => l.trim());
    for (let i = 0; i <= lines.length - 8; i += 4) {
      const block = lines.slice(i, i + 8).join('\n');
      if (block.length < 180) continue;
      const hash = crypto.createHash('sha1').update(block).digest('hex');
      if (hashes.has(hash)) {
        const prev = hashes.get(hash);
        if (prev.file !== rel) {
          addFinding(findings, {
            severity: 'low',
            category: 'duplicate-code',
            file: rel,
            line: i + 1,
            cause: `Bloco semelhante encontrado também em ${prev.file}:${prev.line}.`,
            suggestion: 'Extrair utilitário compartilhado para reduzir duplicação.'
          });
          break;
        }
      } else {
        hashes.set(hash, { file: rel, line: i + 1 });
      }
    }
  }
}

export function runStaticAudit(rootDir = process.cwd()) {
  const startedAt = new Date().toISOString();
  const files = walkFiles(rootDir);
  const findings = [];

  checkSyntax(rootDir, files, findings);
  checkImportsAndDeps(rootDir, files, findings);
  checkSecurityAndLeaks(rootDir, files, findings);
  checkFrontendBackendCompatibility(rootDir, findings);
  checkDuplicateBlocks(rootDir, files, findings);

  const summary = {
    critical: findings.filter(f => f.severity === 'critical').length,
    high: findings.filter(f => f.severity === 'high').length,
    medium: findings.filter(f => f.severity === 'medium').length,
    low: findings.filter(f => f.severity === 'low').length,
    total: findings.length,
    filesScanned: files.length
  };

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    rootDir,
    summary,
    findings
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('auditor.mjs')) {
  const target = process.argv[2] || process.cwd();
  const report = runStaticAudit(target);
  console.log(JSON.stringify(report, null, 2));
}
