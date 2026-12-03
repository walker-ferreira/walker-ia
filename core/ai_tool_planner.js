/**
 * AI Tool Planner (Fase 8.1 — P2 Walker funcional)
 *
 * Em vez de depender so de palavras-chave, pede ao modelo de IA que
 * selecione as ferramentas, defina parametros e encadeie tarefas.
 * Usa generateJson (schema) do ai_connector. Fallback: tool_router por keyword.
 */
import { detectToolIntent } from './tool_router.js';

const AVAILABLE_TOOLS = [
  'tts', 'screenshot', 'click', 'move', 'type', 'model3d', 'image',
  'read_file', 'write_file', 'run_command'
];

export async function planTools(ai, message, opts = {}) {
  const schema = JSON.stringify({
    type: 'object',
    properties: {
      needsTools: { type: 'boolean' },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            tool: { type: 'string', enum: AVAILABLE_TOOLS },
            args: { type: 'object' },
            rationale: { type: 'string' }
          },
          required: ['tool', 'args']
        }
      },
      finalAnswer: { type: 'string' }
    },
    required: ['needsTools', 'steps']
  });

  const prompt = [
    `O usuario pediu: "${String(message).slice(0, 2000)}"`,
    `Ferramentas disponiveis: ${AVAILABLE_TOOLS.join(', ')}.`,
    'Decida se precisa usar ferramentas. Se sim, liste os passos em ordem (encadeie se necessario).',
    'Se nao precisar, retorne needsTools=false e steps=[].',
    'Responda APENAS JSON conforme o esquema.'
  ].join('\n');

  try {
    const r = await ai.generateJson({
      prompt,
      systemPrompt: 'Você é o planejador de ferramentas do WALKER IA. Selecione ferramentas reais e encadeie tarefas. Responda só JSON.',
      temperature: 0,
      mode: opts.mode || 'FAST',
      taskHint: 'planejamento de ferramentas por IA',
      schemaHint: schema
    });
    if (r.ok && r.data && Array.isArray(r.data.steps)) {
      return { source: 'ai', needsTools: !!r.data.needsTools, steps: r.data.steps, finalAnswer: r.data.finalAnswer || null };
    }
  } catch { /* cai no fallback */ }

  // Fallback determinístico por keyword
  const intent = detectToolIntent(message);
  if (intent) return { source: 'keyword', needsTools: true, steps: [{ tool: intent.tool, args: intent.args, rationale: 'fallback keyword' }], finalAnswer: null };
  return { source: 'keyword', needsTools: false, steps: [], finalAnswer: null };
}

export default { planTools };