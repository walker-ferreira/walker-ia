# OVERNIGHT BLOCKERS — WALKER IA

## Bloqueios ativos
1. **Modelo não interpreta imagens** — 3 PNGs de referência não puderam ser lidos. Mitigação: specs textuais + screenshots reais para avaliação do usuário.
2. **STT offline** — download do modelo Vosk pt-BR bloqueado por rede. Mitigação: Web Speech API do navegador (Chrome/Edge).
3. **CDNs essenciais** — rede pode bloquear unpkg/jsdelivr (lucide não carregou no teste). Mitigação: fallback unicode + avaliar bundle local.
4. **CPU loadAvg no Windows** — retorna 0. Mitigação: usar process.cpuUsage amostrado.
5. **Blender/Unity/Godot/Unreal** — não instalados/template_only. Não declarar operacionais.
6. **Publicação Roblox** — não autorizada; Roblox Studio nunca é aberto.

## Resolvidos
- Timeout Master Agent 180s → 45s/chamada (root cause).
- Bug switchTab (parenteses) → guard de sintaxe.
- MASTER_AGENT stuck ERROR → this.running flag.