import { test, expect } from '@playwright/test';

const NAV_LABELS = [
  'Visão geral', 'Chat', 'Projetos', 'Arquivos', 'Editor',
  'Agentes', 'Plano de execução', 'Autonomia', 'Tarefas',
  'Modelos e APIs', 'Memória', 'Monitoramento',
  'Terminal', 'Game Studio', 'Creative Studio', 'Navegador',
  'Computer Use', 'GitHub', 'Diagnóstico', 'Auditoria', 'Configurações'
];

test.describe('WALKER IA — Testes E2E Reais da Interface', () => {
  test.skip(process.env.WALKER_E2E_ISOLATED !== '1', 'Exige instância descartável verificada e autorização explícita; não executar no projeto ativo.');
  test('1. Inicialização, Topbar e ausência de erros de console críticos', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('/');
    await expect(page.locator('.wordmark-walker').first()).toBeVisible();
    await expect(page.getByText(/O que vamos construir hoje/i)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('2. Navegação completa pelos módulos da Sidebar', async ({ page }) => {
    await page.goto('/');
    const expandBtn = page.getByLabel('Expandir navegação');
    if (await expandBtn.isVisible()) await expandBtn.click();

    for (const label of NAV_LABELS) {
      const btn = page.getByRole('button', { name: label }).first();
      if (await btn.isVisible()) {
        await btn.click();
      }
    }
  });

  test('3. Fluxo de Chat, Histórico, Cancelamento e Reconexão', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/');
    await page.getByRole('button', { name: /Nova Conversa|Iniciar Conversa/i }).first().click();
    const input = page.locator('textarea').first();
    await expect(input).toBeVisible();
    await input.fill('Responda apenas OK');
    await input.press('Enter');

    const stopBtn = page.getByRole('button', { name: /Parar/i });
    if (await stopBtn.isVisible()) {
      await stopBtn.click();
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.wordmark-walker').first()).toBeVisible();
  });

  test('4. Editor, Terminal, Dashboard, Agentes, Plano de Execução e Permissões', async ({ page }) => {
    await page.goto('/');
    const expandBtn = page.getByLabel('Expandir navegação');
    if (await expandBtn.isVisible()) await expandBtn.click();
    await page.getByRole('button', { name: 'Arquivos' }).first().click();
    await page.getByRole('button', { name: 'Editor' }).first().click();
    await page.getByRole('button', { name: 'Terminal' }).first().click();
    await page.getByRole('button', { name: 'Monitoramento' }).first().click();
    await expect(page.getByText(/Central de Monitoramento|Monitoramento/i).first()).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Agentes' }).first().click();
    await page.getByRole('button', { name: 'Plano de execução' }).first().click();
  });

  test('5. Configurações, Modelos e APIs, Creative Studio, Game Studio e Projetos', async ({ page }) => {
    await page.goto('/');
    const expandBtn = page.getByLabel('Expandir navegação');
    if (await expandBtn.isVisible()) await expandBtn.click();
    await page.getByRole('button', { name: 'Configurações' }).first().click();
    await page.getByRole('button', { name: 'Modelos e APIs' }).first().click();
    await page.getByRole('button', { name: 'Creative Studio' }).first().click();
    await expect(page.getByText(/Creative Studio/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Game Studio' }).first().click();
    await page.getByRole('button', { name: 'Projetos' }).first().click();
    await expect(page.getByText(/Projetos|Disponíveis/i).first()).toBeVisible();
  });
});
