# DISCOVERED BUGS — AUDITORIA AUTOMÁTICA V10.2

Achados reais detectados por `quality-engine/auditor.mjs` sobre a base V10.1 (`feat/walker-v10.1-unified`):

- **Total de arquivos analisados:** 357 (excluindo `node_modules`, `dist`, `assets` minificados e backups).
- **Total de achados:** 639.

## Principais Problemas Identificados (sem modificar arquivos do backend/frontend base)
1. **`[HIGH]` Incompatibilidade de endpoint `/api/fs/tree`**
   - **Arquivos:** `frontend/src/components/ExplorerView.tsx`, `frontend/src/components/Sidebar.tsx`
   - **Causa:** o frontend base chama `/api/fs/tree`, rota inexistente em `control_center/server.js` (que expõe `/api/fs`).
   - **Correção sugerida:** implementar `GET /api/fs/tree` no backend ou migrar as chamadas do frontend para `GET /api/fs`.
2. **`[HIGH]` Import relativo ausente em `core/fullstack_engine.js:45`**
   - **Causa:** referência literal a `./App.jsx` detectada fora de template isolado.
   - **Correção sugerida:** revisar se trata-se de string de template ou import real e encapsular adequadamente.
3. **`[MEDIUM]` Marcadores de funcionalidades incompletas (`incomplete-feature`) e blocos `catch {}` vazios (`swallowed-error`)**
   - **Causa:** 306 blocos `catch` vazios e 178 ocorrências de marcadores de stub/TODO em módulos diversos suprimem diagnósticos reais.
   - **Correção sugerida:** registrar erros em `audit` e substituir stubs por mensagens de indisponibilidade explícitas.

O detalhamento completo por arquivo e linha está disponível em `reports/latest/report.json` e `reports/latest/dashboard.html`.
