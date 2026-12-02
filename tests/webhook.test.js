import { test, describe } from 'node:test';
import assert from 'node:assert';
import crypto from 'node:crypto';
import { verifyWebhookSignature, parseWebhookEvent, handleWebhook } from '../core/webhook_handler.js';

describe('GitHub Webhook (Fase 4.5)', () => {
  test('verifyWebhookSignature valida HMAC SHA-256 correto', () => {
    const payload = '{"action":"opened"}';
    const secret = 'mysecret';
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(payload).digest('hex');
    assert.ok(verifyWebhookSignature(payload, sig, secret));
  });

  test('verifyWebhookSignature rejeita assinatura inválida', () => {
    assert.ok(!verifyWebhookSignature('{}', 'sha256=deadbeef', 'secret'));
    assert.ok(!verifyWebhookSignature('{}', '', 'secret'));
  });

  test('parseWebhookEvent identifica push', () => {
    const payload = JSON.stringify({ ref: 'refs/heads/main', commits: [{}, {}], repository: { full_name: 'a/b' } });
    const event = parseWebhookEvent({ 'x-github-event': 'push', 'x-github-delivery': '123' }, payload);
    assert.equal(event.eventName, 'push');
    assert.ok(event.summary.includes('2 commit'));
  });

  test('parseWebhookEvent identifica pull_request', () => {
    const payload = JSON.stringify({ action: 'opened', pull_request: { number: 5 }, repository: { full_name: 'a/b' } });
    const event = parseWebhookEvent({ 'x-github-event': 'pull_request' }, payload);
    assert.ok(event.summary.includes('PR #5'));
  });

  test('handleWebhook rejeita assinatura ausente quando secret configurado', () => {
    const result = handleWebhook({ headers: { 'x-github-event': 'ping' }, payload: '{}', secret: 's' });
    assert.ok(!result.ok);
  });

  test('handleWebhook aceita payload válido sem secret', () => {
    const result = handleWebhook({ headers: { 'x-github-event': 'ping' }, payload: '{"zen":"hi"}', secret: '' });
    assert.ok(result.ok);
    assert.equal(result.eventName, 'ping');
  });
});