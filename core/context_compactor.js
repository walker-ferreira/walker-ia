/**
 * Context Compactor (Fase 6.6) — otimização de tokens.
 *
 * Compacta contexto extenso antes de enviar à IA, preservando o essencial:
 *  - Mantém início/fim, remove meio redundante.
 *  - Deduplica linhas repetidas.
 *  - Trunca blocos muito longos com marcador.
 * Reduz tokens sem perder informação crítica.
 */

export function compactText(text, { maxChars = 12000, keepHead = 0.25, keepTail = 0.25 } = {}) {
  const s = String(text || '');
  if (s.length <= maxChars) return s;
  const head = Math.floor(maxChars * keepHead);
  const tail = Math.floor(maxChars * keepTail);
  const mid = s.slice(head, s.length - tail);
  // deduplica linhas do meio
  const seen = new Set();
  const midLines = mid.split('\n').filter(l => {
    const k = l.trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const removed = s.length - head - tail;
  return s.slice(0, head) + `\n... [${removed} chars compactados, ${midLines.length} linhas únicas mantidas] ...\n` + midLines.join('\n').slice(0, Math.max(0, maxChars - head - tail)) + s.slice(s.length - tail);
}

/** Compacta um array de arquivos { path, content } para orçamento de chars. */
export function compactFiles(files, { maxChars = 12000 } = {}) {
  const budget = Math.max(1000, Math.floor(maxChars / Math.max(1, files.length)));
  return files.map(f => ({ path: f.path, content: compactText(f.content, { maxChars: budget }) }));
}

export default { compactText, compactFiles };