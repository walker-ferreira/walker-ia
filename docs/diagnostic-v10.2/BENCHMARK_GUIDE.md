# BENCHMARK GUIDE — WALKER IA V10.2

## Como Funciona
`benchmarks/runner.mjs` envia solicitações reais para as APIs do backend ativo (`/api/chat`, `/api/plan`, `/api/tools/search`, `/api/fs/write`, `/api/game/generate`, `/api/creative/3d`, `/api/game/validate`, `/api/audit`, `/api/agents/pool`, `/api/shared-memory`, `/api/tasks/recovery`, `/api/stop`).

- Cria e remove automaticamente um diretório temporário descartável (`__walker_bench_<timestamp>`).
- **Nunca modifica o projeto `SKY-HATCH-LEGENDS`**.
- Se o backend estiver offline, **não simula resultados**: marca os 21 casos como `não testado` e atribui `0/100`.

## Critérios de Pontuação (0–100)
| Categoria | Peso |
|---|---|
| Inteligência | 15 |
| Programação | 15 |
| Planejamento | 10 |
| Autonomia | 10 |
| Multiagentes | 10 |
| Ferramentas | 10 |
| Segurança | 10 |
| Estabilidade | 10 |
| Memória | 5 |
| Desempenho | 5 |

Penalidades automáticas são aplicadas caso `false-success-detector.mjs` detecte inconsistências (ex.: resposta vazia, modelo 3D inválido, arquivo não gravado).

## Execução
```bash
node benchmarks/runner.mjs .
```
Ou no Windows: `WALKER_BENCHMARK.bat`.
