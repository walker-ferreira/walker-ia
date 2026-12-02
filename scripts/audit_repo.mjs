import '../core/config.js';
import fs from 'node:fs';
import path from 'node:path';
import { githubConnector } from '../connectors/github_connector.js';

const owner = process.env.GITHUB_OWNER || 'walker-ferreira';
const repo = process.env.GITHUB_DEFAULT_REPO || 'SKY-HATCH-LEGENDS';
console.log('Fetching', owner, repo);

const tree = await githubConnector.fetchRepoTree(owner, repo);
console.log('files fetched:', tree.length);

// Save to audit dir
const auditDir = path.join(process.cwd(), 'data', 'audit_repo');
fs.mkdirSync(auditDir, { recursive: true });
for (const f of tree) {
  const full = path.join(auditDir, f.path);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, f.content, 'utf-8');
}
console.log('Saved to', auditDir);

// Summary by extension
const byExt = {};
for (const f of tree) {
  const ext = path.extname(f.path).toLowerCase() || '(none)';
  byExt[ext] = (byExt[ext] || 0) + 1;
}
console.log('By extension:', JSON.stringify(byExt));

// List all paths
console.log('\n=== FILE LIST ===');
for (const f of tree) console.log(f.path, `(${f.content.length} chars)`);

process.exit(0);
