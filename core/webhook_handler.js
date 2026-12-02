import crypto from 'node:crypto';
import { eventBus } from './events.js';
import { auditLogger } from './audit_logger.js';

/**
 * GitHub Webhook Handler (Fase 4.5)
 *
 * Recebe e valida webhooks do GitHub (HMAC SHA-256).
 * Eventos suportados: ping, push, pull_request, check_run, check_suite.
 * Nunca executa código arbitrário — apenas emite eventos internos.
 */

export function verifyWebhookSignature(payload, signature, secret) {
  if (!signature || !secret) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function parseWebhookEvent(headers, payload) {
  const eventName = headers['x-github-event'] || headers['X-GitHub-Event'] || 'unknown';
  const deliveryId = headers['x-github-delivery'] || headers['X-GitHub-Delivery'] || 'n/a';
  let data;
  try {
    data = JSON.parse(payload);
  } catch {
    return { eventName, deliveryId, error: 'JSON inválido.' };
  }

  let summary = eventName;
  switch (eventName) {
    case 'ping':
      summary = `Ping recebido de ${data.zen || 'GitHub'}`;
      break;
    case 'push':
      summary = `Push em ${data.repository?.full_name || '?'} (${data.ref || '?'}): ${data.commits?.length || 0} commit(s)`;
      break;
    case 'pull_request':
      summary = `PR #${data.pull_request?.number || '?'} ${data.action} em ${data.repository?.full_name || '?'}`;
      break;
    case 'check_run':
      summary = `Check run '${data.check_run?.name || '?'}' ${data.action}: ${data.check_run?.conclusion || data.check_run?.status || '?'}`;
      break;
    case 'check_suite':
      summary = `Check suite ${data.action}: ${data.check_suite?.conclusion || data.check_suite?.status || '?'}`;
      break;
    default:
      summary = `Evento '${eventName}' recebido`;
  }

  return { eventName, deliveryId, summary, data };
}

export function handleWebhook({ headers, payload, secret }) {
  // Verificação de assinatura é obrigatória quando secret está configurado
  if (secret) {
    const sig = headers['x-hub-signature-256'] || headers['X-Hub-Signature-256'];
    if (!verifyWebhookSignature(payload, sig, secret)) {
      auditLogger.log('WEBHOOK', 'signature_invalid', 'failure', { deliveryId: headers['x-github-delivery'] });
      return { ok: false, reason: 'Assinatura inválida.' };
    }
  }

  const event = parseWebhookEvent(headers, payload);
  auditLogger.log('WEBHOOK', event.eventName, 'info', { deliveryId: event.deliveryId, summary: event.summary });
  eventBus.emitEvent('github:webhook', event);

  return { ok: true, ...event };
}

export default { verifyWebhookSignature, parseWebhookEvent, handleWebhook };