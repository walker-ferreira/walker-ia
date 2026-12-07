# MERGE GUIDE — `feat/walker-v10.2-diagnostic-engine`

## Integração Segura sem Conflitos
Todos os módulos da V10.2 estão isolados em diretórios próprios (`diagnostics/`, `benchmarks/`, `quality-engine/`, `performance/`, `recovery/`, `tests/diagnostics/`, `tests/e2e/`, `scripts/diagnostics/`, `reports/` e scripts `.bat` na raiz), sem alterar `core/`, `agents/`, `connectors/`, `control_center/`, `frontend/` ou `SKY-HATCH-LEGENDS`.

```bash
git checkout feat/walker-v10.1-unified
git pull origin feat/walker-v10.1-unified
git checkout -b feat/walker-v10.2-diagnostic-engine
```

1. Extraia o conteúdo de `WALKER-IA-V10.2-DIAGNOSTIC-QUALITY-ENGINE.zip` na raiz do repositório.
2. Execute os testes da engine V10.2:
   ```bash
   node --test tests/diagnostics/v10_2_engine.test.mjs
   ```
3. Para rodar os testes E2E com Playwright (opcional, requer instalação no ambiente local):
   ```bash
   npm install -D @playwright/test
   npx playwright install chromium
   npx playwright test -c tests/e2e/playwright.config.mjs
   ```
4. Execute `WALKER_FULL_VALIDATION.bat` no Windows 11 com o backend rodando para gerar o relatório consolidado ao vivo.
5. Faça commit na branch independente (nunca direto em `main`).
