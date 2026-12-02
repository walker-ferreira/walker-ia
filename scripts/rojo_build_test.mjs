import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { robloxAgent } from '../agents/roblox_agent.js';

const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'rojo_build_'));
console.log('WORKSPACE:', ws);

// Create a minimal Rojo project
const project = {
  name: 'TestProject',
  tree: {
    '$path': 'src',
    'ServerScriptService': { '$path': 'src/server' },
    'ReplicatedStorage': { '$path': 'src/shared' }
  }
};
fs.mkdirSync(path.join(ws, 'src', 'server'), { recursive: true });
fs.mkdirSync(path.join(ws, 'src', 'shared'), { recursive: true });
fs.writeFileSync(path.join(ws, 'default.project.json'), JSON.stringify(project, null, 2));
fs.writeFileSync(path.join(ws, 'src', 'server', 'init.server.luau'), 'print("Hello from Rojo build")');

// Detect
const det = await robloxAgent.detectRojo();
console.log('DETECT:', JSON.stringify(det));

// Build
const build = await robloxAgent.buildWithRojo(ws);
console.log('BUILD:', JSON.stringify(build, null, 2));

if (build.success) {
  const fullPath = path.join(ws, build.artifact);
  console.log('Artifact exists:', fs.existsSync(fullPath));
  console.log('Size:', build.size, 'bytes');
  console.log('SHA256:', build.sha256);
}

process.exit(0);
