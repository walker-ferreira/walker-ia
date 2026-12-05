/**
 * Walker Intelligence Core — Tool Executor (Fase 8.1)
 *
 * Executa TODAS as ferramentas: ToolRegistry (arquivos, git, github, terminal)
 * + ferramentas criativas (TTS, screenshot, computer use, 3D, imagem).
 * Respeita emergency stop do Computer Use.
 */
import path from 'node:path';
import fs from 'node:fs';
import { ToolRegistry } from './tool_registry.js';
import { synthesizeSpeech } from './multimodal.js';
import { generate3DModel } from './creative_studio.js';
import { generateImage } from './creative_studio.js';
import { computerUse, isEmergencyActive } from './computer_use.js';
import { resolveWorkspaceRoot } from './workspace.js';

const CREATIVE_TOOLS = new Set(['tts', 'screenshot', 'click', 'move', 'type', 'model3d', 'image']);

function outPath(name, workspaceRoot) {
  const dir = path.join(workspaceRoot, 'generated');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

export async function executeTool(intent, workspaceRoot) {
  if (!intent || !intent.tool) return { ok: false, error: 'intent inválido' };
  const { tool, args = {} } = intent;
  
  const resolvedRoot = resolveWorkspaceRoot(workspaceRoot);
  if (CREATIVE_TOOLS.has(tool)) {
    try {
      switch (tool) {
        case 'tts': {
          if (!args.text) return { ok: false, error: 'texto ausente' };
          const out = outPath(`tts_${Date.now()}.wav`, resolvedRoot);
          const r = synthesizeSpeech(args.text, out);
          return { ok: true, tool, out, bytes: r.bytes, durationSec: r.durationSec };
        }
        case 'screenshot': {
          if (isEmergencyActive()) return { ok: false, error: 'emergency stop ativo' };
          const out = outPath(`screenshot_${Date.now()}.png`, resolvedRoot);
          const r = computerUse.screenshot(out);
          return { ok: true, tool, out, ...r };
        }
        case 'click': {
          if (isEmergencyActive()) return { ok: false, error: 'emergency stop ativo' };
          const r = computerUse.click(args.x, args.y);
          return { ok: true, tool, ...r };
        }
        case 'move': {
          if (isEmergencyActive()) return { ok: false, error: 'emergency stop ativo' };
          const r = computerUse.move(args.x, args.y);
          return { ok: true, tool, ...r };
        }
        case 'type': {
          if (isEmergencyActive()) return { ok: false, error: 'emergency stop ativo' };
          const r = computerUse.type(args.text);
          return { ok: true, tool, ...r };
        }
        case 'model3d': {
          const SHAPE_MAP = { esfera: 'sphere', sphere: 'sphere', cubo: 'cube', cube: 'cube', piramide: 'pyramid', pyramid: 'pyramid', ovo: 'dragon_egg', dragon_egg: 'dragon_egg', egg: 'dragon_egg' };
          const shape = SHAPE_MAP[String(args.shape || 'cube').toLowerCase()] || 'cube';
          const out = outPath(`model_${shape}_${Date.now()}.obj`, resolvedRoot);
          const r = generate3DModel(shape, out);
          return { ok: true, tool, out, ...r };
        }
        case 'image': {
          if (!args.prompt) return { ok: false, error: 'prompt ausente' };
          const r = await generateImage(args.prompt, {});
          return { ok: true, tool, ...r };
        }
        default:
          return { ok: false, error: `ferramenta criativa desconhecida: ${tool}` };
      }
    } catch (err) {
      return { ok: false, tool, error: err.message };
    }
  }

  // File/Git/GitHub/Terminal tools via ToolRegistry
  const toolRegistry = new ToolRegistry(resolvedRoot);
  if (typeof toolRegistry.tools[tool] === 'undefined') {
    return { ok: false, error: `ferramenta desconhecida: ${tool}` };
  }

  try {
    const result = await toolRegistry.execute(tool, args);
    return { ok: true, tool, ...result };
  } catch (err) {
    return { ok: false, tool, error: err.message };
  }
}

export default { executeTool };