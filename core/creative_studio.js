/**
 * Creative AI Studio (Fase 5.2)
 *
 * Pipeline modular de criação/processamento de conteúdo.
 * Detecta ferramentas REAIS (Pillow/Python, ffmpeg, blender) e só marca
 * capacidade como "available" quando a ferramenta está instalada.
 * Integra geração de imagens via aiConnector (provedores reais) quando disponível.
 * Asset Manager: biblioteca com categorias, busca, metadados, histórico,
 * importação/exportação e licenças.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolveWorkspaceRoot } from './workspace.js';
import { auditLogger } from './audit_logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ASSET_DIR = () => path.join(resolveWorkspaceRoot(), 'data', 'assets');
const INDEX_FILE = () => path.join(ASSET_DIR(), 'index.json');

export function detectCreativeTools() {
  const has = (cmd, args) => {
    try { execFileSync(cmd, args, { stdio: 'ignore', timeout: 4000 }); return true; } catch { return false; }
  };
  const python = has('python', ['-c', 'import PIL']) || has('python', ['--version']);
  let pillow = false;
  try { execFileSync('python', ['-c', 'import PIL'], { stdio: 'ignore', timeout: 4000 }); pillow = true; } catch {}
  return {
    python: !!python,
    pillow,
    ffmpeg: has('ffmpeg', ['-version']),
    blender: has('blender', ['--version'])
  };
}

/** Operações de imagem reais via Pillow. Retorna { ok, ... } ou { ok:false, reason }. */
export function processImage(op, input, output, extra = {}) {
  const tools = detectCreativeTools();
  if (!tools.pillow) return { ok: false, reason: 'Pillow não instalado (pip install Pillow).', op };
  const py = path.join(REPO_ROOT, 'tools', 'creative_image.py');
  if (!fs.existsSync(py)) return { ok: false, reason: 'creative_image.py ausente.', op };
  const out = output || path.join(ASSET_DIR(), `${crypto.randomUUID()}.png`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let args;
  switch (op) {
    case 'gradient': args = [py, 'gradient', out, String(extra.w || 512), String(extra.h || 512), extra.c1 || '#7c3aed', extra.c2 || '#2563eb']; break;
    case 'pbr_texture': args = [py, 'pbr_texture', out, String(extra.size || 256), String(extra.seed || 7)]; break;
    case 'resize': args = [py, 'resize', input, out, String(extra.w || 256), String(extra.h || 256)]; break;
    case 'convert': args = [py, 'convert', input, out, extra.format || 'png']; break;
    case 'remove_bg': args = [py, 'remove_bg', input, out, String(extra.tol || 30)]; break;
    case 'icon': args = [py, 'icon', input, out, String(extra.size || 256)]; break;
    default: return { ok: false, reason: `op desconhecida: ${op}`, op };
  }
  try {
    const stdout = execFileSync('python', args, { timeout: 30000, encoding: 'utf-8' });
    const res = JSON.parse(stdout.trim());
    return { ...res, out };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200), op };
  }
}

/** Geração de imagem por IA (provedor real). Requer aiConnector com suporte. */
export async function generateImage(prompt, opts = {}) {
  try {
    const { aiConnector } = await import('../connectors/ai_connector.js');
    if (typeof aiConnector.generateImage !== 'function') {
      return { ok: false, reason: 'aiConnector.generateImage não disponível neste provedor.' };
    }
    const out = opts.out || path.join(ASSET_DIR(), `${crypto.randomUUID()}.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const res = await aiConnector.generateImage({ prompt, out, size: opts.size || '1024x1024' });
    return { ok: true, out, raw: res };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  }
}

// ── Asset Manager ──────────────────────────────────────────────────────────
export class AssetManager {
  constructor() { this.dir = ASSET_DIR(); this._load(); }

  _load() {
    try { this.index = JSON.parse(fs.readFileSync(INDEX_FILE(), 'utf-8')); }
    catch { this.index = { assets: [] }; }
  }

  _save() {
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(INDEX_FILE(), JSON.stringify(this.index, null, 2), 'utf-8');
  }

  register({ path: filePath, category = 'geral', license = 'proprietario', tags = [] }) {
    if (!fs.existsSync(filePath)) throw new Error(`Arquivo não existe: ${filePath}`);
    const stat = fs.statSync(filePath);
    const id = crypto.createHash('sha256').update(filePath + stat.size).digest('hex').slice(0, 16);
    const entry = {
      id, name: path.basename(filePath), category, license, tags,
      ext: path.extname(filePath).toLowerCase(), bytes: stat.size,
      addedAt: new Date().toISOString()
    };
    this.index.assets = this.index.assets.filter(a => a.id !== id);
    this.index.assets.push(entry);
    this._save();
    auditLogger.log('ASSET_MGR', 'register', 'info', { id, category });
    return entry;
  }

  list({ category, query } = {}) {
    let out = this.index.assets;
    if (category) out = out.filter(a => a.category === category);
    if (query) {
      const q = query.toLowerCase();
      out = out.filter(a => a.name.toLowerCase().includes(q) || a.tags.some(t => t.toLowerCase().includes(q)));
    }
    return out;
  }

  remove(id) {
    this.index.assets = this.index.assets.filter(a => a.id !== id);
    this._save();
    return { ok: true, id };
  }

  export(outFile) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(this.index, null, 2), 'utf-8');
    return { ok: true, out: outFile, count: this.index.assets.length };
  }

  import(inFile) {
    const data = JSON.parse(fs.readFileSync(inFile, 'utf-8'));
    const incoming = data.assets || data;
    this.index.assets = this.index.assets.concat(incoming);
    this._save();
    return { ok: true, imported: incoming.length };
  }
}

export default { detectCreativeTools, processImage, generateImage, AssetManager };