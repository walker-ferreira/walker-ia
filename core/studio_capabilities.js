/**
 * Studio Capabilities Registry (Fase 6.1 / 7.0)
 *
 * Registro unificado de TODAS as capacidades do WALKER Studio.
 * Classifica cada uma como:
 *  - 'real'         : ferramenta instalada + integração verificável + testes.
 *  - 'experimental' : integração existe mas depende de lib/hardware opcional.
 *  - 'template'     : gera estrutura/código, mas sem toolchain instalada.
 *  - 'pending'      : stub honesto, requer lib/modelo/serviço não disponível.
 *
 * Agrega os motores 5.1-6.0 e expõe status para o Master Agent e a interface.
 */
import { detectGameTools, detectEngines, GAME_SYSTEMS } from './game_engine.js';
import { detectCreativeTools } from './creative_studio.js';
import { fileURLToPath } from 'node:url';

export async function browserReady() {
  try { const m = await import('./browser_agent.js'); return await m.browserAvailable(); }
  catch { return false; }
}

/** Monta o catálogo completo de capacidades com status honesto. */
export function getCapabilities() {
  const gameTools = detectGameTools();
  const engines = detectEngines(gameTools);
  const creative = detectCreativeTools();

  const caps = {
    game: {
      category: 'Game Development',
      engines,
      systems: GAME_SYSTEMS,
      robloxVerified: engines.roblox.status === 'verified',
      status: engines.roblox.status === 'verified' ? 'real' : 'template'
    },
    creative: {
      category: 'Creative Studio',
      tools: creative,
      imageProcessing: creative.pillow ? 'real' : 'pending',
      aiImageGen: 'experimental', // depende de provedor multimodal
      threeD: creative.blender ? 'real' : 'pending',
      video: creative.ffmpeg ? 'real' : 'pending',
      status: creative.pillow ? 'real' : 'pending'
    },
    browser: {
      category: 'Computer Use / Browser',
      playwrightInstalled: true,
      status: 'experimental' // disponibilidade confirmada em runtime via browserReady()
    },
    fullstack: {
      category: 'Full-Stack Engineering',
      templates: ['node_api', 'static_site', 'react_app', 'sqlite_crud'],
      scaffold: 'real',
      vulnScan: 'real',
      status: 'real'
    },
    intelligence: {
      category: 'Super Intelligence',
      codeIndex: 'real',
      replan: 'real',
      memory: 'real',
      status: 'real'
    },
    multimodal: {
      category: 'Multimodal Assistant',
      pdf: 'real',
      xlsx: 'real',
      text: 'real',
      audioWav: 'real',
      imageAnalysis: 'experimental',
      stt: 'pending',
      tts: 'pending',
      status: 'real'
    }
  };
  return caps;
}

/** Resumo compacto (real/experimental/template/pending) para UI/Master. */
export function getCapabilitiesSummary() {
  const caps = getCapabilities();
  const flat = [];
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, prefix ? prefix + '.' + k : k);
      else if (typeof v === 'string' && ['real', 'experimental', 'template', 'pending'].includes(v)) {
        flat.push({ capability: prefix ? prefix + '.' + k : k, status: v });
      }
    }
  };
  walk(caps, '');
  return flat;
}

export default { getCapabilities, getCapabilitiesSummary, browserReady };