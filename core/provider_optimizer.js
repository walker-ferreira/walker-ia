/**
 * Provider Optimizer (Fase 8.1 — Otimização de Provedores IA)
 *
 * - Registra provedores OpenAI-compatible em runtime (sem reiniciar).
 * - Detecta provedores gratuitos e prioriza.
 * - Rastreia limites/créditos esgotados por provedor.
 * - Fornece seleção automática do melhor modelo (AUTO FREE).
 * - Respeita hardware local (Ollama) via vramBudget.
 */

const FREE_PROVIDERS = new Set(['freellm', 'groq', 'openrouter', 'cerebras', 'nvidia', 'ollama']);

// Registry de provedores custom OpenAI-compatible (runtime)
const customProviders = new Map();

// Estado de limites/créditos por provedor: provider -> { limited, reason, until }
const limitState = new Map();

/** Registra provedor OpenAI-compatible em runtime. */
export function registerOpenAICompatible({ id, label, baseUrl, apiKey, model }) {
  if (!id || !baseUrl) return { ok: false, error: 'id e baseUrl obrigatorios' };
  const envBase = `CUSTOM_${id.toUpperCase()}_BASE_URL`;
  const envKey = `CUSTOM_${id.toUpperCase()}_API_KEY`;
  const envModel = `CUSTOM_${id.toUpperCase()}_MODEL`;
  process.env[envBase] = baseUrl;
  if (apiKey) process.env[envKey] = apiKey;
  if (model) process.env[envModel] = model;
  customProviders.set(id, { id, label: label || id, baseUrl, model: model || '', keyEnv: envKey, free: false });
  return { ok: true, id, baseUrl };
}

export function listCustomProviders() {
  return [...customProviders.values()].map(p => ({ id: p.id, label: p.label, baseUrl: p.baseUrl, free: p.free }));
}

export function isFreeProvider(providerId) {
  return FREE_PROVIDERS.has(providerId) || customProviders.get(providerId)?.free === true;
}

/** Marca provedor com limite/crédito esgotado (temporário). */
export function markLimited(providerId, reason, cooldownMs = 10 * 60 * 1000) {
  limitState.set(providerId, { limited: true, reason, until: Date.now() + cooldownMs });
  return { ok: true, providerId, reason };
}

export function isLimited(providerId) {
  const s = limitState.get(providerId);
  if (!s) return false;
  if (Date.now() > s.until) { limitState.delete(providerId); return false; }
  return true;
}

export function getLimitState(providerId) {
  return limitState.get(providerId) || null;
}

/** Detecta se erro indica limite/crédito esgotado. */
export function detectLimitError(err) {
  const msg = String(err?.message || err || '');
  if (/insufficient_quota|no credits|credit.*exhaust|billing|payment required|402/i.test(msg)) return 'credits';
  if (/quota.*exceed|exceeded.*quota|usage limit|daily limit/i.test(msg)) return 'usage';
  if (/429|rate limit|too many requests/i.test(msg)) return 'rate';
  return null;
}

/**
 * Seleciona o melhor provedor/modelo disponivel respeitando:
 * - freeOnly (AUTO FREE): so gratuitos
 * - limites marcados
 * - hardware (Ollama so se VRAM suficiente)
 */
export function selectBestProvider(providerStatus = {}, { freeOnly = false, vramUsableMB = 0 } = {}) {
  const candidates = [];
  for (const [id, st] of Object.entries(providerStatus)) {
    if (!st.configured) continue;
    if (freeOnly && !isFreeProvider(id)) continue;
    if (isLimited(id)) continue;
    // Ollama: exige VRAM minima para nao travar (8GB RAM / RTX 3050 6GB)
    if (id === 'ollama' && vramUsableMB > 0 && vramUsableMB < 2048) continue;
    candidates.push({ provider: id, model: st.defaultModel, latencyMs: st.latencyMs, free: isFreeProvider(id) });
  }
  // Ordena: gratuitos primeiro (se freeOnly ja filtrado), menor latencia
  candidates.sort((a, b) => (a.latencyMs || 9999) - (b.latencyMs || 9999));
  return candidates[0] || null;
}

export default {
  registerOpenAICompatible, listCustomProviders, isFreeProvider,
  markLimited, isLimited, getLimitState, detectLimitError, selectBestProvider
};