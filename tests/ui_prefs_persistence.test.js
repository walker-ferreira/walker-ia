import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startControlCenter } from '../control_center/server.js';
import { getAuthToken } from '../core/auth.js';

/**
 * Fase 4.3 — "Auto GitHub Sync deve persistir estado real na UI".
 * Antes, um servidor recém-iniciado não tinha SharedMemory carregada e a rota
 * /api/project/prefs devolvia `false`, mesmo com a preferência salva em disco.
 *
 * O teste usa um workspace temporário isolado (WALKER_WORKSPACE_ROOT) para não
 * disputar o arquivo real com outras suítes executadas em paralelo.
 */

test('UI lê a preferência persistida de Auto GitHub Sync logo após iniciar', async () => {
  const isolatedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-prefs-'));
  const memDir = path.join(isolatedRoot, 'data');
  fs.mkdirSync(memDir, { recursive: true });
  fs.writeFileSync(path.join(memDir, 'shared_memory.json'), JSON.stringify({ prefs: { autoGithubSync: true } }), 'utf-8');
  process.env.WALKER_WORKSPACE_ROOT = isolatedRoot;

  let server;
  try {
    server = await startControlCenter(0, '127.0.0.1');
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/project/prefs`, {
      headers: { 'X-Walker-Token': getAuthToken() }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.prefs, true, 'A UI deve refletir a preferência persistida, sem precisar de um comando');
    assert.match(data.projectId, /^[^/]+\/[^/]+$/, 'projectId canônico owner/repo');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    delete process.env.WALKER_WORKSPACE_ROOT;
    try { fs.rmSync(isolatedRoot, { recursive: true, force: true }); } catch {}
  }
});
