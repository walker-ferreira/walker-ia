import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import { orchestrator } from '../core/orchestrator.js';

// Load the repo into contextBus
const workspaceDir = path.join(process.cwd(), 'data', 'workspace_skyhatch');
const files = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else {
      const rel = path.relative(workspaceDir, full).replace(/\\/g, '/');
      files.push({ path: rel, content: fs.readFileSync(full, 'utf-8') });
    }
  }
};
walk(workspaceDir);
console.log('Loaded', files.length, 'files from workspace_skyhatch');

orchestrator.contextBus.setProject('local://sky-hatch-legends', 'SKY-HATCH-LEGENDS', 'roblox');
for (const f of files) orchestrator.contextBus.setFile(f.path, f.content);

const cmd = `
Implementar Fase 1 completa do SKY HATCH LEGENDS:

1. SaveService (ProfileService pattern) - src/server/SaveService.server.luau
   - DataStore v2 com session locking
   - Auto-save a cada 60s + onLeave
   - Schema versioning com migração v1->v2->v3
   - Backup automático
   - UpdateAsync com retry para concorrência

2. ProgressionService - src/server/ProgressionService.server.luau
   - XP do jogador, nível, prestígio
   - Curva de XP configurável
   - Recompensas por nível (moedas, gemas, slots inventário)
   - Integração com EconomyService

3. Expandir InventoryModule - src/shared/InventoryModule.luau
   - Persistência individual de dragões (XP, nível atual, skills desbloqueadas, stats base)
   - Slots de equipamento para dragão ativo
   - Filtros por raridade/elemento
   - Stack limits por item

4. Expandir EconomyService - src/server/EconomyService.luau
   - Integração com SaveService (carregar/salvar unificado)
   - Ganho passivo (idle rewards)
   - Daily login rewards
   - Preparação para trading futuro

5. NetworkConfig expandido - src/shared/NetworkConfig.luau
   - Novos remotes: SaveRequest, ProgressionUpdate, DragonUpdate, InventoryUpdate, DailyRewardClaim

6. Atualizar init.server.luau para registrar novos serviços
7. Atualizar init.client.luau se necessário

REQUISITOS OBRIGATÓRIOS:
- Manter compatibilidade total com sistemas existentes (EggSystemModule, CombatService, UIController)
- Não sobrescrever dados existentes
- Tipagem estrita (!strict)
- Validação luau-analyze passar
- project_validator passar
- Build Rojo funcionar
`;

console.log('COMANDO:', cmd);

const t0 = Date.now();
const result = await orchestrator.runCommand(cmd, {
  mode: 'GAME_DEV',
  workspaceRoot: workspaceDir,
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
fs.writeFileSync('data/phase1_result.json', JSON.stringify(result, null, 2));
console.log('RESULT SAVED');
process.exit(0);