import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TEMPLATES, scaffoldProject, scanVulnerabilities } from '../core/fullstack_engine.js';

describe('Full-Stack Engine (Fase 5.4)', () => {
  let tmp;
  before(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fullstack-')); });
  after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} });

  test('4 templates disponíveis', () => {
    assert.ok(Object.keys(TEMPLATES).length >= 4);
  });

  test('scaffold node_api cria arquivos reais e node valida sintaxe', () => {
    const dir = path.join(tmp, 'api');
    const r = scaffoldProject('node_api', dir);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.ok(fs.existsSync(path.join(dir, 'src', 'server.js')));
    assert.ok(fs.existsSync(path.join(dir, 'package.json')));
    // node --check valida sintaxe real
    assert.doesNotThrow(() => execFileSync('node', ['--check', path.join(dir, 'src', 'server.js')], { stdio: 'ignore' }));
    assert.doesNotThrow(() => execFileSync('node', ['--check', path.join(dir, 'tests', 'api.test.js')], { stdio: 'ignore' }));
  });

  test('scaffold static_site gera HTML/CSS/JS', () => {
    const dir = path.join(tmp, 'site');
    const r = scaffoldProject('static_site', dir);
    assert.equal(r.ok, true);
    assert.ok(fs.readFileSync(path.join(dir, 'index.html'), 'utf-8').includes('<!DOCTYPE html>'));
  });

  test('template desconhecido retorna ok:false', () => {
    const r = scaffoldProject('inexistente', path.join(tmp, 'x'));
    assert.equal(r.ok, false);
  });

  test('não sobrescreve diretório não vazio sem force', () => {
    const dir = path.join(tmp, 'api'); // já populado
    const r = scaffoldProject('node_api', dir);
    assert.equal(r.ok, false);
    assert.match(r.reason, /não vazio/);
  });

  test('scanVulnerabilities detecta eval e segredo hardcoded', () => {
    const f = path.join(tmp, 'bad.js');
    fs.writeFileSync(f, 'const x = eval("1+1");\nconst password = "supersecret123";\n');
    const r = scanVulnerabilities(f);
    assert.equal(r.ok, true);
    const ids = r.findings.map(x => x.rule);
    assert.ok(ids.includes('EVAL_USAGE'));
    assert.ok(ids.includes('HARDCODED_SECRET'));
  });

  test('scanVulnerabilities aprova código limpo', () => {
    const f = path.join(tmp, 'good.js');
    fs.writeFileSync(f, 'export const add = (a, b) => a + b;\n');
    const r = scanVulnerabilities(f);
    assert.equal(r.findings.length, 0);
  });
});