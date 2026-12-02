import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startControlCenter } from '../control_center/server.js';
import { getAuthToken } from '../core/auth.js';
import { securityGuard } from '../core/security_guard.js';
import { orchestrator } from '../core/orchestrator.js';

let server;
let baseUrl;
let port;
let token;
let isolatedRoot = null;

function rawRequest({ path, method = 'GET', headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method, headers },
      (res) => {
        let body = '';
        res.on('data', chunk => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test.before(async () => {
  // Garante que nenhum teste toque no GitHub real
  orchestrator.github.token = '';
  // Isola a memória compartilhada em um diretório temporário: a preferência
  // começa desligada e nenhum arquivo real do usuário é apagado ou alterado.
  isolatedRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-security-'));
  process.env.WALKER_WORKSPACE_ROOT = isolatedRoot;
  server = await startControlCenter(0, '127.0.0.1');
  port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  token = getAuthToken();
});

test.after(() => new Promise(resolve => {
  try {
    if (isolatedRoot) fs.rmSync(isolatedRoot, { recursive: true, force: true });
  } catch {}
  delete process.env.WALKER_WORKSPACE_ROOT;
  server.close(resolve);
}));

test('API exige token local: 401 sem token, 200 com token', async () => {
  const unauthorized = await fetch(`${baseUrl}/api/status`);
  assert.equal(unauthorized.status, 401);

  const authorized = await fetch(`${baseUrl}/api/status`, {
    headers: { 'X-Walker-Token': token }
  });
  assert.equal(authorized.status, 200);
  const data = await authorized.json();
  assert.ok(Array.isArray(data.agents) && data.agents.length >= 10);
  assert.equal(JSON.stringify(data).includes(token), false, 'O status não pode expor o token');
});

test('Bloqueia Host não local (DNS rebinding)', async () => {
  const res = await rawRequest({
    path: '/api/status',
    headers: { Host: 'evil.example.com', 'X-Walker-Token': token }
  });
  assert.equal(res.status, 403);

  const ok = await rawRequest({
    path: '/api/status',
    headers: { Host: `127.0.0.1:${port}`, 'X-Walker-Token': token }
  });
  assert.equal(ok.status, 200);
});

test('Não emite cabeçalhos CORS abertos', async () => {
  const preflight = await fetch(`${baseUrl}/api/status`, { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);

  const withOrigin = await fetch(`${baseUrl}/api/status`, {
    headers: { 'X-Walker-Token': token, 'Origin': 'https://evil.example' }
  });
  assert.equal(withOrigin.status, 200);
  assert.equal(withOrigin.headers.get('access-control-allow-origin'), null);
});

test('Terminal integrado exige token e bloqueia exfiltração de segredos', async () => {
  const noToken = await fetch(`${baseUrl}/api/tools/exec`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command: 'node -v' })
  });
  assert.equal(noToken.status, 401);

  assert.equal(securityGuard.validateShellCommand('$env:OPENAI_API_KEY').allowed, false);
  assert.equal(securityGuard.validateShellCommand('node -e "console.log(process.env.OPENAI_API_KEY)"').allowed, false);
  assert.equal(securityGuard.validateShellCommand('Get-Content (Get-ChildItem .env).FullName').allowed, false);
  assert.equal(securityGuard.validateShellCommand('type .env').allowed, false);
  assert.equal(securityGuard.validateShellCommand('[Environment]::GetEnvironmentVariable("OPENAI_API_KEY")').allowed, false);
  assert.equal(securityGuard.validateShellCommand('Get-ChildItem Env:').allowed, false);
  assert.equal(securityGuard.validateShellCommand('Select-String -Path .env -Pattern KEY').allowed, false);
  assert.equal(securityGuard.validateShellCommand('powershell -EncodedCommand ZQBjAGgAbwA=').allowed, false);
  assert.equal(securityGuard.validateShellCommand('node -v').allowed, true);
});

test('HTML servido recebe o token, sem placeholder e sem expor .env', async () => {
  const res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes(`content="${token}"`), 'Token deve ser injetado no HTML');
  assert.equal(html.includes('__WALKER_TOKEN__'), false);
  assert.equal(html.includes('GITHUB_TOKEN='), false);

  const traversal = await fetch(`${baseUrl}/..%2f..%2f.env`);
  const traversalBody = await traversal.text();
  assert.equal(traversalBody.includes('GITHUB_TOKEN='), false);
});

test('Pipeline real via HTTP sem autorização de push não cria commits', async () => {
  const res = await fetch(`${baseUrl}/api/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walker-Token': token },
    body: JSON.stringify({
      command: 'Revise meu jogo Roblox e corrija os problemas.',
      options: { pushToGithub: false, skipGithubFetch: true, enableAiAnalysis: false, enableCodeGeneration: false }
    })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.ok(data.result.steps.length >= 5, 'Pipeline deve executar as etapas reais');
  assert.equal(data.result.githubSummary, null);
  assert.equal(data.result.deploySummary.published, false);
});

test('pushToGithub só é aceito como boolean true (string é ignorada)', async () => {
  const res = await fetch(`${baseUrl}/api/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walker-Token': token },
    body: JSON.stringify({
      command: 'Apenas revise o projeto.',
      options: { pushToGithub: 'true', skipGithubFetch: true, enableAiAnalysis: false, enableCodeGeneration: false }
    })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.result.githubSummary, null);
});
