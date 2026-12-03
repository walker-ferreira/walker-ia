# OVERNIGHT PLAN — WALKER IA 5.1 → 6.0

**Início:** 02/12/2026 (noite)
**Branch de trabalho:** `feat/overnight-5-1-to-6-0` (main preservada)
**Repositório:** walker-ferreira/walker-ia (privado) — NUNCA no repo do jogo SKY-HATCH-LEGENDS
**Backup:** backups/v5_0_overnight_20261202_010608 (86 arquivos)

## Estado inicial validado
- Versão 5.0 confirmada. 201/201 testes determinísticos aprovados.
- PR #1 (feat/fase-5-0 → main) aberto.
- Módulos órfãos identificados: `orchestrator.js`, `pr_reviewer.js`.

## Ordem de execução (persistente)
- [ ] Fase 5.1 — Game Development Engine (agentes de jogo reais + integrações verificáveis)
- [ ] Fase 5.2 — Creative AI Studio (asset pipeline + asset manager, ferramentas detectadas)
- [ ] Fase 5.3 — Computer Use & Browser Agent (Playwright, sessões isoladas, anti-injection)
- [ ] Fase 5.4 — Full-Stack Engineering (templates, scaffolding, validação, testes)
- [ ] Fase 5.5 — Super Intelligence Core (integra orchestrator + pr_reviewer, replan real, RAG/indexação)
- [ ] Fase 6.0 — Multimodal Assistant (áudio/imagem/documentos modular, STT/TTS)
- [ ] Universal AI Provider Manager (expansão provedores + diagnóstico)
- [ ] Interface Premium — Walker Studio (áreas conectadas ao backend real)
- [ ] Autonomia contínua (fila persistente, pausar/cancelar/retomar)
- [ ] Otimização hardware (Nitro V15: i5-13420H, RTX 3050 6GB)
- [ ] GitHub automático por fase (branch + PR + CI)
- [ ] Testes avançados (unit/integração/E2E/segurança/perf/concorrência/recuperação)
- [ ] Desafios A–F de autonomia (Walker executa, Kilo observa)
- [ ] Análise SKY HATCH LEGENDS (branch isolada)
- [ ] Auditoria final + relatório

## Regras
- Cada fase: implementar → testar (determinístico) → commit → push branch → PR.
- Não declarar fase concluída sem integração real + testes passando.
- Não inventar resultados; documentar limitações em OVERNIGHT_BLOCKERS.md.
- Não publicar no Roblox; não expor credenciais; não force push; preservar main.