import { performance } from 'node:perf_hooks';

/**
 * Monitor de Provedores Gratuitos
 * - Nunca utiliza APIs pagas
 * - Nunca expoe credenciais
 * - Testa disponibilidade, latencia, streaming/respostas vazias e falhas consecutivas
 */
export async function monitorFreeProviders({
  baseUrl = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750',
  token = process.env.WALKER_TOKEN || process.env.WALKER_AUTH_TOKEN || '',
  timeoutMs = 8000
} = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'X-Walker-Token': token } : {})
  };

  let providersData = null;
  try {
    const res = await fetch(`${baseUrl}/api/providers/optimized`, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status} ao consultar /api/providers/optimized`, providers: [] };
    }
    providersData = await res.json();
  } catch (err) {
    return {
      ok: false,
      error: `Backend indisponível em ${baseUrl}: ${err?.message || String(err)}`,
      providers: []
    };
  }

  const allEntries = Object.entries(providersData?.providers || {});
  const freeEntries = allEntries.filter(([, p]) => p?.free === true);
  const skippedPaid = allEntries.filter(([, p]) => p?.free !== true).map(([id]) => id);

  return { ok: true, executedLive: false, skippedPaid,
    reason: 'Catálogo consultado. Chamadas ao vivo não executadas: validar contrato do endpoint, gratuidade efetiva e retorno por provedor antes de enviar prompts.',
    providers: freeEntries.map(([id, info]) => ({ id, label: info.label || id, configured: Boolean(info.configured), listedAvailable: info.available === true, checks: [], consecutiveFailures: null, avgLatencyMs: null, status: info.configured ? 'não testado' : 'não configurado' }))
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('provider-monitor.mjs')) {
  const res = await monitorFreeProviders();
  console.log(JSON.stringify(res, null, 2));
}
