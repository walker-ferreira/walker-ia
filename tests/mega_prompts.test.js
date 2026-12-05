import test from 'node:test';
import assert from 'node:assert/strict';
import { MEGA_PROMPTS, MegaPromptBuilder } from '../core/mega_prompts.js';

test('MEGA_PROMPTS contém BASE, MODES, TASKS, SECTIONS', () => {
  assert.ok(MEGA_PROMPTS.BASE);
  assert.ok(MEGA_PROMPTS.MODES);
  assert.ok(MEGA_PROMPTS.TASKS);
  assert.ok(MEGA_PROMPTS.SECTIONS);
});

test('MegaPromptBuilder.build cria prompt base', () => {
  const prompt = MegaPromptBuilder.build();
  assert.ok(prompt.includes('WALKER IA'));
  assert.ok(prompt.includes('pt-BR'));
  assert.ok(prompt.includes('Roblox Studio'));
});

test('MegaPromptBuilder.build com seções customizadas', () => {
  const prompt = MegaPromptBuilder.build(MEGA_PROMPTS.BASE, ['NO_ROBLOX_STUDIO', 'PT_BR']);
  assert.ok(prompt.includes('Nunca sugira abrir o Roblox Studio'));
  assert.ok(prompt.includes('português do Brasil'));
});

test('MegaPromptBuilder.forMode retorna prompt específico do modo', () => {
  const fastPrompt = MegaPromptBuilder.forMode('FAST');
  const ultraPrompt = MegaPromptBuilder.forMode('ULTRA');
  const autoFreePrompt = MegaPromptBuilder.forMode('AUTOFREE');
  
  assert.ok(fastPrompt.includes('velocidade') || fastPrompt.includes('rápido'));
  assert.ok(ultraPrompt.includes('Raciocínio') || ultraPrompt.includes('auditoria'));
  assert.ok(autoFreePrompt.includes('gratuitos') || autoFreePrompt.includes('AUTO FREE'));
});

test('MegaPromptBuilder.forMode com task inclui task prompt', () => {
  const prompt = MegaPromptBuilder.forMode('FAST', 'TOOL_PLANNING');
  assert.ok(prompt.includes('ferramenta') || prompt.includes('tool'));
  assert.ok(prompt.includes('JSON'));
});

test('MegaPromptBuilder.forToolPlanning retorna prompt planejamento', () => {
  const prompt = MegaPromptBuilder.forToolPlanning('FAST');
  assert.ok(prompt.includes('ferramenta') || prompt.includes('tool'));
  assert.ok(prompt.includes('JSON'));
});

test('MegaPromptBuilder.forToolAnalysis retorna prompt análise', () => {
  const prompt = MegaPromptBuilder.forToolAnalysis('FAST');
  assert.ok(prompt.includes('anális') || prompt.includes('resultad'));
});

test('MegaPromptBuilder.forCodeGeneration retorna prompt geração', () => {
  const prompt = MegaPromptBuilder.forCodeGeneration('PRO');
  assert.ok(prompt.includes('código') || prompt.includes('code') || prompt.includes('gerar'));
});

test('MegaPromptBuilder.forCodeReview retorna prompt revisão', () => {
  const prompt = MegaPromptBuilder.forCodeReview('ULTRA');
  assert.ok(prompt.includes('revis') || prompt.includes('review') || prompt.includes('qualidade'));
});

test('MegaPromptBuilder.forSecurityAudit retorna prompt segurança', () => {
  const prompt = MegaPromptBuilder.forSecurityAudit('ULTRA');
  assert.ok(prompt.includes('injection') || prompt.includes('credential') || prompt.includes('segurança'));
});

test('MegaPromptBuilder.forCommandInterpretation retorna prompt comando', () => {
  const prompt = MegaPromptBuilder.forCommandInterpretation();
  assert.ok(prompt.includes('intenção') || prompt.includes('intent'));
  assert.ok(prompt.includes('JSON'));
});

test('MegaPromptBuilder.forModelSelection retorna prompt seleção', () => {
  const prompt = MegaPromptBuilder.forModelSelection();
  assert.ok(prompt.includes('modelo') || prompt.includes('model'));
  assert.ok(prompt.includes('FREE_PRIORITY') || prompt.includes('gratuitos'));
});

test('MegaPromptBuilder.forAutonomyDecision retorna prompt autonomia', () => {
  const prompt = MegaPromptBuilder.forAutonomyDecision();
  assert.ok(prompt.includes('GESTOR DE AUTONOMIA') || prompt.includes('autonomia') || prompt.includes('autonomy'));
  assert.ok(prompt.includes('allow') || prompt.includes('deny') || prompt.includes('approval'));
});

test('MegaPromptBuilder.forMemoryRetrieval retorna prompt memória', () => {
  const prompt = MegaPromptBuilder.forMemoryRetrieval();
  assert.ok(prompt.includes('memória') || prompt.includes('memory') || prompt.includes('contexto'));
});

test('MegaPromptBuilder.forReplanning retorna prompt replanejamento', () => {
  const prompt = MegaPromptBuilder.forReplanning();
  assert.ok(prompt.includes('replan') || prompt.includes('falha') || prompt.includes('alternativa'));
});

test('MEGA_PROMPTS.MODES contém todos os 9 modos', () => {
  const expectedModes = ['AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT', 'AUTOFREE'];
  for (const mode of expectedModes) {
    assert.ok(MEGA_PROMPTS.MODES[mode], `Modo ${mode} ausente`);
  }
});

test('MEGA_PROMPTS.TASKS contém tasks principais', () => {
  const expectedTasks = ['PLANNING', 'TOOL_PLANNING', 'TOOL_ANALYSIS', 'CODE_GENERATION', 'CODE_REVIEW', 'SECURITY_AUDIT', 'ARCHITECTURE_REVIEW', 'FIX_GENERATION', 'TEST_GENERATION', 'GITHUB_PR_REVIEW', 'IMAGE_ANALYSIS', 'DOCUMENT_ANALYSIS', 'COMMAND_INTERPRETATION', 'MODEL_SELECTION', 'AUTONOMY_DECISION', 'MEMORY_RETRIEVAL', 'REPLANNING'];
  for (const task of expectedTasks) {
    assert.ok(MEGA_PROMPTS.TASKS[task], `Task ${task} ausente`);
  }
});

test('MEGA_PROMPTS.SECTIONS contém seções compostas', () => {
  const expectedSections = ['NO_ROBLOX_STUDIO', 'NO_CREDENTIALS', 'PT_BR', 'BE_OBJECTIVE', 'USE_TOOLS', 'FREE_PRIORITY', 'JSON_ONLY', 'STRUCTURED_OUTPUT', 'CRITICAL_THINKING', 'ITERATIVE_REFINEMENT'];
  for (const section of expectedSections) {
    assert.ok(MEGA_PROMPTS.SECTIONS[section], `Seção ${section} ausente`);
  }
});