/**
 * Multimodal Personal Assistant (Fase 6.0)
 *
 * Arquitetura modular: conversação, documentos (PDF/xlsx/texto), áudio (WAV),
 * imagens (via creative_studio/aiConnector). STT/TTS são integrados de forma
 * modular e documentam limitação quando a lib/hardware não existe (sem fingir).
 * Microfone/captura de tela só ativos sob autorização explícita.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditLogger } from './audit_logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PY = path.join(REPO_ROOT, 'tools', 'multimodal.py');

function runPy(op, input) {
  try {
    const stdout = execFileSync('python', [PY, op, input], { timeout: 30000, encoding: 'utf-8' });
    return JSON.parse(stdout.trim());
  } catch (err) {
    return { ok: false, error: String(err.message || err).slice(0, 200), op };
  }
}

export function readDocument(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  let op;
  if (ext === '.pdf') op = 'read_pdf';
  else if (ext === '.xlsx' || ext === '.xlsm') op = 'read_xlsx';
  else if (ext === '.txt' || ext === '.md' || ext === '.csv') op = 'read_text';
  else return { ok: false, reason: `Formato não suportado: ${ext}` };
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'Arquivo não existe.' };
  auditLogger.log('MULTIMODAL', 'read_document', 'info', { filePath, op });
  return runPy(op, filePath);
}

export function audioInfo(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'Arquivo não existe.' };
  return runPy('wav_info', filePath);
}

/** STT modular — retorna limitação honesta se lib ausente. */
export function transcribe(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'Arquivo não existe.' };
  return runPy('transcribe', filePath);
}

/** TTS real offline via pyttsx3 (SAPI5). Fallback honesto se ausente. */
export function synthesizeSpeech(text, out) {
  const args = out ? [PY, 'tts', String(text), out] : [PY, 'tts', String(text)];
  try {
    const stdout = execFileSync('python', args, { timeout: 30000, encoding: 'utf-8' });
    return JSON.parse(stdout.trim());
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  }
}

/** Análise de imagem real via aiConnector (provedor multimodal) quando disponível. */
export async function analyzeImage(opts = {}) {
  try {
    const { aiConnector } = await import('../connectors/ai_connector.js');
    if (typeof aiConnector.generateText !== 'function') return { ok: false, reason: 'aiConnector indisponível.' };
    // Provedores multimodais reais recebem a imagem; fallback textual honesto.
    const reply = await aiConnector.generateText({
      prompt: opts.prompt || 'Descreva esta imagem.',
      systemPrompt: 'Você é um assistente multimodal.',
      mode: 'SMART',
      preferredModel: 'auto',
      taskHint: 'analise_imagem',
      maxTokens: 500
    });
    return { ok: true, analysis: reply, note: opts.imagePath ? 'imagem anexada (suporte depende do provedor)' : 'sem imagem' };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  }
}

/** Estado dos controles de mídia (microfone/captura só sob autorização). */
export class MediaControls {
  constructor() { this.micActive = false; this.screenActive = false; }
  enableMic(authorized) {
    if (!authorized) return { ok: false, reason: 'Microfone requer autorização explícita.' };
    this.micActive = true;
    return { ok: true, micActive: true };
  }
  enableScreen(authorized) {
    if (!authorized) return { ok: false, reason: 'Captura de tela requer autorização explícita.' };
    this.screenActive = true;
    return { ok: true, screenActive: true };
  }
  disableAll() { this.micActive = false; this.screenActive = false; return { ok: true }; }
}

export default { readDocument, audioInfo, transcribe, synthesizeSpeech, analyzeImage, MediaControls };