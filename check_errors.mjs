import { chromium } from 'playwright';

async function checkErrors() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  
  const errors = [];
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('pageerror', err => errors.push(err.message));
  
  await page.goto('http://127.0.0.1:3750', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(5000);
  
  console.log('Console errors after 5s:');
  errors.forEach(e => console.log('  -', e));
  
  // Check if welcome screen is visible
  const welcome = await page.locator('text=WALKER IA').first();
  console.log('Welcome screen visible:', await welcome.count() > 0);
  
  // Check sidebar buttons
  const sidebarButtons = await page.locator('nav button[aria-label]').all();
  console.log('Sidebar buttons found:', sidebarButtons.length);
  for (const btn of sidebarButtons.slice(0, 10)) {
    const ariaLabel = await btn.getAttribute('aria-label');
    console.log('  -', ariaLabel);
  }
  
  await browser.close();
}

checkErrors().catch(console.error);