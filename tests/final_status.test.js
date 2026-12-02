import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveFinalStatus } from '../core/pipeline_verdict.js';

/**
 * Fase 4.3 — "o pipeline declarava funcionalidades concluídas sem integração
 * funcional". O status final agora deriva só de evidências reais.
 */

test('status failed quando o compilador oficial rejeita arquivo', () => {
  const v = deriveFinalStatus({ failedTests: 1 });
  assert.equal(v.finalStatus, 'failed');
  assert.match(v.failureReason, /compilador oficial/);
  assert.equal(v.note, null);
});

test('status partial com apontamento crítico não resolvido', () => {
  const v = deriveFinalStatus({ unresolvedBlocking: [{ file: 'a', line: 1, message: 'x' }] });
  assert.equal(v.finalStatus, 'partial');
  assert.match(v.failureReason, /crítico/);
});

test('status partial quando a geração de código falha', () => {
  const v = deriveFinalStatus({ codeGeneration: { ok: false, error: 'provedor indisponível' } });
  assert.equal(v.finalStatus, 'partial');
  assert.match(v.failureReason, /provedor indisponível/);
});

test('status partial quando o push solicitado é bloqueado na validação', () => {
  const v = deriveFinalStatus({ pushBlocked: true, pushBlockReason: 'Validação Luau falhou' });
  assert.equal(v.finalStatus, 'partial');
  assert.equal(v.failureReason, 'Validação Luau falhou');
});

test('status success com avisos pendentes (registrados em note, sem bloquear)', () => {
  const v = deriveFinalStatus({ unresolvedWarnings: 3 });
  assert.equal(v.finalStatus, 'success');
  assert.equal(v.failureReason, null);
  assert.match(v.note, /3 aviso/);
});

test('status success limpo sem pendências', () => {
  const v = deriveFinalStatus({});
  assert.equal(v.finalStatus, 'success');
  assert.equal(v.failureReason, null);
  assert.equal(v.note, null);
});

test('evidência mais grave tem precedência (failed > partial)', () => {
  const v = deriveFinalStatus({ failedTests: 2, unresolvedBlocking: [{ file: 'a' }], pushBlocked: true });
  assert.equal(v.finalStatus, 'failed');
});
