# DIAGNOSTIC ENGINE README — WALKER IA V10.2

Sistema independente de diagnóstico, auditoria estática, benchmark de inteligência, detecção de falsos sucessos, monitoramento de performance, backup/recuperação e relatórios consolidados para o **WALKER IA**.

## Estrutura de Módulos
- `quality-engine/auditor.mjs`: auditor estático de sintaxe (`node --check`), imports quebrados, dependências não declaradas, incompatibilidades frontend/backend, riscos de segurança, vazamentos de timers, blocos `catch` vazios e duplicação de código.
- `quality-engine/false-success-detector.mjs`: detector independente de falsos sucessos (arquivos ausentes, modelos 3D inválidos, agentes sem execução, correções sem diff, testes sem assertions, provedores 100% falhos e execuções sem resposta final).
- `diagnostics/engine.mjs`: verifica 21 subsistemas e classifica cada um como `funcional`, `degradado`, `indisponível`, `não configurado`, `falha` ou `não testado`.
- `diagnostics/provider-monitor.mjs`: monitora apenas provedores **gratuitos**, medindo disponibilidade, latência, rate limit e respostas vazias em prompts curtos, médios e longos (sem expor credenciais).
- `benchmarks/runner.mjs` & `benchmarks/scorer.mjs`: suíte de 21 cenários reais com projetos descartáveis (`__walker_bench_*`) e pontuação objetiva 0–100 por evidência.
- `performance/monitor.mjs`: coleta telemetria real de RAM, CPU, GPU/VRAM, processos Node, latência da API e crescimento do histórico.
- `recovery/backup.mjs` & `recovery/auto-repair.mjs`: backup com SHA-256 e `.env` mascarado, rollback seguro com snapshot prévio e auto-reparo operacional controlado.
- `reports/generator.mjs`: gera `reports/latest/report.json`, `report.md` e `dashboard.html` (identidade grafite e roxa).

## Execução Rápida
- Linux/macOS/Windows CLI: `node scripts/diagnostics/run-full-validation.mjs .`
- Windows (1 clique): `WALKER_FULL_VALIDATION.bat`, `WALKER_DIAGNOSTIC.bat`, `WALKER_BENCHMARK.bat`, `WALKER_PERFORMANCE.bat`, `WALKER_BACKUP.bat`, `WALKER_REPAIR.bat`.
