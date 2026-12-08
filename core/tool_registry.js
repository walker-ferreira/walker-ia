import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { securityGuard } from './security_guard.js';
import { isSafeRepoPath } from '../connectors/github_connector.js';
import { githubConnector } from '../connectors/github_connector.js';

const execFileAsync = promisify(execFile);

export class ToolRegistry {
  constructor(workspaceRoot) {
    this.root = path.resolve(workspaceRoot);
    fs.mkdirSync(this.root, { recursive: true });
  }

  _resolve(relPath) {
    if (!relPath || typeof relPath !== 'string') throw new Error('path é obrigatório.');
    const normalized = relPath.replace(/\\/g, '/').replace(/^\.\/+/, '');
    if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) throw new Error('Caminho absoluto não permitido.');
    if (normalized.split('/').some(s => s === '..' || s === '')) throw new Error('Caminho inválido (travessia de diretório).');
    const full = path.resolve(this.root, normalized);
    if (!full.startsWith(this.root + path.sep) && full !== this.root) throw new Error('Acesso fora do workspace não permitido.');
    const realRoot = fs.realpathSync(this.root);
    // Resolve every existing ancestor so a junction/symlink cannot escape.
    let ancestor = full;
    while (!fs.existsSync(ancestor) && ancestor !== this.root) ancestor = path.dirname(ancestor);
    const realAncestor = fs.realpathSync(ancestor);
    const relative = path.relative(realRoot, realAncestor);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw new Error('Acesso fora do workspace por link simbólico não permitido.');
    if (normalized.split('/').some(part => /^(\.env(?:\..*)?|\.git|\.walker_token|node_modules)$/i.test(part))) throw new Error('Arquivo ou pasta protegida.');
    return { rel: normalized, full };
  }

  _timeout(ms) { return ms || 30_000; }

  _sanitizeArgs(args) {
    if (!args || typeof args !== 'object') return {};
    const sanitized = {};
    const sensitiveKeys = ['token', 'password', 'secret', 'key', 'auth', 'credential', 'api_key', 'apikey', 'github_token', 'openai_key', 'gemini_key', 'anthropic_key'];
    for (const [k, v] of Object.entries(args)) {
      if (sensitiveKeys.some(s => k.toLowerCase().includes(s))) {
        sanitized[k] = '***REDACTED***';
      } else if (typeof v === 'string' && v.length > 500) {
        sanitized[k] = v.slice(0, 500) + '...';
      } else {
        sanitized[k] = v;
      }
    }
    return sanitized;
  }

  _extractAffectedFiles(result, toolName, args) {
    const files = [];
    if (result && typeof result === 'object') {
      if (result.path) files.push(result.path);
      if (result.files && Array.isArray(result.files)) files.push(...result.files);
      if (result.entries && Array.isArray(result.entries)) {
        for (const e of result.entries) if (e.path) files.push(e.path);
      }
      if (result.matches && Array.isArray(result.matches)) {
        for (const m of result.matches) if (m.file) files.push(m.file);
      }
    }
    // Also check args for file paths
    if (args && typeof args === 'object') {
      if (args.path) files.push(args.path);
      if (args.source) files.push(args.source);
      if (args.dest) files.push(args.dest);
    }
    return [...new Set(files)];
  }

  async execute(name, args = {}) {
    const executionId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const startTime = new Date().toISOString();
    const start = Date.now();
    
    const tool = this.tools[name];
    if (!tool) {
      const endTime = new Date().toISOString();
      const evidence = {
        executionId,
        tool: name,
        args: this._sanitizeArgs(args),
        startTime,
        endTime,
        durationMs: Date.now() - start,
        result: null,
        exitCode: null,
        affectedFiles: [],
        verificationStatus: 'failed',
        failureReason: `Ferramenta desconhecida: ${name}`,
        ok: false
      };
      return { ok: false, tool: name, error: `Ferramenta desconhecida: ${name}`, evidence };
    }
    
    const v = tool.validate(args);
    if (!v.ok) {
      const endTime = new Date().toISOString();
      const evidence = {
        executionId,
        tool: name,
        args: this._sanitizeArgs(args),
        startTime,
        endTime,
        durationMs: Date.now() - start,
        result: null,
        exitCode: null,
        affectedFiles: [],
        verificationStatus: 'failed',
        failureReason: `Argumentos inválidos para ${name}: ${v.errors.join('; ')}`,
        ok: false
      };
      return { ok: false, tool: name, error: `Argumentos inválidos para ${name}: ${v.errors.join('; ')}`, evidence };
    }
    
    try {
      const result = await Promise.race([
        tool.run.call(this, args),
        new Promise((_, rej) => setTimeout(() => rej(new Error(`Timeout em ${name}`)), this._timeout(args.timeoutMs)))
      ]);
      const endTime = new Date().toISOString();
      const durationMs = Date.now() - start;
      const affectedFiles = this._extractAffectedFiles(result, name, args);
      
      // Verification: check if files actually exist on disk for write operations
      let verificationStatus = 'verified';
      if (['write_file', 'edit_file', 'apply_patch', 'copy_file', 'move_file', 'mkdir', 'write_json'].includes(name)) {
        for (const f of affectedFiles) {
          const fullPath = f.startsWith('/') || /^[A-Za-z]:/.test(f) ? f : path.resolve(this.root, f);
          if (!fs.existsSync(fullPath)) {
            verificationStatus = 'unverified';
            break;
          }
        }
      }
      
      const evidence = {
        executionId,
        tool: name,
        args: this._sanitizeArgs(args),
        startTime,
        endTime,
        durationMs,
        result: result ? (typeof result === 'object' ? JSON.parse(JSON.stringify(result)) : result) : null,
        exitCode: result?.exitCode ?? null,
        affectedFiles,
        verificationStatus,
        failureReason: null,
        ok: true
      };
      
      return { ok: true, tool: name, durationMs, result, evidence };
    } catch (err) {
      const endTime = new Date().toISOString();
      const evidence = {
        executionId,
        tool: name,
        args: this._sanitizeArgs(args),
        startTime,
        endTime,
        durationMs: Date.now() - start,
        result: null,
        exitCode: null,
        affectedFiles: [],
        verificationStatus: 'failed',
        failureReason: err.message,
        ok: false
      };
      return { ok: false, tool: name, durationMs: Date.now() - start, error: err.message, evidence };
    }
  }

  get tools() {
    return {
      read_file: {
        description: 'Lê um arquivo do workspace.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          const content = fs.readFileSync(full, 'utf-8');
          return { path: a.path, content, size: content.length };
        }
      },
      write_file: {
        description: 'Cria ou sobrescreve um arquivo no workspace.',
        validate: (a) => ({ ok: !!a?.path && typeof a.content === 'string', errors: (a?.path && typeof a.content === 'string') ? [] : ['path e content (string) obrigatórios'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, a.content, 'utf-8');
          return { path: rel, bytes: Buffer.byteLength(a.content, 'utf-8'), written: true };
        }
      },
      edit_file: {
        description: 'Substitui uma ocorrência exata de texto em um arquivo.',
        validate: (a) => ({ ok: !!a?.path && typeof a.oldString === 'string' && typeof a.newString === 'string', errors: (a?.path && typeof a.oldString === 'string' && typeof a.newString === 'string') ? [] : ['path, oldString e newString obrigatórios'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          const content = fs.readFileSync(full, 'utf-8');
          if (!content.includes(a.oldString)) throw new Error('oldString não encontrado no arquivo.');
          const count = content.split(a.oldString).length - 1;
          if (count > 1 && !a.replaceAll) throw new Error(`oldString ocorre ${count} vezes; forneça mais contexto ou use replaceAll.`);
          const next = a.replaceAll ? content.split(a.oldString).join(a.newString) : content.replace(a.oldString, a.newString);
          fs.writeFileSync(full, next, 'utf-8');
          return { path: rel, replacements: a.replaceAll ? count : 1 };
        }
      },
      list_directory: {
        description: 'Lista arquivos e diretórios de um caminho.',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path || '.');
          if (!fs.existsSync(full)) throw new Error(`Caminho não encontrado: ${a.path || '.'}`);
          const entries = fs.readdirSync(full, { withFileTypes: true }).map(e => ({
            name: e.name, type: e.isDirectory() ? 'dir' : 'file', path: path.join(rel, e.name).replace(/\\/g, '/')
          }));
          return { path: rel, entries };
        }
      },
      search_code: {
        description: 'Busca texto em arquivos do workspace.',
        validate: (a) => ({ ok: !!a?.query, errors: a?.query ? [] : ['query obrigatório'] }),
        run: async function (a) {
          const { full: rootFull } = this._resolve(a.path || '.');
          const results = [];
          const max = a.maxResults || 50;
          const walk = (dir) => {
            if (results.length >= max) return;
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
              if (e.isSymbolicLink() || /^(\.env(?:\..*)?|\.git|\.walker_token|node_modules)$/i.test(e.name)) continue;
              const full = path.join(dir, e.name);
              if (e.isDirectory()) { if (e.name === 'node_modules' || e.name === '.git') continue; walk(full); }
              else {
                try {
                  const content = fs.readFileSync(full, 'utf-8');
                  const lines = content.split(/\r?\n/);
                  lines.forEach((line, idx) => {
                    if (results.length < max && line.includes(a.query)) {
                      results.push({ file: path.relative(this.root, full).replace(/\\/g, '/'), line: idx + 1, preview: line.trim().slice(0, 200) });
                    }
                  });
                } catch {}
              }
            }
          };
          walk(rootFull);
          return { query: a.query, matches: results };
        }
      },
      apply_patch: {
        description: 'Aplica um patch unificado a um arquivo.',
        validate: (a) => ({ ok: !!a?.path && typeof a.patch === 'string', errors: (a?.path && typeof a.patch === 'string') ? [] : ['path e patch obrigatórios'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          const content = fs.readFileSync(full, 'utf-8');
          const m = a.patch.match(/^---OLD---\r?\n([\s\S]*?)\r?\n---NEW---\r?\n([\s\S]*)$/);
          if (!m) throw new Error('Formato de patch inválido. Use ---OLD---\n...\n---NEW---\n...');
          const oldStr = m[1];
          const newStr = m[2];
          if (!content.includes(oldStr)) throw new Error('Trecho antigo não encontrado.');
          const next = content.replace(oldStr, newStr);
          fs.writeFileSync(full, next, 'utf-8');
          return { path: rel, applied: true };
        }
      },
      run_command: {
        description: 'Executa comando no workspace (com segurança).',
        validate: (a) => ({ ok: !!a?.command, errors: a?.command ? [] : ['command obrigatório'] }),
        run: async function (a) {
          const check = securityGuard.validateShellCommand(a.command);
          if (!check.allowed) throw new Error(check.reason);
          const { full: cwd } = this._resolve(a.cwd || '.');
          const cmd = a.command;
          const shell = a.shell || 'powershell';
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          let fullCmd = cmd;
          let file = cmd, args = [];
          if (shell === 'powershell') { file = 'powershell'; args = ['-NoProfile', '-NonInteractive', '-Command', cmd]; }
          else if (shell === 'cmd') { file = 'cmd'; args = ['/c', cmd]; }
          else if (shell === 'node') { file = 'node'; args = ['-e', cmd]; }
          else if (shell === 'python') { file = 'python'; args = ['-c', cmd]; }
          const { stdout, stderr } = await execAsync(file, args, { cwd, timeout: a.timeoutMs || 30000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
          return { stdout: (stdout || '').slice(0, 8000), stderr: (stderr || '').slice(0, 4000), exitCode: 0 };
        }
      },
      run_tests: {
        description: 'Executa os testes do projeto (npm test / node --test).',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const testsDir = path.join(cwd, 'tests');
          if (!fs.existsSync(testsDir)) {
            return { exitCode: 0, stdout: 'Nenhum diretório de testes encontrado; validação de testes ignorada.', stderr: '', skipped: true };
          }
          const pkgPath = path.join(cwd, 'package.json');
          let cmd = 'node --test tests/';
          if (fs.existsSync(pkgPath)) {
            try {
              const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
              if (pkg.scripts && pkg.scripts.test) cmd = null; // use npm test
            } catch {}
          }
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          let stdout = '', stderr = '', code = 0;
          try {
            if (cmd) {
              const r = await execAsync('node', ['--test', 'tests/'], { cwd, timeout: 120000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
              stdout = r.stdout; stderr = r.stderr;
            } else {
              const r = await execAsync('npm', ['test'], { cwd, timeout: 120000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, shell: true });
              stdout = r.stdout; stderr = r.stderr;
            }
          } catch (err) {
            stdout = err.stdout || '';
            stderr = err.stderr || err.message;
            code = err.code || 1;
          }
          return { exitCode: code, stdout: String(stdout).slice(0, 8000), stderr: String(stderr).slice(0, 4000) };
        }
      },
      git_status: {
        description: 'Status do git no workspace.',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          try {
            const r = await execAsync('git', ['status', '--short'], { cwd, timeout: 15000, windowsHide: true });
            return { stdout: r.stdout, stderr: r.stderr };
          } catch (err) {
            return { error: err.message };
          }
        }
      },
      git_diff: {
        description: 'Diff do git no workspace.',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          try {
            const r = await execAsync('git', ['diff'], { cwd, timeout: 15000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
            return { diff: r.stdout, stderr: r.stderr };
          } catch (err) {
            return { error: err.message };
          }
        }
      },
      git_commit: {
        description: 'Commit local (sem push).',
        validate: (a) => ({ ok: !!a?.message, errors: a?.message ? [] : ['message obrigatório'] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          await execAsync('git', ['add', '-A'], { cwd, timeout: 15000, windowsHide: true });
          const r = await execAsync('git', ['commit', '-m', a.message], { cwd, timeout: 15000, windowsHide: true });
          return { stdout: r.stdout, stderr: r.stderr };
        }
      },
      git_log: {
        description: 'Histórico de commits do git.',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          try {
            const r = await execAsync('git', ['log', '--oneline', '-n', String(a.count || 20)], { cwd, timeout: 15000, windowsHide: true });
            return { stdout: r.stdout, stderr: r.stderr };
          } catch (err) {
            return { error: err.message };
          }
        }
      },
      git_branch: {
        description: 'Lista branches do git.',
        validate: (a) => ({ ok: true, errors: [] }),
        run: async function (a) {
          const { full: cwd } = this._resolve(a.path || '.');
          const { execFile: ef } = await import('node:child_process');
          const { promisify: pf } = await import('node:util');
          const execAsync = pf(ef);
          try {
            const r = await execAsync('git', ['branch', '-a'], { cwd, timeout: 15000, windowsHide: true });
            return { stdout: r.stdout, stderr: r.stderr };
          } catch (err) {
            return { error: err.message };
          }
        }
      },
      github_read: {
        description: 'Lê um arquivo do GitHub.',
        validate: (a) => ({ ok: !!a?.owner && !!a?.repo && !!a?.path, errors: (a?.owner && a?.repo && a?.path) ? [] : ['owner, repo e path obrigatórios'] }),
        run: async function (a) {
          const content = await githubConnector.getFileContent(a.owner, a.repo, a.path, a.ref || 'main');
          return { content };
        }
      },
      github_create_branch: {
        description: 'Cria branch no GitHub.',
        validate: (a) => ({ ok: !!a?.owner && !!a?.repo && !!a?.branchName, errors: (a?.owner && a?.repo && a?.branchName) ? [] : ['owner, repo e branchName obrigatórios'] }),
        run: async function (a) {
          const res = await fetch(`https://api.github.com/repos/${a.owner}/${a.repo}/git/refs/heads/${a.base || 'main'}`, { headers: githubConnector.getHeaders() });
          if (!res.ok) throw new Error(`branch base não encontrada (${res.status})`);
          const sha = (await res.json()).object.sha;
          const created = await githubConnector.createBranch(a.owner, a.repo, a.branchName, a.base || 'main');
          return { created, sha };
        }
      },
      github_create_pull_request: {
        description: 'Cria Pull Request no GitHub.',
        validate: (a) => ({ ok: !!a?.owner && !!a?.repo && !!a?.title && !!a?.head, errors: (a?.owner && a?.repo && a?.title && a?.head) ? [] : ['owner, repo, title e head obrigatórios'] }),
        run: async function (a) {
          const pr = await githubConnector.createPullRequest({ owner: a.owner, repo: a.repo, title: a.title, body: a.body || '', head: a.head, base: a.base || 'main' });
          return { number: pr.number, url: pr.html_url };
        }
      },
      // New tools for enhanced capabilities
      file_exists: {
        description: 'Verifica se um arquivo existe.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full } = this._resolve(a.path);
          const exists = fs.existsSync(full);
          return { path: a.path, exists, isFile: exists && fs.statSync(full).isFile(), isDir: exists && fs.statSync(full).isDirectory() };
        }
      },
      file_info: {
        description: 'Obtém informações detalhadas de um arquivo.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          const stat = fs.statSync(full);
          return { 
            path: rel, 
            size: stat.size, 
            isFile: stat.isFile(), 
            isDir: stat.isDirectory(),
            createdAt: stat.birthtime,
            modifiedAt: stat.mtime,
            accessedAt: stat.atime
          };
        }
      },
      copy_file: {
        description: 'Copia um arquivo dentro do workspace.',
        validate: (a) => ({ ok: !!a?.source && !!a?.dest, errors: (a?.source && a?.dest) ? [] : ['source e dest obrigatórios'] }),
        run: async function (a) {
          const { full: srcFull } = this._resolve(a.source);
          const { full: destFull, rel: destRel } = this._resolve(a.dest);
          if (!fs.existsSync(srcFull)) throw new Error(`Arquivo fonte não encontrado: ${a.source}`);
          fs.mkdirSync(path.dirname(destFull), { recursive: true });
          fs.copyFileSync(srcFull, destFull);
          return { source: a.source, dest: destRel, copied: true };
        }
      },
      move_file: {
        description: 'Move/renomeia um arquivo dentro do workspace.',
        validate: (a) => ({ ok: !!a?.source && !!a?.dest, errors: (a?.source && a?.dest) ? [] : ['source e dest obrigatórios'] }),
        run: async function (a) {
          const { full: srcFull } = this._resolve(a.source);
          const { full: destFull, rel: destRel } = this._resolve(a.dest);
          if (!fs.existsSync(srcFull)) throw new Error(`Arquivo fonte não encontrado: ${a.source}`);
          fs.mkdirSync(path.dirname(destFull), { recursive: true });
          fs.renameSync(srcFull, destFull);
          return { source: a.source, dest: destRel, moved: true };
        }
      },
      delete_file: {
        description: 'Exclui um arquivo do workspace.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          fs.unlinkSync(full);
          return { path: rel, deleted: true };
        }
      },
      mkdir: {
        description: 'Cria diretório.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          fs.mkdirSync(full, { recursive: true });
          return { path: rel, created: true };
        }
      },
      find_files: {
        description: 'Encontra arquivos por padrão glob.',
        validate: (a) => ({ ok: !!a?.pattern, errors: a?.pattern ? [] : ['pattern obrigatório'] }),
        run: async function (a) {
          const { full: rootFull } = this._resolve(a.path || '.');
          const { glob } = await import('glob');
          const files = await glob(a.pattern, { cwd: rootFull, nodir: true, ignore: ['node_modules/**', '.git/**'] });
          return { pattern: a.pattern, files: files.map(f => f.replace(/\\/g, '/')) };
        }
      },
      read_json: {
        description: 'Lê e parseia um arquivo JSON.',
        validate: (a) => ({ ok: !!a?.path, errors: a?.path ? [] : ['path obrigatório'] }),
        run: async function (a) {
          const { full } = this._resolve(a.path);
          if (!fs.existsSync(full)) throw new Error(`Arquivo não encontrado: ${a.path}`);
          const content = fs.readFileSync(full, 'utf-8');
          return { path: a.path, data: JSON.parse(content) };
        }
      },
      write_json: {
        description: 'Escreve um objeto como JSON formatado.',
        validate: (a) => ({ ok: !!a?.path && a.data !== undefined, errors: (a?.path && a.data !== undefined) ? [] : ['path e data obrigatórios'] }),
        run: async function (a) {
          const { full, rel } = this._resolve(a.path);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          const content = JSON.stringify(a.data, null, a.indent || 2);
          fs.writeFileSync(full, content, 'utf-8');
          return { path: rel, bytes: Buffer.byteLength(content, 'utf-8'), written: true };
        }
      }
    };
  }

  list() {
    return Object.entries(this.tools).map(([name, t]) => ({ name, description: t.description }));
  }

  static getToolCatalog() {
    return {
      file: [
        'read_file', 'write_file', 'edit_file', 'list_directory', 'search_code',
        'apply_patch', 'run_command', 'run_tests', 'git_status', 'git_diff',
        'git_commit', 'git_log', 'git_branch', 'github_read', 'github_create_branch',
        'github_create_pull_request', 'file_exists', 'file_info', 'copy_file',
        'move_file', 'delete_file', 'mkdir', 'find_files', 'read_json', 'write_json'
      ],
      creative: [
        'tts', 'screenshot', 'click', 'move', 'type', 'model3d', 'image'
      ],
      all: [
        'read_file', 'write_file', 'edit_file', 'list_directory', 'search_code',
        'apply_patch', 'run_command', 'run_tests', 'git_status', 'git_diff',
        'git_commit', 'git_log', 'git_branch', 'github_read', 'github_create_branch',
        'github_create_pull_request', 'file_exists', 'file_info', 'copy_file',
        'move_file', 'delete_file', 'mkdir', 'find_files', 'read_json', 'write_json',
        'tts', 'screenshot', 'click', 'move', 'type', 'model3d', 'image'
      ]
    };
  }
}

export default ToolRegistry;