import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import { orchestrator } from '../core/orchestrator.js';

// Load the repo into contextBus
const auditDir = path.join(process.cwd(), 'data', 'audit_repo');
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else {
      const rel = path.relative(auditDir, full).replace(/\\/g, '/');
      files.push({ path: rel, content: fs.readFileSync(full, 'utf-8') });
    }
  }
};
walk(auditDir);
console.log('Loaded', files.length, 'files from audit_repo');

orchestrator.contextBus.setProject('github://walker-ferreira/SKY-HATCH-LEGENDS', 'SKY-HATCH-LEGENDS', 'roblox');
for (const f of files) orchestrator.contextBus.setFile(f.path, f.content);

const cmd = 'Crie um sistema completo de incubação de ovos de dragão para SKY HATCH LEGENDS, com raridades (Comum, Raro, Épico, Lendário, Mítico), tempo de incubação, progresso, eclosão, inventário de dragões, economia com moedas e gemas, e proteção contra exploits no servidor.';
console.log('COMANDO:', cmd);

const t0 = Date.now();
const result = await orchestrator.runCommand(cmd, {
  mode: 'GAME_DEV',
  workspaceRoot: path.join(process.cwd(), 'data', 'workspace_skyhatch'),
  enableCodeGeneration: true,
  enableAiAnalysis: false,
  skipGithubFetch: true,
  pushToGithub: false
});

console.log('DURACAO_MS:', Date.now() - t0);
console.log('INTENT:', result.intent?.intent);
console.log('CODEGEN_OK:', result.codeGeneration?.ok);
console.log('APLICADOS:', (result.codeGeneration?.applied || []).map(a => a.path).join(', '));
if (result.codeGeneration?.error) console.log('ERRO:', result.codeGeneration.error.slice(0, 500));
console.log('TASK_QUEUE:', (result.taskQueue || []).map(t => t.title + ' [' + t.agent + '] ' + t.status).join(' | '));
console.log('STEPS:', result.steps.length);

// Save result
fs.writeFileSync('data/pipeline_result.json', JSON.stringify(result, null, 2));
console.log('RESULT SAVED');
process.exit(0);
