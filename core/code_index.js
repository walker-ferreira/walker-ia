/**
 * Code Index — Indexação semântica leve e busca contextual (Fase 5.5).
 *
 * Indexa arquivos do projeto por tokens (TF-IDF simplificado) para busca
 * contextual sem depender de embeddings pesados/RAG externo. Leve, compatível
 * com o hardware (Nitro V15, 8GB RAM). Ideal para localizar código relevante
 * antes de gerar/modificar.
 */
import fs from 'node:fs';
import path from 'node:path';

const STOPWORDS = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'is', 'it', 'this', 'that', 'com', 'de', 'do', 'da', 'em', 'um', 'uma', 'que', 'os', 'as', 'um']);

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9_]+/g) || [])
    .filter(t => t.length > 2 && !STOPWORDS.has(t));
}

export class CodeIndex {
  constructor() {
    this.docs = []; // { path, tokens: Map<token,count>, length }
    this.df = new Map(); // document frequency por token
  }

  /** Indexa um mapa de { path: content }. */
  build(files) {
    this.docs = [];
    this.df = new Map();
    for (const [p, content] of Object.entries(files)) {
      const tokens = tokenize(content);
      const tf = new Map();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
      this.docs.push({ path: p, tf, length: tokens.length || 1 });
    }
    return this.size();
  }

  /** Busca contextual por query. Retorna top-N paths por relevância TF-IDF. */
  search(query, topN = 5) {
    const qTokens = tokenize(query);
    if (qTokens.length === 0 || this.docs.length === 0) return [];
    const N = this.docs.length;
    const scored = this.docs.map(doc => {
      let score = 0;
      for (const t of qTokens) {
        const tf = doc.tf.get(t) || 0;
        if (tf === 0) continue;
        const idf = Math.log((N + 1) / ((this.df.get(t) || 0) + 1)) + 1;
        score += (tf / doc.length) * idf;
      }
      return { path: doc.path, score: +score.toFixed(6) };
    }).filter(s => s.score > 0);
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topN);
  }

  size() { return this.docs.length; }
}

/** Indexa um diretório (recursivo) respeitando extensões de código. */
export function buildIndexFromDir(root, exts = ['.js', '.ts', '.luau', '.lua', '.py', '.json', '.md', '.html', '.css']) {
  const files = {};
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === '.git' || e.name === 'data' || e.name === 'backups') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (exts.includes(path.extname(e.name).toLowerCase())) {
        try { files[path.relative(root, full).replace(/\\/g, '/')] = fs.readFileSync(full, 'utf-8'); } catch {}
      }
    }
  };
  walk(root);
  const idx = new CodeIndex();
  idx.build(files);
  return idx;
}

export default { CodeIndex, buildIndexFromDir };