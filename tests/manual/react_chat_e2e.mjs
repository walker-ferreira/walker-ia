import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(e.message));

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(2000);

// digita e envia mensagem
const ta = page.locator('textarea[placeholder^="Converse com o WALKER"]');
await ta.fill('Responda so: ola walker');
await page.getByRole('button', { name: /Enviar/i }).click();

// aguarda streaming produzir texto (ate 60s)
let got = '';
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(1000);
  const body = await page.evaluate(() => document.body.innerText);
  if (/ola walker|ol[aá] walker|walker/i.test(body) && !/Preparando provedor/.test(body)) {
    // verifica que há mensagem assistant com texto
    const hasAsst = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.md-body')];
      return els.some(e => (e.textContent || '').trim().length > 0);
    });
    if (hasAsst) { got = body.slice(0, 200); break; }
  }
}

await page.screenshot({ path: path.join(SHOTS, 'react-chat-stream.png') });
console.log('STREAM OK:', got.length > 0);
console.log('pageErrors:', pageErrors.length ? pageErrors.join(' | ') : '(nenhum)');
fs.writeFileSync(path.join(SHOTS, 'react_chat_report.json'), JSON.stringify({ got, pageErrors }, null, 2));
await browser.close();
process.exit(got.length > 0 ? 0 : 1);