/**
 * Walker Intelligence Core — Tool Router (Fase 8.0)
 *
 * Detecta intenção de ferramenta em linguagem natural (pt-BR) e
 * roteia para o executor real. Todas as ferramentas do Studio ficam
 * acessíveis via chat, não só via endpoints.
 *
 * Retorna { tool, args, confidence } ou null se não for comando de ferramenta.
 */

const INTENTS = [
  // Creative tools
  { tool: 'tts', re: /\b(fale|diga|pronuncie|leia em voz|narre|synth\w* speech)\b/i, extract: (m, msg) => ({ text: msg.replace(/^\s*(fale|diga|pronuncie|leia em voz|narre)\s*/i, '').trim() }) },
  { tool: 'screenshot', re: /\b(screenshot|captura de tela|capture screen|print screen)\b/i, extract: () => ({}) },
  { tool: 'click', re: /\b(clique|click|aperte)\s+(?:em|no|na)?\s*(\d+)\s*,\s*(\d+)/i, extract: m => ({ x: +m[2], y: +m[3] }) },
  { tool: 'move', re: /\b(mova|move|mover)\s+(?:mouse|para|até)\s*(\d+)\s*,\s*(\d+)/i, extract: m => ({ x: +m[2], y: +m[3] }) },
  { tool: 'type', re: /\b(digite|type)\s+(.+)/i, extract: m => ({ text: m[2].trim() }) },
  { tool: 'model3d', re: /\b(modelo\s*3d|model\s*3d|crie.*(obj|gltf|malha)|generate.*3d)\b/i, extract: (m, msg) => {
    const shape = (msg.match(/\b(cube|sphere|pyramid|dragon[_\s]?egg|ovo|esfera|cubo|piramide)\b/i) || [])[1] || 'cube';
    return { shape: shape.toLowerCase().replace(/\s/g, '_') };
  } },
  { tool: 'image', re: /\b(ger[eé]e?.*imagem|generate.*image|crie.*imagem|imagem de)\b/i, extract: (m, msg) => ({ prompt: msg.replace(/.*\b(imagem|image)\b\s*(de)?\s*/i, '').trim() }) },

  // File operations
  { tool: 'write_file', re: /\b(cri(e|ar|eum|ar)\s+(?:um\s+)?arquivo|escrev(a|er|a)\s+(?:em|no|num)?\s*arquivo|salve|salvar\s+(?:como\s+)?arquivo|create\s+file|write\s+file)\b/i, extract: (m, msg) => {
    const fileMatch = msg.match(/(?:arquivo|file)\s+([^\s]+\.[a-zA-Z0-9]+)/i);
    // Múltiplos padrões para extrair conteúdo
    const contentPatterns = [
      /(?:com\s+(?:o\s+)?conte[uú]do|content)\s+["']?([^"']+)["']?/i,
      /(?:a\s+(?:fun[cç][aã]o|c[oó]digo|conte[uú]do)|o\s+(?:c[oó]digo|conte[uú]do))\s*[:=]\s*["']?([^"']+)["']?/i,
      /[:\u003D]\s*["']?([^"']+)["']?\s*$/,  // conteúdo após : ou = no final
      /\b(com|que)\s+(.+)$/i  // fallback: tudo após "com" ou "que" no final
    ];
    let content = '';
    for (const pattern of contentPatterns) {
      const match = msg.match(pattern);
      if (match && match[1]) {
        content = match[1].trim();
        break;
      }
    }
    const path = fileMatch ? fileMatch[1] : 'output.txt';
    return { path, content };
  } },
  { tool: 'read_file', re: /\b(leia|ler|mostre|veja|read\s+file|show\s+file)\s+(?:o\s+)?arquivo/i, extract: (m, msg) => {
    const fileMatch = msg.match(/(?:arquivo|file)\s+([^\s]+\.[a-zA-Z0-9]+)/i);
    const path = fileMatch ? fileMatch[1] : '';
    return { path };
  } },
  { tool: 'list_directory', re: /\b(list(e|ar|ar|e)\s+(?:arquivos|pastas|diret[oó]rios|files|folders|directory)|mostre\s+(?:arquivos|pastas|o\s+workspace)|ls\b)/i, extract: (m, msg) => {
    const pathMatch = msg.match(/(?:em|no|na|pasta|folder|directory)\s+([^\s]+)/i);
    const path = pathMatch ? pathMatch[1] : '.';
    return { path };
  } },
  { tool: 'search_code', re: /\b(busc(a|ar|ar|e)|procur(e|ar|ar|e)|search|grep|encontre)\s+(?:por\s+)?["']?([^"']+)["']?/i, extract: (m, msg) => {
    const query = m[3] || m[2] || '';
    return { query };
  } },
];

export function detectToolIntent(message) {
  if (!message || typeof message !== 'string') return null;
  for (const intent of INTENTS) {
    const m = message.match(intent.re);
    if (m) {
      const args = intent.extract(m, message);
      return { tool: intent.tool, args, confidence: 0.9 };
    }
  }
  return null;
}

export default { detectToolIntent };