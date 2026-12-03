/**
 * Fase 7.0 — Validação definitiva (desafios determinísticos C, D, F, G).
 * A/B/E/H usam IA real (scripts separados). Kilo observa.
 * Uso: node tests/manual/validate_7_0.mjs
 */
import '../../core/config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { generate3DModel, processImage } from '../../core/creative_studio.js';
import { ContextBus } from '../../core/context_bus.js';
import { SelfHealingCycle } from '../../core/self_healing.js';
import { browse } from '../../core/browser_agent.js';
import { readDocument } from '../../core/multimodal.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-val70-'));
const results = [];
const rec = (id, ok, detail) => { results.push({ id, ok, detail }); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}: ${detail}`); };

// C: textura + modelo 3D exportável
try {
  const tex = processImage('pbr_texture', null, path.join(tmp, 'tex.png'), { size: 64 });
  const m = generate3DModel('dragon_egg', path.join(tmp, 'egg.obj'));
  rec('C', tex.ok && m.ok && fs.existsSync(m.out), `textura=${tex.ok} obj=${m.ok} verts=${m.vertices}`);
} catch (e) { rec('C', false, e.message); }

// D: corrigir bug
try {
  const buggy = `--!strict\nlocal Players = game:GetService("Players")\nPlayers:connect(function() end)\nreturn Players\n`;
  const ctx = new ContextBus(); ctx.setFile('B.luau', buggy);
  const cy = new SelfHealingCycle({ contextBus: ctx, maxAttempts: 3 });
  const h = await cy.heal([{ testName: 'B.luau', passed: false }]);
  rec('D', h.healed && ctx.getFile('B.luau') !== buggy, `healed=${h.healed} attempts=${h.attempts}`);
} catch (e) { rec('D', false, e.message); }

// F: navegar página de teste (servidor local)
try {
  const http = await import('node:http');
  const server = http.createServer((req, res) => { res.writeHead(200, {'Content-Type':'text/html'}); res.end('<html><head><title>WalkerVal</title></head><body><h1>Computer Use Alvo</h1></body></html>'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const r = await browse({ url: `http://127.0.0.1:${port}/` });
    rec('F', r.ok && r.sanitized.safe && /Computer Use Alvo/.test(r.text), `title=${r.title} safe=${r.sanitized.safe}`);
  } finally { await new Promise(r => server.close(r)); }
} catch (e) { rec('F', false, e.message); }

// G: analisar documento e produzir relatório
try {
  const doc = path.join(tmp, 'doc.txt');
  fs.writeFileSync(doc, 'Relatório de teste Walker.\nProjeto: Validação 7.0.\nStatus: concluído.');
  const r = readDocument(doc);
  const report = `RELATÓRIO\n${r.text}\nPalavras: ${r.text.split(/\s+/).length}`;
  rec('G', r.ok && /Validação 7.0/.test(report), `palavras=${r.text.split(/\s+/).length}`);
} catch (e) { rec('G', false, e.message); }

const passed = results.filter(r => r.ok).length;
console.log(`\n=== VALIDAÇÃO 7.0: ${passed}/${results.length} desafios determinísticos PASS ===`);
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
process.exit(passed === results.length ? 0 : 1);