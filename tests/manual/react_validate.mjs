import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3750/';
const SHOTS = path.join(process.cwd(), 'tests', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const RESOLUTIONS = [
  [1920, 1080],
  [1600, 900],
  [1366, 768]
];

const browser = await chromium.launch();
const allResults = [];

for (const [w, h] of RESOLUTIONS) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(e.message));

  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const hasRoot = await page.evaluate(() => !!document.getElementById('root')?.children.length);
  const hasWelcome = await page.evaluate(() => /WALKER/.test(document.body.innerText));
  const railCount = await page.evaluate(() => document.querySelectorAll('nav button').length);

  await page.screenshot({ path: path.join(SHOTS, `react-${w}x${h}.png`) });

  // clica em cada view da rail
  const views = ['chat', 'editor', 'browser', 'studio', 'view3d', 'models', 'audit', 'settings'];
  const viewResults = [];
  const labels = ['Chat', 'Editor', 'Navegador', 'Studio', '3D', 'Modelos', 'Auditoria', 'Config'];
  for (let i = 0; i < views.length; i++) {
    try {
      const btns = page.locator('nav button');
      await btns.nth(i).click({ timeout: 4000 });
      await page.waitForTimeout(600);
      viewResults.push({ view: views[i], ok: true });
    } catch (e) {
      viewResults.push({ view: views[i], ok: false, err: e.message.slice(0, 60) });
    }
  }

  allResults.push({ res: `${w}x${h}`, hasRoot, hasWelcome, railCount, viewResults, consoleErrors, pageErrors });
  console.log(`\n=== ${w}x${h} ===`);
  console.log('root渲染:', hasRoot, '| boas-vindas:', hasWelcome, '| rail botões:', railCount);
  console.log('views:', viewResults.map(v => `${v.ok ? 'OK' : 'FALHA'}(${v.view})`).join(' '));
  console.log('console errors:', consoleErrors.length ? consoleErrors.slice(0, 5).join(' | ') : '(nenhum)');
  console.log('page errors:', pageErrors.length ? pageErrors.slice(0, 5).join(' | ') : '(nenhum)');
  await page.close();
}

fs.writeFileSync(path.join(SHOTS, 'react_report.json'), JSON.stringify(allResults, null, 2));
await browser.close();

const failed = allResults.reduce((a, r) => a + (r.hasRoot ? 0 : 1) + r.viewResults.filter(v => !v.ok).length, 0);
console.log(`\nTOTAL FALHAS: ${failed}`);
process.exit(failed > 0 ? 1 : 0);