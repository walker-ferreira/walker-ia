import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import { orchestrator } from '../core/orchestrator.js';

const auditDir = path.join(process.cwd(), 'data', 'audit_repo');
const ws = path.join(process.cwd(), 'data', 'workspace_skyhatch');

// Merge repo files (don't overwrite generated)
const copyDir = (src, dst) => {
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copyDir(s, d); }
    else { fs.mkdirSync(path.dirname(d), { recursive: true }); if (!fs.existsSync(d)) fs.copyFileSync(s, d); }
  }
};
fs.mkdirSync(ws, { recursive: true });
copyDir(auditDir, ws);
console.log('Merged audit_repo into workspace');

console.log('Workspace files:');
const walk = (dir, prefix = '') => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, prefix + e.name + '/');
    else console.log(' -', prefix + e.name, '(' + fs.statSync(full).size + ' bytes)');
  }
};
walk(ws);

const { robloxAgent } = await import('../agents/roblox_agent.js');
const build = await robloxAgent.buildWithRojo(ws);
console.log('BUILD:', JSON.stringify(build, null, 2));

process.exit(0);
