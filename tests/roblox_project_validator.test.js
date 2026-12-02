import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateProject, buildWithRojo, resolveRequirePath, inferInstanceClass } from '../roblox/project_validator.js';

function write(root, rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content, 'utf-8');
}

function makeProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'walker_proj_'));
  write(root, 'default.project.json', JSON.stringify({
    name: 'TestGame',
    tree: {
      ServerScriptService: {
        $className: 'ServerScriptService',
        Server: { $path: 'src/server' }
      },
      ReplicatedStorage: {
        $className: 'ReplicatedStorage',
        Shared: { $path: 'src/shared' }
      },
      StarterPlayer: {
        $className: 'StarterPlayer',
        StarterPlayerScripts: {
          $className: 'StarterPlayerScripts',
          Client: { $path: 'src/client' }
        }
      }
    }
  }, null, 2));

  write(root, 'src/shared/A.luau', '--!strict\nlocal A = {}\nlocal Bad = require(ReplicatedStorage.Shared.NotAModule)\nfunction A.get() return 1 end\nreturn A\n');
  write(root, 'src/shared/NotAModule.server.luau', '--!strict\nprint("sou um Script")\n');
  write(root, 'src/server/EconomyService.luau', '--!strict\nlocal EconomyService = {}\nfunction EconomyService.init() end\nreturn EconomyService\n');
  write(root, 'src/server/init.server.luau', [
    '--!strict',
    'local A = require(ReplicatedStorage.Shared.A)',
    'local EconomyService = require(script.EconomyService)',
    'local Fantasma = require(script.Parent.Fantasma)',
    'EconomyService.init()',
    'return A'
  ].join('\n'));
  write(root, 'src/shared/Unsafe.luau', [
    '--!strict',
    'local code = loadstring("return 1")',
    'local http = game:GetService("HttpService"):GetAsync("http://example.com")',
    'while true do',
    '  print("travando")',
    'end',
    'return { code = code, http = http }'
  ].join('\n'));
  return root;
}

test('project_validator: require válido resolve para ModuleScript', () => {
  const root = makeProject();
  const info = { instancePath: 'ServerScriptService.Server' };
  const r = resolveRequirePath('script.EconomyService', info);
  assert.equal(r.resolved, 'ServerScriptService.Server.EconomyService');
  const r2 = resolveRequirePath('ReplicatedStorage.Shared.A', info);
  assert.equal(r2.resolved, 'ReplicatedStorage.Shared.A');
  fs.rmSync(root, { recursive: true, force: true });
});

test('project_validator: detecta require inexistente e require em Script', async () => {
  const root = makeProject();
  const result = await validateProject({ root });
  const codes = result.errors.map(e => e.code);
  assert.ok(codes.includes('REQUIRE_TARGET_MISSING'), `esperava REQUIRE_TARGET_MISSING em ${codes}`);
  assert.ok(codes.includes('REQUIRE_NON_MODULE'), `esperava REQUIRE_NON_MODULE em ${codes}`);
  assert.equal(result.ok, false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('project_validator: detecta loadstring, HTTP inseguro e loop sem yield', async () => {
  const root = makeProject();
  const result = await validateProject({ root });
  const codes = result.errors.map(e => e.code);
  assert.ok(codes.includes('SECURITY_LOADSTRING'));
  assert.ok(codes.includes('PERF_INFINITE_LOOP_NO_YIELD'));
  assert.ok(result.warnings.some(w => w.code === 'SECURITY_INSECURE_HTTP'));
  fs.rmSync(root, { recursive: true, force: true });
});

test('project_validator: projeto sem erros passa (ok=true)', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'walker_proj_ok_'));
  write(root, 'default.project.json', JSON.stringify({
    name: 'Ok',
    tree: {
      ReplicatedStorage: { $className: 'ReplicatedStorage', Shared: { $path: 'src/shared' } },
      ServerScriptService: { $className: 'ServerScriptService', Server: { $path: 'src/server' } }
    }
  }));
  write(root, 'src/shared/Util.luau', '--!strict\nlocal Util = {}\nreturn Util\n');
  write(root, 'src/server/init.server.luau', '--!strict\nlocal Util = require(ReplicatedStorage.Shared.Util)\nreturn Util\n');
  const result = await validateProject({ root });
  assert.equal(result.ok, true);
  assert.equal(result.errors.length, 0);
  fs.rmSync(root, { recursive: true, force: true });
});

test('inferInstanceClass distingue Script, LocalScript e ModuleScript', () => {
  assert.equal(inferInstanceClass('X.server.luau'), 'Script');
  assert.equal(inferInstanceClass('X.client.luau'), 'LocalScript');
  assert.equal(inferInstanceClass('X.luau'), 'ModuleScript');
});

test('buildWithRojo recusa output fora do workspace', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'walker_build_'));
  await assert.rejects(
    () => buildWithRojo({ root, outputPath: '../escape.rbxlx' }),
    /dentro do workspace/i
  );
  fs.rmSync(root, { recursive: true, force: true });
});
