import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Fase 4.4 — Validação real de projetos Roblox/Rojo.
 *
 * Vai além da análise sintática:
 *  - resolve requires contra o mapeamento real do `default.project.json`;
 *  - impede `require` em Script/LocalScript (só ModuleScript é exigível);
 *  - valida RemoteEvents/RemoteFunctions definidos vs. referenciados;
 *  - detecta riscos de segurança, desempenho e lógica;
 *  - executa build real com Rojo (sem abrir o Roblox Studio).
 *
 * Todas as constatações são baseadas em arquivos reais; nada é simulado.
 */

const SERVICE_NAMES = new Set([
  'Workspace', 'Players', 'ReplicatedStorage', 'ReplicatedFirst', 'ServerScriptService',
  'ServerStorage', 'StarterGui', 'StarterPack', 'StarterPlayer', 'Lighting', 'SoundService',
  'Chat', 'Teams', 'TextChatService', 'RunService', 'TweenService', 'UserInputService',
  'DataStoreService', 'HttpService', 'MarketplaceService', 'CollectionService'
]);

export function resolveRojo() {
  const explicit = process.env.ROJO_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;

  const candidates = [];
  const home = os.homedir();
  if (process.platform === 'win32') {
    candidates.push(path.join(home, 'AppData', 'Local', 'WalkerTools', 'rojo', 'rojo.exe'));
    candidates.push(path.join(home, 'AppData', 'Local', 'WalkerTools', 'bin', 'rojo.exe'));
  } else {
    candidates.push(path.join(home, '.local', 'bin', 'rojo'));
    candidates.push('/usr/local/bin/rojo');
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'rojo'; // deixa o PATH resolver; chamadas falham honestamente se ausente
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

/** Infere a classe Rojo a partir do nome do arquivo. */
export function inferInstanceClass(filename) {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.server.luau') || lower.endsWith('.server.lua')) return 'Script';
  if (lower.endsWith('.client.luau') || lower.endsWith('.client.lua')) return 'LocalScript';
  if (lower.endsWith('.luau') || lower.endsWith('.lua')) return 'ModuleScript';
  return 'Unknown';
}

/** Nome da instância como o Rojo cria (remove sufixos de script). */
export function instanceNameFor(filename) {
  return filename
    .replace(/\.server\.luau$/i, '')
    .replace(/\.client\.luau$/i, '')
    .replace(/\.server\.lua$/i, '')
    .replace(/\.client\.lua$/i, '')
    .replace(/\.luau$/i, '')
    .replace(/\.lua$/i, '');
}

/**
 * Percorre a árvore do projeto Rojo e mapeia arquivos locais para o caminho
 * de instância resultante no DataModel.
 */
export function mapRojoTree(project) {
  const mapping = [];
  const walk = (node, instancePath, sourceDir) => {
    if (!node || typeof node !== 'object') return;
    const className = node.$className;
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith('$')) continue;
      const childPath = instancePath ? `${instancePath}.${key}` : key;
      if (value && typeof value === 'object') {
        if (value.$path) {
          mapping.push({
            dir: value.$path,
            instancePath: childPath,
            className: value.$className || null,
            sourceDir
          });
        }
        walk(value, childPath, value.$path || sourceDir);
      }
    }
  };
  walk(project.tree || {}, '', '.');
  return mapping;
}

function listLuauFiles(root, relDir) {
  const abs = path.join(root, relDir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return [];
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(luau|lua)$/i.test(entry.name)) out.push(full);
    }
  };
  walk(abs);
  return out;
}

/**
 * Constrói o índice de módulos do projeto: caminho de instância -> arquivo.
 */
export function buildProjectIndex(root, project) {
  const mappings = mapRojoTree(project);
  const files = [];
  const byInstancePath = new Map();

  for (const m of mappings) {
    for (const abs of listLuauFiles(root, m.dir)) {
      const name = path.basename(abs);
      const isInit = /^init\.(server|client)?\.?luau$/i.test(name) || /^init\.(server|client)?\.?lua$/i.test(name);
      let instancePath;
      let instanceName;
      if (isInit) {
        instancePath = m.instancePath;
        instanceName = m.instancePath.split('.').pop();
      } else {
        instanceName = instanceNameFor(name);
        instancePath = `${m.instancePath}.${instanceName}`;
      }
      const className = isInit
        ? (name.toLowerCase().includes('.server.') ? 'Script'
          : name.toLowerCase().includes('.client.') ? 'LocalScript' : 'ModuleScript')
        : inferInstanceClass(name);
      const info = {
        absPath: abs,
        relativePath: path.relative(root, abs).replace(/\\/g, '/'),
        instancePath,
        instanceName,
        className,
        content: fs.readFileSync(abs, 'utf-8'),
        isInit
      };
      files.push(info);
      byInstancePath.set(instancePath, info);
    }
  }

  return { files, byInstancePath, mappings };
}

function stripCommentsAndStrings(code) {
  return code
    .replace(/--\[(=*)\[[\s\S]*?\]\1\]/g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

/**
 * Normaliza uma expressão de require para um caminho de instância resolvível.
 */
export function resolveRequirePath(expr, fileInfo) {
  let s = String(expr || '').trim();
  s = s.replace(/game\s*:\s*GetService\s*\(\s*["']([^"']+)["']\s*\)/g, '$1');
  s = s.replace(/:(?:WaitForChild|FindFirstChild|FindFirstChildOfClass)\s*\(\s*["']([^"']+)["']\s*\)/g, '.$1');
  s = s.replace(/\s+/g, '');

  const parts = s.split('.').filter(Boolean);
  if (!parts.length) return { resolved: null, reason: 'Expressão vazia.' };

  let base;
  let rest;
  if (parts[0] === 'script') {
    base = fileInfo.instancePath;
    rest = parts.slice(1);
    if (rest[0] === 'Parent') {
      const segments = base.split('.');
      segments.pop();
      base = segments.join('.');
      rest = rest.slice(1);
    }
  } else if (parts[0] === 'game') {
    return { resolved: null, reason: 'Caminho dinâmico via game.' };
  } else if (SERVICE_NAMES.has(parts[0])) {
    base = parts[0];
    rest = parts.slice(1);
  } else {
    return { resolved: null, reason: `Raiz não resolvível: '${parts[0]}'` };
  }

  const resolved = [base, ...rest].filter(Boolean).join('.');
  return { resolved, reason: null };
}

function extractRequires(content, fileInfo) {
  const out = [];
  const re = /require\s*\(/g;
  let m;
  while ((m = re.exec(content))) {
    // Encontra o parêntese de fechamento respeitando aninhamento simples.
    let depth = 1;
    let i = m.index + m[0].length;
    let arg = '';
    let inString = null;
    for (; i < content.length && depth > 0; i++) {
      const ch = content[i];
      if (inString) {
        arg += ch;
        if (ch === inString && content[i - 1] !== '\\') inString = null;
        continue;
      }
      if (ch === '"' || ch === "'") { inString = ch; arg += ch; continue; }
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      if (depth > 0) arg += ch;
    }
    const line = content.slice(0, m.index).split('\n').length;
    out.push({ argument: arg.trim(), line });
  }
  return out;
}

function analyzeSecurityAndPerformance(content, file) {
  const issues = [];
  const lines = content.split('\n');
  const clean = stripCommentsAndStrings(content);

  const push = (severity, code, line, message) => issues.push({ severity, code, file: file.relativePath, line, message });

  if (/\bloadstring\s*\(/.test(clean)) {
    push('error', 'SECURITY_LOADSTRING', 0, 'loadstring executa código arbitrário e é proibido no Roblox por padrão.');
  }
  if (/require\s*\(\s*\d+\s*\)/.test(clean)) {
    push('error', 'SECURITY_OPAQUE_REQUIRE', 0, 'require com ID numérico é opaco e inseguro.');
  }
  if (/(?:GetAsync|PostAsync)\s*\(\s*["']http:\/\//i.test(content)) {
    push('warning', 'SECURITY_INSECURE_HTTP', 0, 'Requisição HTTP sem TLS. Use https://.');
  }

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = raw.trim();
    if (!line || line.startsWith('--')) return;
    if (/^while\s+true\s+do/i.test(line)) {
      const next = lines.slice(idx + 1, idx + 6).join(' ');
      if (!/task\.wait|wait\s*\(/.test(next)) {
        push('error', 'PERF_INFINITE_LOOP_NO_YIELD', lineNo, 'Loop infinito sem yield trava a thread.');
      }
    }
    if (/\bwait\s*\(/.test(line) && !/task\.wait/.test(line)) {
      push('warning', 'PERF_LEGACY_WAIT', lineNo, 'wait() é legado; use task.wait().');
    }
    if (/:GetDescendants\s*\(\s*\)/.test(line)) {
      push('warning', 'PERF_GET_DESCENDANTS', lineNo, 'GetDescendants() é custoso; prefira GetChildren() ou cache.');
    }
  });

  return issues;
}

function analyzeRemotes(index) {
  const defined = new Map(); // name -> { file, parent }
  const referenced = [];

  for (const file of index.files) {
    const lines = file.content.split('\n');
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const created = line.match(/Instance\.new\s*\(\s*["'](RemoteEvent|RemoteFunction|BindableEvent|BindableFunction|Folder)["']\s*\)/);
      if (created) {
        // Nome pode estar na mesma linha ou nas próximas 3
        const window = lines.slice(idx, idx + 4).join('\n');
        const nameMatch = window.match(/\.Name\s*=\s*["']([^"']+)["']/);
        if (nameMatch) {
          defined.set(nameMatch[1], { file: file.relativePath, className: created[1] });
        }
      }
      const wait = line.match(/:(?:WaitForChild|FindFirstChild)\s*\(\s*["']([^"']+)["']\s*\)/);
      if (wait && /RemoteEvent|RemoteFunction|ReplicatedStorage|remotes?/i.test(line)) {
        referenced.push({ name: wait[1], file: file.relativePath, line: idx + 1 });
      }
    });
  }

  const warnings = [];
  for (const ref of referenced) {
    const isKnownModule = [...index.byInstancePath.values()].some(f => f.instanceName === ref.name);
    if (!defined.has(ref.name) && !isKnownModule) {
      warnings.push({
        severity: 'warning',
        code: 'REMOTE_UNDEFINED',
        file: ref.file,
        line: ref.line,
        message: `Referência a '${ref.name}' como remote/instância, mas nenhuma definição correspondente foi encontrada no projeto.`
      });
    }
  }

  return {
    defined: [...defined.entries()].map(([name, v]) => ({ name, ...v })),
    references: referenced,
    warnings
  };
}

/**
 * Valida o projeto inteiro. Assíncrono apenas por simetria; não chama IA.
 */
export async function validateProject({ root, projectPath = 'default.project.json' } = {}) {
  const projectFile = path.isAbsolute(projectPath) ? projectPath : path.join(root, projectPath);
  if (!fs.existsSync(projectFile)) {
    return {
      ok: false,
      errors: [{ code: 'PROJECT_NOT_FOUND', message: `Projeto Rojo não encontrado: ${projectFile}` }],
      warnings: [], files: [], remotes: { defined: [], references: [], warnings: [] }
    };
  }

  const project = readJson(projectFile);
  const index = buildProjectIndex(root, project);
  const errors = [];
  const warnings = [];

  for (const file of index.files) {
    // Requires
    for (const req of extractRequires(file.content, file)) {
      const resolved = resolveRequirePath(req.argument, file);
      if (!resolved.resolved) {
        warnings.push({
          severity: 'warning', code: 'REQUIRE_UNRESOLVED', file: file.relativePath,
          line: req.line, message: `Require não resolvível estaticamente: ${req.argument} (${resolved.reason})`
        });
        continue;
      }
      const target = index.byInstancePath.get(resolved.resolved);
      if (!target) {
        errors.push({
          severity: 'error', code: 'REQUIRE_TARGET_MISSING', file: file.relativePath,
          line: req.line, message: `Require aponta para '${resolved.resolved}', que não existe no projeto Rojo.`
        });
        continue;
      }
      if (target.className !== 'ModuleScript') {
        errors.push({
          severity: 'error', code: 'REQUIRE_NON_MODULE', file: file.relativePath,
          line: req.line, message: `require em '${resolved.resolved}' é um ${target.className}; require só aceita ModuleScript.`
        });
      }
    }

    // Módulos precisam retornar algo
    if (file.className === 'ModuleScript' && !/\breturn\b/.test(stripCommentsAndStrings(file.content))) {
      warnings.push({
        severity: 'warning', code: 'MODULE_NO_RETURN', file: file.relativePath,
        line: 0, message: 'ModuleScript sem return de valor; consumidores receberão nil.'
      });
    }

    // Funções duplicadas no mesmo arquivo
    const fnNames = new Map();
    const fnRe = /\bfunction\s+(?:[A-Za-z_][\w]*[.:])?([A-Za-z_][\w]*)\s*\(/g;
    let fm;
    while ((fm = fnRe.exec(file.content))) {
      const n = fm[1];
      fnNames.set(n, (fnNames.get(n) || 0) + 1);
    }
    for (const [n, count] of fnNames) {
      if (count > 1) {
        warnings.push({
          severity: 'warning', code: 'LOGIC_DUPLICATE_FUNCTION', file: file.relativePath,
          line: 0, message: `Função '${n}' definida ${count} vezes no mesmo arquivo.`
        });
      }
    }

    for (const issue of analyzeSecurityAndPerformance(file.content, file)) {
      (issue.severity === 'error' ? errors : warnings).push(issue);
    }
  }

  const remotes = analyzeRemotes(index);
  warnings.push(...remotes.warnings);

  return {
    ok: errors.length === 0,
    projectName: project.name || null,
    fileCount: index.files.length,
    errors,
    warnings,
    files: index.files.map(f => ({
      path: f.relativePath,
      instancePath: f.instancePath,
      className: f.className
    })),
    remotes,
    summary: {
      errors: errors.length,
      warnings: warnings.length,
      modules: index.files.filter(f => f.className === 'ModuleScript').length,
      scripts: index.files.filter(f => f.className === 'Script').length,
      localScripts: index.files.filter(f => f.className === 'LocalScript').length
    }
  };
}

/**
 * Build real com Rojo. Escreve apenas dentro do workspace do projeto
 * (não abre nem altera o Roblox Studio local).
 */
export async function buildWithRojo({ root, projectPath = 'default.project.json', outputPath = 'build.rbxlx', timeoutMs = 120000 } = {}) {
  const absRoot = path.resolve(root);
  const output = path.resolve(absRoot, outputPath);
  if (!output.startsWith(absRoot + path.sep)) {
    throw new Error('outputPath precisa permanecer dentro do workspace do projeto.');
  }
  const projectFile = path.isAbsolute(projectPath) ? projectPath : path.join(absRoot, projectPath);
  if (!fs.existsSync(projectFile)) {
    return { ok: false, available: true, reason: `Projeto não encontrado: ${projectFile}` };
  }

  const rojo = resolveRojo();
  const started = Date.now();
  try {
    const { stdout, stderr } = await execFileAsync(rojo, ['build', projectFile, '-o', output], {
      cwd: absRoot,
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024
    });
    return {
      ok: true,
      available: true,
      rojo,
      outputPath: output,
      bytes: fs.existsSync(output) ? fs.statSync(output).size : 0,
      durationMs: Date.now() - started,
      stdout: String(stdout || '').trim(),
      stderr: String(stderr || '').trim()
    };
  } catch (err) {
    return {
      ok: false,
      available: err.code !== 'ENOENT',
      rojo,
      reason: err.code === 'ENOENT' ? 'Rojo não encontrado no ambiente.' : (err.stderr || err.message),
      durationMs: Date.now() - started
    };
  }
}

export default { validateProject, buildWithRojo, buildProjectIndex, resolveRequirePath, resolveRojo };
