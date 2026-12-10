# SKY HATCH LEGENDS — Análise & Roadmap (Fase 5.0/6.0)

**Repo:** walker-ferreira/SKY-HATCH-LEGENDS (main, 11 arquivos) — projeto Rojo.
**NÃO publicado no Roblox. NÃO alterado o repo do jogo nesta análise (somente leitura).**

## Estado atual (evidências reais)
- Estrutura Rojo válida (`default.project.json`): ServerScriptService→src/server, ReplicatedStorage→src/shared, StarterPlayer→src/client.
- **Combate** (`CombatService.server.luau`, 1928b): server-authoritative, cooldown 0.45s, alcance 14 studs, dano 15, RemoteEvent AttackRequest. Robusto.
- **Inventário** (`InventoryModule.luau`, 1124b): tipos estritos, AddItem/RemoveItem, maxSlots. Bom.
- **Economia** (`EconomyService.server.luau`, 527b): apenas prints (sem saldo real, sem DataStore).
- **Client** (`UIController.client.luau` 280b, `init.client.luau` 197b): mínimos.
- **NetworkConfig** (274b): config de rede.
- Ausentes: dragões, ovos, incubação, evolução, voo, NPCs, missões, salvamento (DataStore), VFX, mobile.

## Roadmap baseado nos arquivos reais
1. **Salvamento** (crítico): SaveService com DataStore (inventário+saldo+xp).
2. **Economia real**: créditos/débitos + integração com SaveService.
3. **Sistemas de progressão**: XP/nível (ProgressionService).
4. **NPCs & dragões**: SmartNpcController + DragonService (spawn, patrulha).
5. **Ovos/incubação/evolução**: EggService + EvolutionService (estados).
6. **Voo**: FlightService (server-validated).
7. **Missões**: QuestService (aceitar/completar/recompensa).
8. **UI**: HUD de inventário/saldo/missões.
9. **VFX**: VfxService (partículas/efeitos).
10. **Mobile**: responsividade UI + otimização (StreamingEnabled, limites).
11. **Testes**: suíte Luau oficial (luau-analyze) por serviço.

## Plano
- Implementar melhorias verificáveis em branch isolada do repo walker-ia (usando GameEngine 5.1), com testes oficiais, SEM tocar o repo do jogo e SEM publicar no Roblox.
- Integração via Rojo build local validada (rojo + luau-analyze presentes).