import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { orchestrator } from '../core/orchestrator.js';

const ws = path.join(os.tmpdir(), `walker_phase2_2_1_${Date.now()}`);
fs.mkdirSync(ws, { recursive: true });
console.log('WORKSPACE:', ws);
orchestrator.github.token = '';

const run = async (label, cmd) => {
  console.log(`\n========== ${label} ==========`);
  console.log('COMANDO:', cmd);
  const t0 = Date.now();
  try {
    const r = await orchestrator.runCommand(cmd, {
      mode: 'GAME_DEV', workspaceRoot: ws, enableCodeGeneration: true,
      enableAiAnalysis: false, skipGithubFetch: true, pushToGithub: false
    });
    console.log('DURACAO_MS:', Date.now() - t0);
    console.log('INTENT:', r.intent?.intent, r.intent?.confidence);
    console.log('CODEGEN_OK:', r.codeGeneration?.ok);
    console.log('SUMMARY:', r.codeGeneration?.summary);
    console.log('APLICADOS:', (r.codeGeneration?.applied || []).map(a => a.path).join(', '));
    if (r.codeGeneration?.error) console.log('ERRO:', r.codeGeneration.error.slice(0, 300));
    const v = r.codeGeneration?.validation;
    if (v) {
      console.log('LUAU_ERRORS:', (v.luauErrors || []).join(' | ') || 'nenhum');
      console.log('TESTS_EXIT:', v.tests?.exitCode);
    }
    return r;
  } catch (err) {
    console.log('THREW:', err.message);
    return null;
  }
};

// Teste A
await run('TESTE A - Criar inventário', 'Crie um sistema de inventário funcional em Luau para Roblox com slots, adicionar e remover itens.');

// Teste B
await run('TESTE B - Adicionar moedas e gemas', 'Modifique o sistema de inventário existente para adicionar suporte a moedas e gemas, com métodos AdicionarMoedas, AdicionarGemas e ComprarItem.');

// Teste C: injetar erro proposital e pedir correção
const invPath = path.join(ws, 'src/shared/InventoryModule.luau');
if (fs.existsSync(invPath)) {
  let c = fs.readFileSync(invPath, 'utf-8');
  c = c.replace('function', 'functon', 1); // erro de digitação
  fs.writeFileSync(invPath, c, 'utf-8');
  console.log('\n[TESTE C] Erro proposital injetado (functon).');
}
await run('TESTE C - Corrigir erro proposital', 'Corrija os erros de sintaxe e digitação no sistema de inventário existente.');

// Teste D
await run('TESTE D - Incubação de ovos de dragão', 'Crie um sistema simples de incubação de ovos de dragão em Luau para Roblox, com tempo de incubação, progresso e eclosão.');

// Teste E: validação final
console.log('\n========== TESTE E - Validação final ==========');
const files = fs.readdirSync(ws, { recursive: true }).filter(f => fs.statSync(path.join(ws, f)).isFile());
console.log('ARQUIVOS FINAIS:', files.length);
for (const f of files) console.log(' -', f, '(' + fs.statSync(path.join(ws, f)).size + ' bytes)');
console.log('WORKSPACE_PATH:', ws);
process.exit(0);
