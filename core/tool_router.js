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
  { tool: 'tts', re: /\b(fale|diga|pronuncie|leia em voz|narre|synth\w* speech)\b/i, extract: (m, msg) => ({ text: msg.replace(/^\s*(fale|diga|pronuncie|leia em voz|narre)\s*/i, '').trim() }) },
  { tool: 'screenshot', re: /\b(screenshot|captura de tela|capture screen|print screen)\b/i, extract: () => ({}) },
  { tool: 'click', re: /\b(clique|click|aperte)\s+(?:em|no|na)?\s*(\d+)\s*,\s*(\d+)/i, extract: m => ({ x: +m[2], y: +m[3] }) },
  { tool: 'move', re: /\b(mova|move|mover)\s+(?:mouse|para|até)\s*(\d+)\s*,\s*(\d+)/i, extract: m => ({ x: +m[2], y: +m[3] }) },
  { tool: 'type', re: /\b(digite|escreva|type)\s+(.+)/i, extract: m => ({ text: m[2].trim() }) },
  { tool: 'model3d', re: /\b(modelo\s*3d|model\s*3d|crie.*(obj|gltf|malha)|generate.*3d)\b/i, extract: (m, msg) => {
    const shape = (msg.match(/\b(cube|sphere|pyramid|dragon[_\s]?egg|ovo|esfera|cubo|piramide)\b/i) || [])[1] || 'cube';
    return { shape: shape.toLowerCase().replace(/\s/g, '_') };
  } },
  { tool: 'image', re: /\b(ger[eé]e?.*imagem|generate.*image|crie.*imagem|imagem de)\b/i, extract: (m, msg) => ({ prompt: msg.replace(/.*\b(imagem|image)\b\s*(de)?\s*/i, '').trim() }) },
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