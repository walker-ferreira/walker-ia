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
  // FASE 8.1: ffmpeg via imageio_ffmpeg (binario oficial bundled) ou PATH
  let ffmpeg = has('ffmpeg', ['-version']);
  let ffmpegPath = ffmpeg ? 'ffmpeg' : null;
  if (!ffmpeg) {
    try {
      const out = execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf-8', timeout: 6000 }).trim();
      if (out && fs.existsSync(out)) { ffmpeg = true; ffmpegPath = out; }
    } catch {}
  }
  // FASE 8.1: vosk (STT offline pt-BR)
  let vosk = false;
  try { execFileSync('python', ['-c', 'import vosk'], { stdio: 'ignore', timeout: 6000 }); vosk = true; } catch {}
  return {
    python: !!python,
    pillow,
    ffmpeg,
    ffmpegPath,
    vosk,
    blender: has('blender', ['--version'])
  };
}

/** Processamento de video real via ffmpeg (imageio_ffmpeg ou PATH). */
export function processVideo(op, input, output, extra = {}) {
  const tools = detectCreativeTools();
  if (!tools.ffmpeg) return { ok: false, reason: 'ffmpeg nao encontrado (PATH nem imageio_ffmpeg).', op };
  const out = output || path.join(ASSET_DIR(), `${crypto.randomUUID()}.${extra.format || 'mp4'}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  let args;
  switch (op) {
    case 'convert': args = ['-i', input, out]; break;
    case 'extract_audio': args = ['-i', input, '-vn', out]; break;
    case 'resize': args = ['-i', input, '-vf', `scale=${extra.w || 1280}:${extra.h || 720}`, out]; break;
    default: return { ok: false, reason: `op de video desconhecida: ${op}`, op };
  }
  try {
    execFileSync(tools.ffmpegPath, ['-y', ...args], { stdio: 'ignore', timeout: extra.timeoutMs || 120000 });
    const bytes = fs.existsSync(out) ? fs.statSync(out).size : 0;
    return { ok: true, op, out, bytes, ffmpeg: tools.ffmpegPath };
  } catch (err) {
    return { ok: false, reason: err.message, op };
  }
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

// ── Geração 3D procedural (OBJ real, sem Blender) ──────────────────────────
/**
 * Gera um modelo 3D procedural exportável (.obj) — texto puro, compatível com
 * Blender/Unity/Godot/Roblox. Diferente de geração por IA: é procedural.
 * shapes: 'cube' | 'sphere' | 'pyramid' | 'dragon_egg'
 */
export function generate3DModel(shape = 'cube', out) {
  const target = out || path.join(ASSET_DIR(), `${crypto.randomUUID()}.obj`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  let verts = [], faces = [];
  const addQuad = (a, b, c, d) => { const i = verts.length / 3; verts.push(...a, ...b, ...c, ...d); faces.push([i+1,i+2,i+3],[i+1,i+3,i+4]); };
  if (shape === 'cube') {
    const s = 1;
    const p = [[-s,-s,-s],[s,-s,-s],[s,s,-s],[-s,s,-s],[-s,-s,s],[s,-s,s],[s,s,s],[-s,s,s]];
    addQuad(p[0],p[1],p[2],p[3]); addQuad(p[5],p[4],p[7],p[6]);
    addQuad(p[4],p[0],p[3],p[7]); addQuad(p[1],p[5],p[6],p[2]);
    addQuad(p[4],p[5],p[1],p[0]); addQuad(p[3],p[2],p[6],p[7]);
  } else if (shape === 'pyramid') {
    const b = 1, h = 1.5;
    const p = [[-b,-b,-b],[b,-b,-b],[b,-b,b],[-b,-b,b],[0,h,0]];
    const base = verts.length/3; verts.push(...p[0],...p[1],...p[2],...p[3]); faces.push([base+1,base+2,base+3],[base+1,base+3,base+4]);
    for (let i=0;i<4;i++){ const a=p[i], c=p[(i+1)%4], t=p[4]; const idx=verts.length/3; verts.push(...a,...c,...t); faces.push([idx+1,idx+2,idx+3]); }
  } else if (shape === 'sphere') {
    const seg=12, ring=8, r=1;
    for (let i=0;i<=ring;i++){ const th=Math.PI*i/ring; for(let j=0;j<=seg;j++){ const ph=2*Math.PI*j/seg; verts.push(r*Math.sin(th)*Math.cos(ph), r*Math.cos(th), r*Math.sin(th)*Math.sin(ph)); } }
    for (let i=0;i<ring;i++) for(let j=0;j<seg;j++){ const a=i*(seg+1)+j+1, b=a+seg+1; faces.push([a,b,a+1],[a+1,b,b+1]); }
  } else if (shape === 'dragon_egg') {
    // esfera alongada (ovo)
    const seg=12, ring=10;
    for (let i=0;i<=ring;i++){ const th=Math.PI*i/ring; for(let j=0;j<=seg;j++){ const ph=2*Math.PI*j/seg; const ry=1.4*Math.cos(th); const rr=0.8*Math.sin(th); verts.push(rr*Math.cos(ph), ry, rr*Math.sin(ph)); } }
    for (let i=0;i<ring;i++) for(let j=0;j<seg;j++){ const a=i*(seg+1)+j+1, b=a+seg+1; faces.push([a,b,a+1],[a+1,b,b+1]); }
  } else {
    return { ok: false, reason: `shape desconhecido: ${shape}` };
  }
  const obj = `# WALKER Creative Studio — procedural ${shape}\n` +
    verts.reduce((acc, v, i) => (i % 3 === 0 ? acc + `v ${v} ` : acc + v + (i%3===2?'\n':'')), '') +
    faces.map(f => `f ${f.join(' ')}`).join('\n') + '\n';
  fs.writeFileSync(target, obj, 'utf-8');
  auditLogger.log('CREATIVE_3D', 'generate', 'info', { shape, out: target, verts: verts.length/3, faces: faces.length });
  return { ok: true, out: target, format: 'obj', vertices: verts.length/3, faces: faces.length, method: 'procedural' };
}

export default { detectCreativeTools, processImage, generateImage, generate3DModel, AssetManager };