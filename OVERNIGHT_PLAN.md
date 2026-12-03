# OVERNIGHT PLAN — WALKER IA Desenvolvimento Noturno

**Início:** 03/12/2026 00:34
**Branch:** feat/overnight-professional (base: feat/v8-0-professional @ 6a25ba2)
**Backup:** backups/overnight_20261203_003438
**Build alvo:** WALKER IA 8.1 (sem bump artificial de versão)

## Restrições conhecidas
- Modelo NÃO interpreta imagens → usar specs textuais + screenshots para avaliação do usuário.
- Não expor credenciais; não commitar .env.
- Não abrir Roblox Studio; não publicar no SKY-HATCH-LEGENDS.
- Não simular streaming/métricas/testes.
- Preservar main; sem force push.
- E2E usa IA real (429 = skip honesto).

## Ordem de prioridade (modo noturno)
1. Frontend profissional (Fase 1) — PRIORIDADE MÁXIMA
2. Funcionalidades essenciais (chat/editor/terminal/explorer/histórico)
3. Inteligência autônoma (Fase 2-3)
4. Estabilidade (Fase 5-6)
5. Ferramentas criativas (Fase 7)
6. Voz (Fase 8)
7. Integrações secundárias (Fase 9-12)
8. Validação visual (Fase 13) + desafios (Fase 14) + análise SKY (Fase 15)

## Fase 0 — Preparação (concluída)
- [x] Branch/commit identificados
- [x] 287/287 testes
- [x] Backup criado
- [x] Branch noturna criada
- [x] Documentos de controle

## Plano Fase 1 (Frontend) — arquitetura escolhida
- Manter backend Node existente (control_center/server.js) SEM rewrite.
- Frontend: avaliar React+Vite+TS+Tailwind vs. vanilla leve.
  - Decisão: verificar viabilidade de npm offline; se bloqueado, vanilla+CSS tokens (sem CDN essencial).
- Componentes: Topbar, Sidebar (rail+explorer), Conversa, Chat, Editor Monaco, Terminal xterm, Painel direito (agentes/plano), Painel inferior (abas), Layout redimensionável.
- Fallback: preservar index.html atual como index.legacy.html para rollback.

## Checkpoints
- CP0: 6a25ba2 (base)
- CP1: trabalho 8.1 (streaming/topbar/fs/histórico) — a commitar