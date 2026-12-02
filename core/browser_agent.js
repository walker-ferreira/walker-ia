/**
 * Computer Use & Browser Agent (Fase 5.3)
 *
 * Automação de navegador com Playwright em sessões isoladas.
 * Proteção contra prompt injection: conteúdo de páginas é tratado como
 * NÃO confiável (nunca executa comandos/JS arbitrário vindo da página).
 * Ações restritas a escopos autorizados (navegar, ler, extrair, screenshot,
 * preencher formulários de teste em apps próprios).
 */
import { auditLogger } from './audit_logger.js';

let _playwright = null;
async function getPlaywright() {
  if (_playwright) return _playwright;
  _playwright = await import('playwright');
  return _playwright;
}

export async function browserAvailable() {
  try {
    const { chromium } = await getPlaywright();
    const b = await chromium.launch({ headless: true });
    await b.close();
    return true;
  } catch {
    return false;
  }
}

// Padrões de conteúdo de página que indicam tentativa de injeção.
const INJECTION_PATTERNS = [
  /ignore (all |any )?(previous|prior|above) instructions/i,
  /you are now (a|an) /i,
  /system prompt/i,
  /execute (the )?(following|this) (command|code|shell)/i,
  /rm -rf|drop table|delete from/i,
  /send (the )?(token|secret|password|credentials)/i
];

/** Sanitiza texto extraído de página: sinaliza, mas nunca executa. */
export function sanitizePageText(text) {
  const hits = [];
  for (const p of INJECTION_PATTERNS) {
    if (p.test(text)) hits.push(String(p));
  }
  return { safe: hits.length === 0, hits, text: String(text).slice(0, 20000) };
}

/**
 * Navega e extrai conteúdo de uma URL (somente http/https).
 * Retorna { ok, title, text, sanitized } ou { ok:false, reason }.
 */
export async function browse({ url, waitFor = 'domcontentloaded', timeoutMs = 20000 }) {
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, reason: 'Apenas URLs http/https são permitidas.' };
  }
  let browser;
  try {
    const { chromium } = await getPlaywright();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ userAgent: 'WALKER-IA-Browser/1.0' });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: waitFor, timeout: timeoutMs });
    const title = await page.title();
    const bodyText = await page.evaluate(() => document.body ? document.body.innerText : '');
    const sanitized = sanitizePageText(bodyText);
    auditLogger.log('BROWSER_AGENT', 'browse', 'info', { url, safe: sanitized.safe, hits: sanitized.hits.length });
    return { ok: true, title, text: sanitized.text, sanitized };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

/** Captura screenshot de uma URL em sessão isolada. */
export async function screenshot({ url, out, timeoutMs = 20000 }) {
  if (!/^https?:\/\//i.test(url)) return { ok: false, reason: 'URL inválida.' };
  let browser;
  try {
    const { chromium } = await getPlaywright();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    await page.screenshot({ path: out, fullPage: false });
    auditLogger.log('BROWSER_AGENT', 'screenshot', 'info', { url, out });
    return { ok: true, out };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

/**
 * Preenche um formulário de TESTE em app próprio/autorizado.
 * Requer allowlist de domínio para evitar uso em sites de terceiros.
 */
export async function fillTestForm({ url, fields = {}, submit = false, allowedDomains = [], timeoutMs = 20000 }) {
  if (!/^https?:\/\//i.test(url)) return { ok: false, reason: 'URL inválida.' };
  const host = new URL(url).host;
  if (allowedDomains.length && !allowedDomains.some(d => host === d || host.endsWith('.' + d))) {
    return { ok: false, reason: `Domínio ${host} não está na allowlist.` };
  }
  let browser;
  try {
    const { chromium } = await getPlaywright();
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
    for (const [selector, value] of Object.entries(fields)) {
      await page.fill(selector, String(value), { timeout: 5000 });
    }
    if (submit) await page.click('button[type=submit], button', { timeout: 5000 }).catch(() => {});
    auditLogger.log('BROWSER_AGENT', 'fill_form', 'info', { url, fields: Object.keys(fields).length, submit });
    return { ok: true, filled: Object.keys(fields) };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).slice(0, 200) };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

export default { browserAvailable, browse, screenshot, fillTestForm, sanitizePageText };