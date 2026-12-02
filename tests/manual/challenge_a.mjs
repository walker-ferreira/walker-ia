/**
 * Desafio A — Aplicação web funcional (frontend+backend+banco local+testes).
 * Walker executa via orchestrator com IA REAL em workspace isolado.
 * Kilo apenas observa. Uso: node tests/manual/challenge_a.mjs
 */
import '../../core/config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { orchestrator } from '../../core/orchestrator.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-challengeA-'));
console.log('=== DESAFIO A — App Web Full-Stack (IA real) ===');
console.log('Workspace:', tmp);
const t0 = Date.now();
let report;
try {
  report = await orchestrator.runCommand(
    'Crie uma aplicação web full-stack: backend Node.js com API REST (GET /health), frontend HTML/CSS/JS, banco SQLite local (schema) e testes. Use os templates disponíveis.',
    { workspaceRoot: tmp, skipGithubFetch: true, enableCodeGeneration: true, enableAiAnalysis: true, maxReplans: 1, timeoutMs: 300000,
      intent: { intent: 'create_code', mode: 'SMART', requiresCodeChanges: true, requiresPipeline: true, confidence: 1, rationale: 'desafio A' } }
  );
} catch (e) { console.log('ERRO:', e.message); report = null; }
console.log('Status:', report?.finalStatus, '| dur:', Date.now() - t0, 'ms | replans:', report?.replans?.length || 0);
console.log('Arquivos no workspace:');
function walk(d, p = '') { let o = []; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) o = o.concat(walk(f, p + e.name + '/')); else o.push(p + e.name); } return o; }
console.log(walk(tmp).join('\n') || '(nenhum)');
console.log('Workspace:', tmp);
console.log('=== FIM ===');