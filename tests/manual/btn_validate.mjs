import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push('PAGE: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'load', timeout: 25000 }).catch(() => {});
await page.waitForTimeout(1200);

// Para cada aba, clica e tenta clicar o primeiro botao de acao do painel
const tabs = ['orchestrator','chat','ai','projects','tools','audit','dashboard','studio'];
const results = [];
for (const id of tabs) {
  await page.locator(`.tab-btn[data-tab="${id}"]`).click({ timeout: 5000 });
  await page.waitForTimeout(600);
  // encontra botao de acao (nao nav-item) dentro do painel
  const btnInfo = await page.evaluate((tid) => {
    const panel = document.getElementById(`tab-${tid}`);
    if (!panel) return { found: false };
    const btns = [...panel.querySelectorAll('button')].filter(b => b.offsetParent !== null);
    return { found: btns.length > 0, count: btns.length, label: btns[0] ? btns[0].innerText.trim().slice(0,30) : '' };
  }, id);
  let clicked = false, clickErr = '';
  if (btnInfo.found) {
    try {
      await page.locator(`#tab-${id} button`).first().click({ timeout: 4000 });
      clicked = true;
      await page.waitForTimeout(700);
    } catch (e) { clickErr = e.message.slice(0,60); }
  }
  await page.screenshot({ path: path.join(SHOTS, `btn-${id}.png`) });
  results.push({ id, btnFound: btnInfo.found, btnCount: btnInfo.count, btnLabel: btnInfo.label, clicked, clickErr });
}

console.log('=== BOTOES POR ABA ===');
for (const r of results) console.log(`${r.btnFound?'OK ':'-- '} [${r.id}] botao="${r.btnLabel}" clicou=${r.clicked} ${r.clickErr}`);
console.log('\n=== ERROS ===');
console.log(errors.length ? errors.slice(0,15).join('\n') : '(nenhum)');
fs.writeFileSync(path.join(SHOTS,'buttons.json'), JSON.stringify({results,errors},null,2));
await browser.close();
process.exit(errors.length>0?1:0);