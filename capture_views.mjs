import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

async function captureAllViews() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  
  await page.goto('http://127.0.0.1:3750', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);
  
  const screenshotsDir = 'C:/Users/IZAEL SOUZA/.gemini/antigravity/scratch/nexus-ai/validation_screenshots';
  if (!fs.existsSync(screenshotsDir)) fs.mkdirSync(screenshotsDir, { recursive: true });
  
  // Helper to click a nav button by aria-label
  async function clickNav(ariaLabel) {
    // Click the nav button directly - sidebar should be expanded by default on desktop
    const btn = page.locator(`nav button[aria-label="${ariaLabel}"]`).first();
    if (await btn.count() > 0) {
      await btn.click({ timeout: 5000 });
      await page.waitForTimeout(1500);
      return true;
    }
    return false;
  }
  
  const views = [
    { name: 'chat', ariaLabel: 'Chat' },
    { name: 'editor', ariaLabel: 'Editor' },
    { name: 'browser', ariaLabel: 'Navegador' },
    { name: 'studio', ariaLabel: 'Creative Studio' },
    { name: 'game', ariaLabel: 'Game Engine' },
    { name: 'view3d', ariaLabel: '3D Viewer' },
    { name: 'models', ariaLabel: 'Modelos / APIs' },
    { name: 'audit', ariaLabel: 'Auditoria' },
    { name: 'settings', ariaLabel: 'Configurações' },
    { name: 'dashboard', ariaLabel: 'Dashboard' },
    { name: 'autonomous', ariaLabel: 'Autonomia' },
    { name: 'terminal', ariaLabel: 'Terminal' },
    { name: 'home', ariaLabel: 'Início' },
    { name: 'projects', ariaLabel: 'Projetos' },
    { name: 'files', ariaLabel: 'Arquivos' },
    { name: 'agents', ariaLabel: 'Agentes' },
    { name: 'tasks', ariaLabel: 'Tarefas' },
    { name: 'computer', ariaLabel: 'Computer Use' },
    { name: 'github', ariaLabel: 'GitHub' },
  ];
  
  for (const view of views) {
    try {
      const clicked = await clickNav(view.ariaLabel);
      if (!clicked) {
        console.log(`⚠️  ${view.name}: button not found (aria-label: "${view.ariaLabel}")`);
        continue;
      }
      
      const screenshotPath = path.join(screenshotsDir, `${view.name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`✅ ${view.name}: captured`);
      
    } catch (e) {
      console.log(`❌ ${view.name}: ${e.message}`);
    }
  }
  
  console.log('\nConsole errors:', errors.length > 0 ? errors : '(none)');
  await browser.close();
}

captureAllViews().catch(console.error);