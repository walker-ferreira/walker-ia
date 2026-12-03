/**
 * Full-Stack Software Engineering (Fase 5.4)
 *
 * Scaffolding real de projetos multi-stack com templates reutilizáveis,
 * detecção de vulnerabilidades básicas, e preparação (não deploy) para build.
 * Gera arquivos reais em disco. NÃO faz deploy em produção.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { auditLogger } from './audit_logger.js';

// Templates: cada um gera uma estrutura mínima funcional.
export const TEMPLATES = {
  node_api: {
    name: 'Node.js REST API',
    files: {
      'package.json': () => JSON.stringify({
        name: 'walker-api', version: '1.0.0', type: 'module',
        main: 'src/server.js',
        scripts: { start: 'node src/server.js', test: 'node --test tests/' },
        dependencies: {}
      }, null, 2),
      'src/server.js': () => `import http from 'node:http';\nconst PORT = process.env.PORT || 3000;\nconst server = http.createServer((req, res) => {\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ ok: true, service: 'walker-api' }));\n});\nserver.listen(PORT, () => console.log('API em http://localhost:' + PORT));\n`,
      'tests/api.test.js': () => `import { test } from 'node:test';\nimport assert from 'node:assert';\ntest('placeholder', () => { assert.ok(true); });\n`,
      '.gitignore': () => 'node_modules/\n.env\n'
    }
  },
  static_site: {
    name: 'Static Site (HTML/CSS/JS)',
    files: {
      'index.html': () => `<!DOCTYPE html>\n<html lang="pt-BR">\n<head><meta charset="utf-8"><title>Walker Site</title><link rel="stylesheet" href="styles.css"></head>\n<body><h1>Walker Site</h1><div id="app"></div><script src="app.js"></script></body>\n</html>\n`,
      'styles.css': () => `:root{--roxo:#7c3aed;--azul:#2563eb}body{font-family:system-ui;background:#0b0b12;color:#eee;margin:0;padding:2rem}h1{color:var(--roxo)}\n`,
      'app.js': () => `document.getElementById('app').textContent = 'WALKER IA ativo';\n`
    }
  },
  react_app: {
    name: 'React App (Vite-like, sem deps)',
    files: {
      'package.json': () => JSON.stringify({
        name: 'walker-react', version: '1.0.0', type: 'module',
        scripts: { dev: 'node serve.js' }
      }, null, 2),
      'src/App.jsx': () => `export default function App(){ return <div className="app"><h1>Walker React</h1></div>; }\n`,
      'src/main.jsx': () => `import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App.jsx';\ncreateRoot(document.getElementById('root')).render(<App/>);\n`,
      'index.html': () => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Walker React</title></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>\n`
    }
  },
  sqlite_crud: {
    name: 'SQLite CRUD (Node + better-sqlite3 stub)',
    files: {
      'package.json': () => JSON.stringify({
        name: 'walker-sqlite', version: '1.0.0', type: 'module',
        scripts: { start: 'node src/db.js' }
      }, null, 2),
      'src/db.js': () => `// Stub CRUD SQLite (integração real requer better-sqlite3 instalado)\nexport const schema = \`CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, name TEXT);\`;\nexport function placeholder(){ return 'instale better-sqlite3 para CRUD real'; }\n`
    }
  }
};

/** Scafolda um projeto em dir. Retorna { ok, dir, files } ou { ok:false, reason }. */
export function scaffoldProject(templateId, dir, { force = false } = {}) {
  const tpl = TEMPLATES[templateId];
  if (!tpl) return { ok: false, reason: `Template desconhecido: ${templateId}. Disponíveis: ${Object.keys(TEMPLATES).join(', ')}` };
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0 && !force) {
    return { ok: false, reason: `Diretório não vazio: ${dir} (use force).` };
  }
  const created = [];
  for (const [rel, gen] of Object.entries(tpl.files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, gen(), 'utf-8');
    created.push(rel);
  }
  auditLogger.log('FULLSTACK', 'scaffold', 'info', { templateId, dir, files: created.length });
  return { ok: true, dir, template: tpl.name, files: created };
}

// Detecção básica de vulnerabilidades em código-fonte.
const VULN_RULES = [
  { id: 'EVAL_USAGE', re: /\beval\s*\(/, severity: 'high', msg: 'Uso de eval() detectado.' },
  { id: 'HARDCODED_SECRET', re: /(password|secret|api[_-]?key)\s*[:=]\s*['"][^'"]{6,}['"]/i, severity: 'high', msg: 'Possível segredo hardcoded.' },
  { id: 'SQL_INJECTION', re: /(?:query|execute)\s*\(\s*[`'"].*\$\{/, severity: 'high', msg: 'Possível SQL injection (template literal em query).' },
  { id: 'INNERHTML', re: /\.innerHTML\s*=/, severity: 'medium', msg: 'Uso de innerHTML (risco de XSS).' },
  { id: 'HTTP_URL', re: /http:\/\/(?!localhost|127\.0\.0\.1)/, severity: 'low', msg: 'URL HTTP (não HTTPS) detectada.' }
];

/** Analisa um arquivo e retorna achados de vulnerabilidade. */
export function scanVulnerabilities(filePath) {
  if (!fs.existsSync(filePath)) return { ok: false, reason: 'Arquivo não existe.' };
  const content = fs.readFileSync(filePath, 'utf-8');
  const findings = [];
  const lines = content.split('\n');
  lines.forEach((line, i) => {
    for (const rule of VULN_RULES) {
      if (rule.re.test(line)) findings.push({ rule: rule.id, severity: rule.severity, line: i + 1, msg: rule.msg });
    }
  });
  return { ok: true, file: filePath, findings };
}

export default { TEMPLATES, scaffoldProject, scanVulnerabilities };