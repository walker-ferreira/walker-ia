# OVERNIGHT BLOCKERS — Bloqueios e pendências

## Bloqueios externos (não impedem outras tarefas)
- Webhook GitHub requer túnel público (ngrok/cloudflared) para o host alcançar o notebook.
- Publicação Roblox: não executada (exige autorização específica).
- Provedores de IA podem atingir cota/429 (FreeLLM/Gemini) — tarefas determinísticas seguem.

## Pendências técnicas conhecidas (5.0)
- `orchestrator.js` e `pr_reviewer.js` não integrados (planejado Fase 5.5).
- Replanejamento é sugestão registrada (será tornado execução real na 5.5).
- E2E real pode ser pulado por limite externo (nunca simulado).

## Hardware
- Acer Nitro V15: i5-13420H, RTX 3050 6GB VRAM, 8GB RAM (sistema ~80-91% usado por apps).
- Concorrência adaptativa ativa; modelos locais pesados evitados sem checar VRAM/RAM.

(nenhuma entrada adicional ainda)