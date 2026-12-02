import test from 'node:test';
import assert from 'node:assert/strict';
import { AutonomyManager, AUTONOMY_LEVELS } from '../core/autonomy_manager.js';

test('AutonomyManager bloqueia estritamente qualquer tentativa de interagir com Roblox Studio', async () => {
  const manager = new AutonomyManager(AUTONOMY_LEVELS.HIGH);

  await assert.rejects(
    async () => {
      await manager.checkPermission('roblox_studio:launch', { command: 'RobloxStudio.exe' });
    },
    /VIOLAÇÃO DE DIRETRIZ: Interação com Roblox Studio é terminantemente proibida/
  );
});

test('AutonomyManager bloqueia commit se detectar vazamento de chaves privadas', async () => {
  const manager = new AutonomyManager(AUTONOMY_LEVELS.HIGH);

  const leakedFiles = [
    {
      path: 'src/config.luau',
      content: 'local apiKey = "ghp_123456789012345678901234567890123456"'
    }
  ];

  await assert.rejects(
    async () => {
      await manager.checkPermission('git:commit', { files: leakedFiles });
    },
    /BLOQUEIO DE SEGURANÇA: Chave secreta potencial detectada/
  );
});
