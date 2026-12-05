import { chromium } from 'playwright';

async function testViewsSequentially() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  
  await page.goto('http://127.0.0.1:3750', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);
  
  console.log('Initial errors:', errors.length);
  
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
  ];
  
  for (const view of views) {
    errors.length = 0; // Clear errors
    const btn = page.locator(`nav button[aria-label="${view.ariaLabel}"]`).first();
    if (await btn.count() > 0) {
      await btn.click({ timeout: 5000 });
      await page.waitForTimeout(2000);
      console.log(`\n${view.name}: errors =`, errors.length);
      errors.forEach(e => console.log('  -', e.substring(0, 200)));
    } else {
      console.log(`\n${view.name}: button not found`);
    }
  }
  
  await browser.close();
}

testViewsSequentially().catch(console.error);