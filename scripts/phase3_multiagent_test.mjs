process.env.AI_TIMEOUT_MS = '300000';
process.env.AI_MAX_RETRIES = '1';

const { default: fs } = await import('node:fs');
const path = (await import('node:path')).default;
const os = (await import('node:os')).default;
await import('../core/config.js');
const { orchestrator } = await import('../core/orchestrator.js');

const ws = path.join(os.tmpdir(), `walker_phase3_${Date.now()}`);
fs.mkdirSync(ws, { recursive: true });
console.log('WORKSPACE:', ws);
orchestrator.github.token = '';

const cmd = 'Desenvolva um sistema Roblox de incubação de ovos de dragão, com inventário, raridades, moedas, interface e proteção contra exploits.';
console.log('COMANDO:', cmd);
const t0 = Date.now();
try {
  const r = await orchestrator.runCommand(cmd, {
    mode: 'GAME_DEV', workspaceRoot: ws, enableCodeGeneration: true,
    enableAiAnalysis: false, skipGithubFetch: true, pushToGithub: false,
    timeoutMs: 300000
  });
  console.log('DURACAO_MS:', Date.now() - t0);
  console.log('INTENT:', r.intent?.intent, r.intent?.confidence);
  console.log('CODEGEN_OK:', r.codeGeneration?.ok);
  console.log('APLICADOS:', (r.codeGeneration?.applied || []).map(a => a.path).join(', '));
  if (r.codeGeneration?.error) console.log('ERRO:', r.codeGeneration.error.slice(0, 300));
  console.log('TASK_QUEUE:', (r.taskQueue || []).map(t => t.title + ' [' + t.agent + '] ' + t.status).join(' | '));
  console.log('SHARED_MEMORY:', JSON.stringify(r.sharedMemory));
  const files = fs.readdirSync(ws, { recursive: true }).filter(f => fs.statSync(path.join(ws, f)).isFile());
  console.log('ARQUIVOS:', files.length);
  for (const f of files) console.log(' -', f, '(' + fs.statSync(path.join(ws, f)).size + ' bytes)');
} catch (err) {
  console.log('THREW:', err.message);
}
process.exit(0);
