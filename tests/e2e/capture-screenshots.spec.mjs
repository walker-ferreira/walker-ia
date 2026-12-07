import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const OUTPUT_DIR = path.join(process.cwd(), 'tests', 'screenshots', 'redesign', 'current');

if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

test.describe('WALKER IA V10.2 Redesign - Screenshot Capture', () => {
  test.setTimeout(120000);
  
  test('Capture main views', async ({ page }) => {
    const token = process.env.WALKER_TOKEN || 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';
    const baseURL = process.env.WALKER_BASE_URL || 'http://127.0.0.1:3750';

    await page.goto(baseURL, { waitUntil: 'networkidle' });

    // Wait for app to load
    await expect(page.locator('strong.wordmark-walker').first()).toBeVisible({ timeout: 15000 });

    // Helper to click sidebar item and capture
    async function captureView(name, buttonName) {
      // Ensure sidebar is expanded
      const expandBtn = page.getByLabel('Expandir navegação');
      if (await expandBtn.isVisible()) {
        await expandBtn.click();
        await page.waitForTimeout(200);
      }
      
      // Scroll sidebar to make element visible using JavaScript - target the scrollable div
      await page.evaluate(() => {
        const scrollDiv = document.querySelector('.studio-navigation .flex-1.min-h-0.overflow-auto');
        if (scrollDiv) scrollDiv.scrollTop = scrollDiv.scrollHeight;
      });
      await page.waitForTimeout(300);
      
      // Use JavaScript to find and click the button by aria-label
      await page.evaluate((label) => {
        const btn = document.querySelector(`button[aria-label="${label}"]`);
        if (btn) {
          btn.scrollIntoView({ behavior: 'auto', block: 'center' });
          btn.click();
        } else {
          console.error('Button not found:', label);
          // List all buttons with aria-label for debugging
          const allBtns = document.querySelectorAll('button[aria-label]');
          allBtns.forEach(b => console.log('Found button:', b.getAttribute('aria-label')));
        }
      }, buttonName);
      await page.waitForTimeout(500);
      await page.screenshot({ 
        path: path.join(OUTPUT_DIR, `${name}.png`), 
        fullPage: true 
      });
      console.log(`✓ Captured: ${name}.png`);
    }

    // 1. Main view (Visão geral / Chat)
    await page.screenshot({ path: path.join(OUTPUT_DIR, '01-main-view.png'), fullPage: true });
    console.log('✓ Captured: 01-main-view.png');

    // 2. Chat view (Conversas)
    await captureView('02-chat-view', 'Conversas');

    // 3. Dashboard
    await captureView('03-dashboard', 'Dashboard');

    // 4. Files
    await captureView('04-files', 'Arquivos');

    // 5. Editor
    await captureView('05-editor', 'Editor');

    // 6. Terminal
    await captureView('06-terminal', 'Terminal');

    // 7. Agents
    await captureView('07-agents', 'Agentes');

    // 8. Execution Plan (Plano Execução)
    await captureView('08-execution-plan', 'Plano Execução');

    // 9. Models & APIs
    await captureView('09-models-apis', 'Modelos e APIs');

    // 10. Creative Studio
    await captureView('10-creative-studio', 'Creative Studio');

    // 11. Game Studio
    await captureView('11-game-studio', 'Game Studio');

    // 12. Projects
    await captureView('12-projects', 'Projetos');

    // 13. Diagnostics (NEW - integrated)
    await captureView('13-diagnostics', 'Diagnóstico');

    // 14. Audit
    await captureView('14-audit', 'Auditoria');

    // 15. Settings
    await captureView('15-settings', 'Configurações');

    // 16. Browser
    await captureView('16-browser', 'Navegador');

    // 17. Computer Use
    await captureView('17-computer-use', 'Computer Use');

    // 18. GitHub
    await captureView('18-github', 'GitHub');

    // 19. Memory
    await captureView('19-memory', 'Memória');

    // 20. Autonomy (Autônomo)
    await captureView('20-autonomy', 'Autônomo');

    // 21. Tasks (Execução)
    await captureView('21-tasks', 'Execução');

    // 22. 3D View - not in sidebar, skip

    console.log('All screenshots captured successfully!');
  });
});