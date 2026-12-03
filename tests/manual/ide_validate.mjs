import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEWS = [
  ['chat', 'Chat'],
  ['editor', 'Editor'],
  ['browser', 'Navegador'],
  ['studio', 'Studio'],
  ['view3d', '3D'],
  ['models', 'Modelos/APIs'],
  ['audit', 'Auditoria'],
  ['settings', 'Configuracoes'],
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

const consoleErrors = [];
const pageErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1800);

const hasSwitch = await page.evaluate(() => typeof window.switchView === 'function');
console.log('switchView definida:', hasSwitch);
const hasLucide = await page.evaluate(() => !!window.lucide);
console.log('lucide carregado:', hasLucide);

const results = [];
for (const [id, label] of VIEWS) {
  let clicked = false, viewActive = false, visibleText = '';
  try {
    const btn = page.locator(`.rail-btn[data-view="${id}"]`);
    await btn.click({ timeout: 5000 });
    clicked = true;
    await page.waitForTimeout(700);
    viewActive = await page.evaluate((vid) => {
      const p = document.getElementById(`view-${vid}`);
      return p && p.classList.contains('active');
    }, id);
    visibleText = await page.evaluate((vid) => {
      const p = document.getElementById(`view-${vid}`);
      return p ? (p.innerText || '').trim().slice(0, 60) : '';
    }, id);
    await page.screenshot({ path: path.join(SHOTS, `view-${id}.png`) });
  } catch (e) {
    visibleText = 'ERRO: ' + e.message.slice(0, 80);
  }
  results.push({ id, label, clicked, viewActive, visibleText });
}

await page.screenshot({ path: path.join(SHOTS, 'ide-1920x1080.png') });

const metrics = await page.evaluate(() => ({
  cpu: document.getElementById('m-cpu')?.textContent,
  ram: document.getElementById('m-ram')?.textContent,
  gpu: document.getElementById('m-gpu')?.textContent,
  api: document.getElementById('m-api')?.textContent,
  tok: document.getElementById('m-tok')?.textContent,
}));

console.log('\n=== RESULTADOS ===');
for (const r of results) {
  console.log(`${r.viewActive ? 'OK ' : 'FALHA'} [${r.id}] ${r.label} | clicou=${r.clicked} viewAtiva=${r.viewActive} | texto="${r.visibleText}"`);
}
console.log('\n=== METRICAS TOPBAR ===');
console.log(JSON.stringify(metrics));
console.log('\n=== ERROS CONSOLE ===');
console.log(consoleErrors.length ? consoleErrors.slice(0, 15).join('\n') : '(nenhum)');
console.log('\n=== ERROS PAGE ===');
console.log(pageErrors.length ? pageErrors.slice(0, 15).join('\n') : '(nenhum)');

fs.writeFileSync(path.join(SHOTS, 'ide_report.json'), JSON.stringify({ hasSwitch, hasLucide, results, metrics, consoleErrors, pageErrors }, null, 2));

await browser.close();

const failed = results.filter(r => !r.viewActive).length + (hasSwitch ? 0 : 1);
console.log(`\nTOTAL FALHAS: ${failed}`);
process.exit(failed > 0 ? 1 : 0);