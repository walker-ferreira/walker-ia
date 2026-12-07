import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EXCLUDE = new Set(['node_modules', '.git', 'dist', '.vite', 'backups', 'reports', '.walker_bench_tmp', 'data', 'generated', '.walker_token', 'credentials', 'secrets']);
const isSensitiveFile = name => /^(?:\.env(?:\.|$)|.*\.(?:pem|key|pfx|p12)$|.*(?:credentials|secrets|token)\.json$)/i.test(name);
const SECRET_KEY_RE = /(KEY|TOKEN|SECRET|PASSWORD|PASS|CREDENTIAL|AUTH)/i;

// Fail closed for malicious manifest paths, symlinks and junctions. This is a
// path check, not a filesystem sandbox; rollback requires an idle trusted tree.
function safePath(root, rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\\') || rel.includes(':') || rel.startsWith('/') || rel.split('/').some(x => !x || x === '.' || x === '..')) throw new Error('Caminho inválido no manifesto');
  const canonicalRoot = fs.realpathSync(root);
  let target = canonicalRoot;
  for (const part of rel.split('/')) {
    target = path.join(target, part);
    try {
      const st = fs.lstatSync(target);
      if (st.isSymbolicLink()) throw new Error('Symlink/junction bloqueado: ' + rel);
      const actual = fs.realpathSync(target);
      const relative = path.relative(canonicalRoot, actual);
      if (path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep)) throw new Error('Caminho fora da raiz');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
  return target;
}
function manifestEntries(backupDir) {
  const meta = JSON.parse(fs.readFileSync(safePath(backupDir, 'manifest.json'), 'utf8'));
  if (!Array.isArray(meta.manifest)) throw new Error('Manifesto inválido');
  const seen = new Set();
  for (const item of meta.manifest) {
    if (!item || typeof item.path !== 'string' || !/^[0-9a-f]{64}$/i.test(item.sha256 || '') || seen.has(item.path.toLowerCase())) throw new Error('Entrada inválida no manifesto');
    seen.add(item.path.toLowerCase());
    safePath(backupDir, 'files/' + item.path);
    if (item.path.split('/').some(x => EXCLUDE.has(x.toLowerCase()))) throw new Error('Arquivo protegido no manifesto');
    if (isSensitiveFile(path.basename(item.path)) && !item.redacted) throw new Error('Arquivo sensível no manifesto');
  }
  return meta.manifest;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export function sanitizeEnvContent(raw) {
  return raw
    .split('\n')
    .map(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return line;
      const idx = line.indexOf('=');
      const key = line.slice(0, idx).trim();
      if (SECRET_KEY_RE.test(key)) {
        return `${key}=[REDACTED]`;
      }
      return line;
    })
    .join('\n');
}

export function createBackup({ rootDir = process.cwd(), label = 'checkpoint' } = {}) {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(label)) throw new Error('Rótulo de backup inválido');
  rootDir = fs.realpathSync(rootDir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = safePath(rootDir, `backups/${stamp}_${label}_${crypto.randomBytes(4).toString('hex')}`);
  const filesDir = path.join(backupDir, 'files');
  fs.mkdirSync(filesDir, { recursive: true });

  const manifest = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (EXCLUDE.has(entry.name.toLowerCase()) || entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        walk(full);
      } else {
        if (isSensitiveFile(entry.name) && entry.name !== '.env' && !entry.name.startsWith('.env.local')) continue;
        const dest = safePath(filesDir, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        if (entry.name === '.env' || entry.name.startsWith('.env.local')) {
          const sanitized = sanitizeEnvContent(fs.readFileSync(full, 'utf-8'));
          fs.writeFileSync(dest, sanitized, 'utf-8');
          manifest.push({ path: rel, sha256: crypto.createHash('sha256').update(sanitized).digest('hex'), redacted: true });
        } else {
          fs.copyFileSync(full, dest);
          manifest.push({ path: rel, sha256: sha256File(full), redacted: false });
        }
      }
    }
  };

  walk(rootDir);
  const meta = {
    createdAt: new Date().toISOString(),
    label,
    fileCount: manifest.length,
    manifest
  };
  fs.writeFileSync(path.join(backupDir, 'manifest.json'), JSON.stringify(meta, null, 2), 'utf-8');
  return { ok: true, backupDir, fileCount: manifest.length };
}

export function verifyBackupIntegrity(backupDir) {
  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, error: 'manifest.json não encontrado no backup.' };
  }
  let entries;
  try { entries = manifestEntries(backupDir); } catch (err) { return { ok: false, error: err.message }; }
  const corrupted = [];
  const missing = [];
  for (const item of entries) {
    const f = safePath(backupDir, 'files/' + item.path);
    if (!fs.existsSync(f)) {
      missing.push(item.path);
    } else if (sha256File(f) !== item.sha256) {
      corrupted.push(item.path);
    }
  }
  return {
    ok: missing.length === 0 && corrupted.length === 0,
    checkedFiles: entries.length,
    missing,
    corrupted
  };
}

export function compareWithBackup({ rootDir = process.cwd(), backupDir }) {
  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('manifest.json não encontrado.');
  const entries = manifestEntries(backupDir);
  const modified = [];
  const deleted = [];
  for (const item of entries) {
    if (item.redacted) continue;
    const liveFile = safePath(rootDir, item.path);
    if (!fs.existsSync(liveFile)) deleted.push(item.path);
    else if (sha256File(liveFile) !== item.sha256) modified.push(item.path);
  }
  return { modified, deleted, totalCompared: entries.length };
}

export function rollbackFromBackup({ rootDir = process.cwd(), backupDir, confirm = false } = {}) {
  if (!confirm) {
    return { ok: false, requiresAuthorization: true, reason: 'Rollback exige confirm=true para proteger arquivos atuais.' };
  }
  const integrity = verifyBackupIntegrity(backupDir);
  if (!integrity.ok) {
    return { ok: false, reason: 'Backup falhou na verificação de integridade.', integrity };
  }
  // Validate all targets before writing any file.
  let entries;
  try { entries = manifestEntries(backupDir); for (const item of entries) if (!item.redacted) safePath(rootDir, item.path); } catch (err) { return { ok: false, reason: err.message }; }
  const preRollback = createBackup({ rootDir, label: 'pre-rollback' });
  let restored = 0;
  for (const item of entries) {
    if (item.redacted) continue; // Nunca sobrescreve .env com dados mascarados
    const src = safePath(backupDir, 'files/' + item.path);
    const dst = safePath(rootDir, item.path);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    restored++;
  }
  return { ok: true, restoredFiles: restored, preRollbackBackup: preRollback.backupDir };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('backup.mjs')) {
  const res = createBackup({ rootDir: process.argv[2] || process.cwd(), label: 'cli' });
  console.log(JSON.stringify(res, null, 2));
}
