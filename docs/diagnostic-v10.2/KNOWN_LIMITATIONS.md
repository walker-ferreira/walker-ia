# KNOWN LIMITATIONS — WALKER IA V10.2

1. **Benchmarks e Monitoramento de Provedores dependem do Backend ativo**: quando `control_center/server.js` não está respondendo em `http://127.0.0.1:3750`, `benchmarks/runner.mjs` e `diagnostics/provider-monitor.mjs` registram `não testado` / `indisponível` e `0/100` pontos, sem simular resultados.
2. **Testes E2E Playwright (`tests/e2e/walker.e2e.spec.mjs`)**: requerem `@playwright/test` e navegador Chromium instalados no ambiente local, além do backend e frontend ativos.
3. **Análise estática de TypeScript sem `tsc`**: `quality-engine/auditor.mjs` valida sintaxe JavaScript via `node --check` e análise estática de imports/segurança/timers em `.js`/`.ts`/`.tsx`; a verificação completa de tipos TypeScript deve ser executada com `npx tsc -b` na pasta `frontend/` após `npm ci`.
4. **Métricas de GPU/VRAM**: dependem de `nvidia-smi` acessível no PATH ou do endpoint `/api/resources` do backend; caso contrário retornam `null` (`N/D`).
