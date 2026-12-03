import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const MENUS = [
  ['orchestrator', 'Visão Geral'],
  ['chat', 'Agentes'],
  ['ai', 'Modelos / APIs'],
  ['projects', 'GitHub'],
  ['tools', 'Ferramentas'],
  ['audit', 'Auditoria'],
  ['dashboard', 'Dashboard'],
  ['studio', 'Studio'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const consoleErrors = [];
const pageErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1500);

// Verifica se switchTab existe
const hasSwitch = await page.evaluate(() => typeof window.switchTab === 'function');
console.log('switchTab definida:', hasSwitch);

// Testa cada menu
const results = [];
for (const [id, label] of MENUS) {
  let clicked = false, panelActive = false, visibleText = '';
  try {
    const btn = page.locator(`.tab-btn[data-tab="${id}"]`);
    await btn.click({ timeout: 5000 });
    clicked = true;
    await page.waitForTimeout(800);
    panelActive = await page.evaluate((tid) => {
      const p = document.getElementById(`tab-${tid}`);
      return p && p.classList.contains('active');
    }, id);
    visibleText = await page.evaluate((tid) => {
      const p = document.getElementById(`tab-${tid}`);
      return p ? (p.innerText || '').trim().slice(0, 60) : '';
    }, id);
    await page.screenshot({ path: path.join(SHOTS, `tab-${id}.png`) });
  } catch (e) {
    visibleText = 'ERRO: ' + e.message.slice(0, 80);
  }
  results.push({ id, label, clicked, panelActive, visibleText });
}

// Captura texto "svg" indevido nos nav
const svgTextIssue = await page.evaluate(() => {
  const items = [...document.querySelectorAll('.nav-item')];
  return items.filter(b => /(^|\s)svg(\s|$)/i.test(b.innerText)).map(b => b.innerText.trim());
});

console.log('\n=== RESULTADOS ===');
for (const r of results) {
  console.log(`${r.panelActive ? 'OK ' : 'FALHA'} [${r.id}] ${r.label} | clicou=${r.clicked} painelAtivo=${r.panelActive} | texto="${r.visibleText}"`);
}
console.log('\n=== ERROS CONSOLE ===');
console.log(consoleErrors.length ? consoleErrors.slice(0, 15).join('\n') : '(nenhum)');
console.log('\n=== ERROS PAGE ===');
console.log(pageErrors.length ? pageErrors.slice(0, 15).join('\n') : '(nenhum)');
console.log('\n=== TEXTO SVG INDEVIDO ===');
console.log(svgTextIssue.length ? JSON.stringify(svgTextIssue) : '(nenhum)');

fs.writeFileSync(path.join(SHOTS, 'report.json'), JSON.stringify({ hasSwitch, results, consoleErrors, pageErrors, svgTextIssue }, null, 2));

await browser.close();

const failed = results.filter(r => !r.panelActive).length + (hasSwitch ? 0 : 1);
console.log(`\nTOTAL FALHAS: ${failed}`);
process.exit(failed > 0 ? 1 : 0);