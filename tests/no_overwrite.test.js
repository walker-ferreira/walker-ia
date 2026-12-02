import test from 'node:test';
import assert from 'node:assert/strict';
import { ContextBus } from '../core/context_bus.js';
import { deployAgent } from '../agents/deploy_agent.js';
import { gameDevAgent } from '../agents/gamedev_agent.js';
import { robloxAgent } from '../agents/roblox_agent.js';

test('setupCIWorkflow não sobrescreve workflow existente', async () => {
  const bus = new ContextBus();
  bus.setFile('.github/workflows/walker-ci.yml', 'name: MEU CI REAL\n');

  const res = await deployAgent.setupCIWorkflow(bus);

  assert.equal(res.skipped, true);
  assert.equal(bus.getFile('.github/workflows/walker-ci.yml'), 'name: MEU CI REAL\n');
});

test('setupCIWorkflow cria o workflow apenas quando não existe', async () => {
  const bus = new ContextBus();
  const res = await deployAgent.setupCIWorkflow(bus);

  assert.equal(res.skipped, false);
  assert.ok(bus.getFile('.github/workflows/walker-ci.yml').includes('Walker IA CI Pipeline'));
});

test('GameDev não sobrescreve CombatService existente', async () => {
  const bus = new ContextBus();
  bus.setFile('src/server/CombatService.server.luau', '-- código real do usuário');

  const res = await gameDevAgent.generateCombatSystem(bus);

  assert.equal(res.skipped, true);
  assert.equal(bus.getFile('src/server/CombatService.server.luau'), '-- código real do usuário');
});

test('Scaffold Rojo preserva arquivos existentes e cria apenas os ausentes', async () => {
  const bus = new ContextBus();
  bus.setFile('default.project.json', '{"meu":"projeto"}');

  const res = await robloxAgent.scaffoldRojoProject('Teste', bus);

  assert.equal(bus.getFile('default.project.json'), '{"meu":"projeto"}');
  assert.ok(bus.getFile('src/server/init.server.luau'));
  assert.equal(res.preserved, 1);
  assert.ok(res.created >= 3);
});

test('Serviços e controllers gerados não sobrescrevem arquivos existentes', async () => {
  const bus = new ContextBus();
  bus.setFile('src/server/ShopService.server.luau', '-- código real da loja');
  bus.setFile('src/client/ShopController.client.luau', '-- controller real');

  const serverRes = await robloxAgent.createServerService('Shop', bus);
  const clientRes = await robloxAgent.createClientController('Shop', bus);

  assert.equal(serverRes.skipped, true);
  assert.equal(clientRes.skipped, true);
  assert.equal(bus.getFile('src/server/ShopService.server.luau'), '-- código real da loja');
  assert.equal(bus.getFile('src/client/ShopController.client.luau'), '-- controller real');
});
