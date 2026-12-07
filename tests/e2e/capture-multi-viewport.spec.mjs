import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const VIEWPORTS = [
  { name: '1366x768', width: 1366, height: 768 },
  { name: '1600x900', width: 1600, height: 900 },
  { name: '1920x1080', width: 1920, height: 1080 },
];

const OUTPUT_DIR = path.join(process.cwd(), 'tests', 'screenshots', 'redesign', 'multi-viewport');

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

for (const vp of VIEWPORTS) {
  test.describe(`WALKER IA V10.2 - ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });
    test.setTimeout(120000);

    test('Capture main views', async ({ page }) => {
      const token = process.env.WALKER_TOKEN || 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';
      const baseURL = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750';

      await page.goto(baseURL, { waitUntil: 'networkidle' });
      await expect(page.locator('strong.wordmark-walker').first()).toBeVisible({ timeout: 15000 });

      async function captureView(name, buttonName) {
        const expandBtn = page.getByLabel('Expandir navegação');
        if (await expandBtn.isVisible()) {
          await expandBtn.click();
          await page.waitForTimeout(200);
        }

        await page.evaluate(() => {
          const scrollDiv = document.querySelector('.studio-navigation .flex-1.min-h-0.overflow-auto');
          if (scrollDiv) scrollDiv.scrollTop = scrollDiv.scrollHeight;
        });
        await page.waitForTimeout(300);

        await page.evaluate((label) => {
          const btn = document.querySelector(`button[aria-label="${label}"]`);
          if (btn) {
            btn.scrollIntoView({ behavior: 'auto', block: 'center' });
            btn.click();
          }
        }, buttonName);
        await page.waitForTimeout(500);

        const filename = `${vp.name}-${name}.png`;
        await page.screenshot({ path: path.join(OUTPUT_DIR, filename), fullPage: true });
        console.log(`✓ Captured: ${filename}`);
      }

      await page.screenshot({ path: path.join(OUTPUT_DIR, `${vp.name}-01-main-view.png`), fullPage: true });
      console.log(`✓ Captured: ${vp.name}-01-main-view.png`);

      await captureView('02-chat-view', 'Conversas');
      await captureView('03-dashboard', 'Dashboard');
      await captureView('04-files', 'Arquivos');
      await captureView('05-editor', 'Editor');
      await captureView('06-terminal', 'Terminal');
      await captureView('07-agents', 'Agentes');
      await captureView('08-execution-plan', 'Plano de Execução');
      await captureView('09-models-apis', 'Modelos e APIs');
      await captureView('10-creative-studio', 'Creative Studio');
      await captureView('11-game-studio', 'Game Studio');
      await captureView('12-projects', 'Projetos');
      await captureView('13-diagnostics', 'Diagnóstico');
      await captureView('14-audit', 'Auditoria');
      await captureView('15-settings', 'Configurações');
      await captureView('16-browser', 'Navegador');
      await captureView('17-computer-use', 'Computer Use');
      await captureView('18-github', 'GitHub');
      await captureView('19-memory', 'Memória');
      await captureView('20-autonomy', 'Autônomo');
      await captureView('21-tasks', 'Tarefas');
    });
  });
}