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

// vai ao editor
await page.locator('nav button').nth(1).click();
await page.waitForTimeout(500);

// clica no primeiro arquivo do explorer (coluna esquerda)
const fileBtn = page.locator('button:has-text("PROJECT_STATUS.md")').first();
let opened = false;
try {
  await fileBtn.click({ timeout: 5000 });
  opened = true;
} catch {
  // fallback: clica no primeiro item do explorer
  const items = page.locator('button:has-text("src"), button:has-text("data")');
  try { await items.first().click({ timeout: 3000 }); } catch {}
}
await page.waitForTimeout(1500);

const tabCount = await page.evaluate(() => {
  // abas do editor ficam na barra superior do editor
  return document.body.innerText.includes('Salvar');
});
await page.screenshot({ path: path.join(SHOTS, 'react-editor-multitab.png') });
console.log('editor abriu arquivo:', opened, '| barra salvar visivel:', tabCount);
console.log('pageErrors:', pageErrors.length ? pageErrors.join(' | ') : '(nenhum)');
fs.writeFileSync(path.join(SHOTS, 'react_editor_report.json'), JSON.stringify({ opened, tabCount, pageErrors }, null, 2));
await browser.close();
process.exit(pageErrors.length === 0 ? 0 : 1);