import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots', 'redesign');
fs.mkdirSync(SHOTS, { recursive: true });

const VIEWS = ['chat','editor','browser','studio','view3d','models','audit','settings'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', e => errors.push('PAGE: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

await page.goto(BASE, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(2000);

const hasSwitch = await page.evaluate(() => typeof window.switchView === 'function');
console.log('switchView definida:', hasSwitch);

// screenshot da tela inicial (chat)
await page.screenshot({ path: path.join(SHOTS, '00-initial-1920x1080.png') });

const results = [];
for (const v of VIEWS) {
  let active = false, txt = '';
  try {
    await page.locator(`.rail-btn[data-view="${v}"]`).click({ timeout: 5000 });
    await page.waitForTimeout(900);
    active = await page.evaluate((vid) => {
      const p = document.getElementById(`view-${vid}`);
      return p && p.classList.contains('active');
    }, v);
    txt = await page.evaluate((vid) => {
      const p = document.getElementById(`view-${vid}`);
      return p ? (p.innerText || '').trim().slice(0, 50) : '';
    }, v);
    await page.screenshot({ path: path.join(SHOTS, `view-${v}.png`) });
  } catch (e) { txt = 'ERRO: ' + e.message.slice(0,60); }
  results.push({ v, active, txt });
}

// executa tarefa autonoma real pelo chat
let autonomous = null;
try {
  await page.locator('.rail-btn[data-view="chat"]').click({ timeout: 5000 });
  await page.fill('#chat-input', 'crie um modelo 3d cubo');
  await page.click('.chat-input-bar .btn-neon');
  await page.waitForTimeout(8000);
  autonomous = await page.evaluate(() => {
    const msgs = [...document.querySelectorAll('#chat-box .chat-msg.assistant')];
    return msgs.slice(-2).map(m => m.innerText.slice(0, 120));
  });
  await page.screenshot({ path: path.join(SHOTS, 'autonomous-task.png') });
} catch (e) { autonomous = ['ERRO: ' + e.message.slice(0,80)]; }

console.log('\n=== VIEWS ===');
for (const r of results) console.log(`${r.active?'OK ':'FALHA'} [${r.v}] -> "${r.txt}"`);
console.log('\n=== AUTONOMOUS ===');
console.log(autonomous ? autonomous.join('\n---\n') : '(sem resposta)');
console.log('\n=== ERROS ===');
console.log(errors.length ? errors.slice(0,15).join('\n') : '(nenhum)');

fs.writeFileSync(path.join(SHOTS,'report.json'), JSON.stringify({hasSwitch,results,autonomous,errors},null,2));
await browser.close();
const failed = results.filter(r=>!r.active).length + (hasSwitch?0:1);
console.log('\nTOTAL FALHAS:', failed);
process.exit(failed>0?1:0);