import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { orchestrator } from '../core/orchestrator.js';

const ws = path.join(os.tmpdir(), `walker_phase2_${Date.now()}`);
fs.mkdirSync(ws, { recursive: true });
console.log('WORKSPACE:', ws);

orchestrator.github.token = '';

const run = async (cmd, label) => {
  console.log(`\n=== ${label}: ${cmd} ===`);
  const t0 = Date.now();
  try {
    const r = await orchestrator.runCommand(cmd, {
      mode: 'GAME_DEV',
      workspaceRoot: ws,
      enableCodeGeneration: true,
      enableAiAnalysis: false,
      skipGithubFetch: true,
      pushToGithub: false
    });
    console.log('duration ms:', Date.now() - t0);
    console.log('intent:', r.intent?.intent);
    console.log('codeGeneration ok:', r.codeGeneration?.ok);
    console.log('codeGeneration summary:', r.codeGeneration?.summary);
    console.log('applied:', (r.codeGeneration?.applied || []).map(a => a.path));
    if (r.codeGeneration?.error) console.log('error:', r.codeGeneration.error);
    if (r.codeGeneration?.validation) console.log('validation:', JSON.stringify(r.codeGeneration.validation));
    return r;
  } catch (err) {
    console.log('THREW:', err.message);
    return null;
  }
};

const r1 = await run('Crie um sistema de inventário funcional em Luau para Roblox, com slots, adicionar e remover itens.', 'COMANDO 1');
console.log('\nArquivos no workspace após comando 1:');
for (const f of fs.readdirSync(ws, { recursive: true })) {
  const full = path.join(ws, f);
  if (fs.statSync(full).isFile()) console.log(' -', f, '(' + fs.statSync(full).size + ' bytes)');
}

const r2 = await run('Adicione suporte a moedas e um método ComprarItem ao sistema de inventário existente.', 'COMANDO 2');
console.log('\nArquivos no workspace após comando 2:');
for (const f of fs.readdirSync(ws, { recursive: true })) {
  const full = path.join(ws, f);
  if (fs.statSync(full).isFile()) console.log(' -', f, '(' + fs.statSync(full).size + ' bytes)');
}

// Show a sample file content
const files = fs.readdirSync(ws, { recursive: true }).filter(f => fs.statSync(path.join(ws, f)).isFile());
if (files.length) {
  const sample = files.find(f => f.includes('Inventory') || f.includes('invent')) || files[0];
  console.log('\n--- Conteúdo de', sample, '---');
  console.log(fs.readFileSync(path.join(ws, sample), 'utf-8').slice(0, 1500));
}

console.log('\nWORKSPACE_PATH:', ws);
// keep workspace for evidence
process.exit(0);
