/**
 * Desafio D — Identificar e corrigir erro introduzido (workspace isolado).
 * Introduz um bug determinístico (chamadas de método com sintaxe quebrada)
 * e deixa o Self-Healing do Walker corrigir. Kilo observa.
 * Uso: node tests/manual/challenge_d.mjs
 */
import '../../core/config.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ContextBus } from '../../core/context_bus.js';
import { SelfHealingCycle } from '../../core/self_healing.js';
import { LuauAnalyzer } from '../../roblox/luau_analyzer.js';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'walker-challengeD-'));
const buggy = `--!strict\nlocal Players = game:GetService("Players")\nPlayers:connect(function() end)\nreturn Players\n`;
const file = path.join(tmp, 'Buggy.luau');
fs.writeFileSync(file, buggy);
console.log('=== DESAFIO D — Corrigir bug introduzido ===');
console.log('Arquivo com bug:', file);

const ctx = new ContextBus();
ctx.setFile('Buggy.luau', buggy);
const before = await LuauAnalyzer.analyzeOfficial(buggy, 'Buggy.luau');
const beforeErr = (before.issues || before.errors || []).filter(i => (i.severity || i.type) === 'error').length;
console.log('Erros ANTES:', beforeErr);

const cycle = new SelfHealingCycle({ contextBus: ctx, maxAttempts: 3 });
const heal = await cycle.heal([{ testName: 'Validação: Buggy.luau', passed: false }]);
console.log('Heal:', JSON.stringify({ healed: heal.healed, attempts: heal.attempts, fixedFiles: heal.fixedFiles }));

const after = await LuauAnalyzer.analyzeOfficial(ctx.getFile('Buggy.luau'), 'Buggy.luau');
const afterErr = (after.issues || after.errors || []).filter(i => (i.severity || i.type) === 'error').length;
console.log('Erros DEPOIS:', afterErr);
const changed = ctx.getFile('Buggy.luau') !== buggy;
console.log('Arquivo alterado:', changed);
console.log('Resultado:', heal.healed && changed ? 'BUG CORRIGIDO (self-healing aplicou correção)' : 'bug persiste');
console.log('=== FIM ===');