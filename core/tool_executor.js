/**
 * Walker Intelligence Core — Tool Executor (Fase 8.1)
 *
 * Executa TODAS as ferramentas: ToolRegistry (arquivos, git, github, terminal)
 * + ferramentas criativas (TTS, screenshot, computer use, 3D, imagem).
 * Respeita emergency stop do Computer Use.
 * 
 * Melhorias:
 * - Recuperação inteligente quando ferramentas falham
 * - Sugestões de fallback baseadas no tipo de erro
 * - Sanitização de argumentos sensíveis no resultado
 * - Tentativa automática de descoberta de caminho correto
 * - CONTRATO DE EVIDÊNCIAS: toda execução registra detalhes completos
 */
import path from 'node:path';
import fs from 'node:fs';
import { ToolRegistry } from './tool_registry.js';
import { synthesizeSpeech } from './multimodal.js';
import { generate3DModel, AssetManager } from './creative_studio.js';
import { generateImage } from './creative_studio.js';
import { computerUse, isEmergencyActive } from './computer_use.js';
import { resolveWorkspaceRoot } from './workspace.js';
import { discoverProjectStructure, findFilesByPattern } from './project_detector.js';

const CREATIVE_TOOLS = new Set(ToolRegistry.getToolCatalog().creative);

function outPath(name, workspaceRoot) {
  const dir = path.join(workspaceRoot, 'generated');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, name);
}

function sanitizeArgs(args) {
  if (!args || typeof args !== 'object') return {};
  const sanitized = {};
  const sensitiveKeys = ['token', 'password', 'secret', 'key', 'auth', 'credential', 'api_key', 'apikey'];
  for (const [k, v] of Object.entries(args)) {
    if (sensitiveKeys.some(s => k.toLowerCase().includes(s))) {
      sanitized[k] = '***REDACTED***';
    } else if (typeof v === 'string' && v.length > 200) {
      sanitized[k] = v.slice(0, 200) + '...';
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
}

function createEvidence(tool, args, startTime, startMs, result, ok, error = null, verificationStatus = 'verified', affectedFiles = []) {
  const endTime = new Date().toISOString();
  const durationMs = Date.now() - startMs;
  return {
    executionId: `exec_${startMs}_${Math.random().toString(36).slice(2, 8)}`,
    tool,
    args: sanitizeArgs(args),
    startTime,
    endTime,
    durationMs,
    result: result ? (typeof result === 'object' ? JSON.parse(JSON.stringify(result)) : result) : null,
    exitCode: result?.exitCode ?? null,
    affectedFiles,
    verificationStatus,
    failureReason: error,
    ok
  };
}

function generateRecoverySuggestions(tool, error, workspaceRoot) {
  const suggestions = [];
  const errorStr = String(error || '').toLowerCase();
  
  if (errorStr.includes('não encontrado') || errorStr.includes('not found') || errorStr.includes('no such file')) {
    suggestions.push({
      tool: 'find_files',
      args: { pattern: '**/*' },
      rationale: 'Localizar arquivos existentes antes de tentar caminho específico'
    });
    suggestions.push({
      tool: 'list_directory',
      args: { path: '.' },
      rationale: 'Listar estrutura do diretório raiz para entender layout'
    });
    suggestions.push({
      tool: 'file_exists',
      args: { path: '<path-from-error-context>' },
      rationale: 'Verificar existência antes de ler/editar'
    });
  } else if (errorStr.includes('permissão') || errorStr.includes('permission') || errorStr.includes('autorizada') || errorStr.includes('not authorized')) {
    suggestions.push({
      tool: 'git_status',
      args: {},
      rationale: 'Verificar estado do git para entender mudanças permitidas'
    });
  } else if (errorStr.includes('oldstring não encontrado') || errorStr.includes('oldstring occurs') || errorStr.includes('oldstring occur')) {
    suggestions.push({
      tool: 'read_file',
      args: { path: '<current-file-from-error>' },
      rationale: 'Ler arquivo primeiro para obter conteúdo exato antes de editar'
    });
  } else if (errorStr.includes('timeout') || errorStr.includes('timed out')) {
    suggestions.push({
      tool: 'run_command',
      args: { command: 'echo "teste de conectividade"', timeoutMs: 5000 },
      rationale: 'Testar se comandos básicos funcionam'
    });
  }
  
  return suggestions;
}

export async function executeTool(intent, workspaceRoot, options = {}) {
  if (!intent || !intent.tool) return { ok: false, error: 'intent inválido' };
  const { tool, args = {} } = intent;
  
  const resolvedRoot = resolveWorkspaceRoot(workspaceRoot);
  const startMs = Date.now();
  const startTime = new Date().toISOString();
  
  if (CREATIVE_TOOLS.has(tool)) {
    try {
      let result;
      let affectedFiles = [];
      let verificationStatus = 'verified';
      
      switch (tool) {
        case 'tts': {
          if (!args.text) {
            return { ok: false, error: 'texto ausente', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'texto ausente', 'failed', []) };
          }
          const out = outPath(`tts_${Date.now()}.wav`, resolvedRoot);
          const r = synthesizeSpeech(args.text, out);
          if (r.ok) {
            const mgr = new AssetManager();
            mgr.register({ path: r.out, category: 'audio', license: 'ai_generated', tags: ['walker', 'tts'] });
            affectedFiles = [out];
            // Verify file exists
            if (!fs.existsSync(out)) verificationStatus = 'unverified';
          }
          result = { ok: true, tool, out, bytes: r.bytes, durationSec: r.durationSec };
          break;
        }
        case 'screenshot': {
          if (isEmergencyActive()) {
            return { ok: false, error: 'emergency stop ativo', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'emergency stop ativo', 'failed', []) };
          }
          const out = outPath(`screenshot_${Date.now()}.png`, resolvedRoot);
          const r = computerUse.screenshot(out);
          if (r.ok) {
            const mgr = new AssetManager();
            mgr.register({ path: r.out, category: 'imagem', license: 'captura', tags: ['walker', 'screenshot'] });
            affectedFiles = [out];
            if (!fs.existsSync(out)) verificationStatus = 'unverified';
          }
          result = { ok: true, tool, out, ...r };
          break;
        }
        case 'click': {
          if (isEmergencyActive()) {
            return { ok: false, error: 'emergency stop ativo', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'emergency stop ativo', 'failed', []) };
          }
          const r = computerUse.click(args.x, args.y);
          result = { ok: true, tool, ...r };
          break;
        }
        case 'move': {
          if (isEmergencyActive()) {
            return { ok: false, error: 'emergency stop ativo', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'emergency stop ativo', 'failed', []) };
          }
          const r = computerUse.move(args.x, args.y);
          result = { ok: true, tool, ...r };
          break;
        }
        case 'type': {
          if (isEmergencyActive()) {
            return { ok: false, error: 'emergency stop ativo', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'emergency stop ativo', 'failed', []) };
          }
          const r = computerUse.type(args.text);
          result = { ok: true, tool, ...r };
          break;
        }
        case 'model3d': {
          const SHAPE_MAP = { esfera: 'sphere', sphere: 'sphere', cubo: 'cube', cube: 'cube', piramide: 'pyramid', pyramid: 'pyramid', ovo: 'dragon_egg', dragon_egg: 'dragon_egg', egg: 'dragon_egg' };
          const shape = SHAPE_MAP[String(args.shape || 'cube').toLowerCase()] || 'cube';
          const out = outPath(`model_${shape}_${Date.now()}.obj`, resolvedRoot);
          const r = generate3DModel(shape, out);
          if (r.ok) {
            const mgr = new AssetManager();
            mgr.register({ path: r.out, category: 'modelo_3d', license: 'procedural', tags: ['walker', 'procedural', shape] });
            affectedFiles = [out];
            if (!fs.existsSync(out)) verificationStatus = 'unverified';
            result = { ok: true, tool, out, ...r };
          } else {
            result = { ok: false, tool, error: r.reason, shape, out };
          }
          break;
        }
        case 'image': {
          if (!args.prompt) {
            return { ok: false, error: 'prompt ausente', tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, 'prompt ausente', 'failed', []) };
          }
          const r = await generateImage(args.prompt, {});
          if (r.ok) {
            const mgr = new AssetManager();
            mgr.register({ path: r.out, category: 'imagem', license: 'ai_generated', tags: ['walker', 'ai_generated'] });
            affectedFiles = [r.out];
            if (r.out && !fs.existsSync(r.out)) verificationStatus = 'unverified';
            result = { ok: true, tool, ...r };
          } else {
            result = { ok: false, tool, error: r.reason };
          }
          break;
        }
        default:
          return { ok: false, error: `ferramenta criativa desconhecida: ${tool}`, tool, durationMs: Date.now() - startMs, evidence: createEvidence(tool, args, startTime, startMs, null, false, `ferramenta criativa desconhecida: ${tool}`, 'failed', []) };
      }
      
      const evidence = createEvidence(tool, args, startTime, startMs, result, result.ok, result.error, verificationStatus, affectedFiles);
      return { ...result, args: sanitizeArgs(args), durationMs: Date.now() - startMs, evidence };
    } catch (err) {
      const evidence = createEvidence(tool, args, startTime, startMs, null, false, err.message, 'failed', []);
      return { ok: false, tool, error: err.message, args: sanitizeArgs(args), durationMs: Date.now() - startMs, evidence, recovery: generateRecoverySuggestions(tool, err.message, resolvedRoot) };
    }
  }

  // File/Git/GitHub/Terminal tools via ToolRegistry
  const toolRegistry = new ToolRegistry(resolvedRoot);
  if (typeof toolRegistry.tools[tool] === 'undefined') {
    const evidence = createEvidence(tool, args, startTime, startMs, null, false, `ferramenta desconhecida: ${tool}`, 'failed', []);
    return { ok: false, error: `ferramenta desconhecida: ${tool}`, tool, durationMs: Date.now() - startMs, evidence };
  }

  try {
    const result = await toolRegistry.execute(tool, args);
    // ToolRegistry now returns evidence in result.evidence
    const evidence = result.evidence || createEvidence(tool, args, startTime, startMs, result.result, result.ok, result.error, 'verified', []);
    let finalResult = { ...result, tool, args: sanitizeArgs(args), durationMs: Date.now() - startMs, evidence };
    
    // Add recovery suggestions for failed operations
    if (!result.ok && result.error) {
      finalResult.recovery = generateRecoverySuggestions(tool, result.error, resolvedRoot);
      
      // Auto-recovery attempt for file not found
      if ((result.error.includes('não encontrado') || result.error.includes('not found')) && args.path) {
        try {
          const pattern = path.basename(args.path).replace(/\.[^.]+$/, '*');
          const findResult = await toolRegistry.execute('find_files', { pattern: `**/${pattern}`, path: path.dirname(args.path) || '.' });
          if (findResult.ok && findResult.result.files && findResult.result.files.length > 0) {
            finalResult.recovery = finalResult.recovery || [];
            finalResult.recovery.push({
              tool: 'read_file',
              args: { path: findResult.result.files[0] },
              rationale: `Arquivo similar encontrado: ${findResult.result.files[0]}`
            });
          }
        } catch {}
      }
    }
    
    return finalResult;
  } catch (err) {
    const evidence = createEvidence(tool, args, startTime, startMs, null, false, err.message, 'failed', []);
    const errorResult = { ok: false, tool, error: err.message, args: sanitizeArgs(args), durationMs: Date.now() - startMs, evidence, recovery: generateRecoverySuggestions(tool, err.message, resolvedRoot) };
    return errorResult;
  }
}

export default { executeTool, sanitizeArgs, generateRecoverySuggestions, createEvidence };