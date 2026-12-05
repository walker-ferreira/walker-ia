import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function scanDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory() && !file.startsWith('.') && file !== 'node_modules' && file !== 'dist') {
      scanDir(fullPath);
    } else if (stat.isFile() && (file.endsWith('.js') || file.endsWith('.ts') || file.endsWith('.tsx') || file.endsWith('.json') || file.endsWith('.yaml') || file.endsWith('.yml') || file.endsWith('.md') || file.endsWith('.cjs'))) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      // Check for potential secrets
      const patterns = [
        { name: 'OpenAI key', re: /sk-[a-zA-Z0-9]{32,}/ },
        { name: 'Google API key', re: /AIza[a-zA-Z0-9_-]{35}/ },
        { name: 'GitHub PAT', re: /ghp_[a-zA-Z0-9]{36}/ },
        { name: 'GitHub secret', re: /ghs_[a-zA-Z0-9]{36}/ },
        { name: 'GitHub fine-grained PAT', re: /github_pat_[a-zA-Z0-9_]{82}/ },
        { name: 'JWT token', re: /[a-zA-Z0-9]{24}\.[a-zA-Z0-9]{6}\.[a-zA-Z0-9]{27}/ },
        { name: 'Private key', re: /-----BEGIN (RSA |EC |DSA )?PRIVATE KEY-----/ },
        { name: 'Hardcoded password', re: /password\s*[:=]\s*['"][^'"]{8,}['"]/i },
        { name: 'Hardcoded secret', re: /secret\s*[:=]\s*['"][^'"]{8,}['"]/i },
        { name: 'API key', re: /api[_-]?key\s*[:=]\s*['"][^'"]{16,}['"]/i },
      ];
      for (const p of patterns) {
        const matches = content.match(p.re);
        if (matches) {
          console.log('⚠️  POTENTIAL SECRET (' + p.name + ') in', fullPath, ':', matches[0].slice(0, 50));
        }
      }
    }
  }
}

scanDir('C:\\Users\\IZAEL SOUZA\\.gemini\\antigravity\\scratch\\nexus-ai');
console.log('\nScan complete.');