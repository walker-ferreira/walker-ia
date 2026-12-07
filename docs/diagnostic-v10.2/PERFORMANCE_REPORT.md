# PERFORMANCE REPORT — WALKER IA V10.2

## Ambiente Alvo Principal
- **Notebook:** Acer Nitro V15
- **CPU:** Intel Core i5-13420H
- **GPU:** NVIDIA RTX 3050 6 GB
- **RAM:** 8 GB RAM
- **SO:** Windows 11

## Métricas Coletadas na Execução Atual (`performance/monitor.mjs`)
- **Host de validação:** Linux x64 · 7.76 GB RAM total · uso de RAM do sistema `13.7%` · carga 1m `0.39`.
- **Consumo do processo Walker V10.2:** coletado em runtime via `process.memoryUsage()` (`rssMB`, `heapUsedMB`).
- **Latência da API:** `null` (`N/D`) porque o servidor backend não estava em execução durante a validação offline.
- **GPU/VRAM:** coletado via `nvidia-smi` quando disponível no host; `null` quando ausente.

## Otimizações e Recomendações para 8 GB de RAM (Windows 11)
- Evitar rodar `vite build` em paralelo com múltiplos servidores `node` ativos (usar `WALKER_REPAIR.bat` para checar portas 3000/5173 ocupadas).
- Arquivar sessões antigas quando `data/conversations/` ultrapassar 20 MB (alerta automático já implementado em `performance/monitor.mjs`).
- Executar `WALKER_PERFORMANCE.bat` com o sistema em carga real no Windows 11 para registrar latência de API e uso de VRAM da RTX 3050.
