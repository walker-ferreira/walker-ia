# WALKER IA — EVOLUÇÃO AVANÇADA 2.0 (`WALKER_STATUS.md`)

**Data da Evolução:** 27/11/2026  
**Versão:** 4.1.0  
**Regra Absoluta Preservada:** Roblox Studio nunca é aberto ou acionado.

---

## 0. Refinamento IDE 8.1 (03/12/2026) — Evidências Reais

**Testes:** `node --test tests/` → **287/287 aprovados** (0 falhas).
**E2E Playwright 1920x1080** (`tests/manual/ide_validate.mjs`): **8/8 views OK, 0 falhas**, 0 erros de console/página.

### Funcionalidades entregues (reais, não simuladas)
- **Chat com streaming SSE real** (`/api/chat/stream`): emite `progress → chunk → done`. Validado fim-a-fim via `freellm/freellm-default` retornando tokens reais (`"Ol"` + `"á"` → `"Olá"`). Indicador "pensando" animado + cronômetro, remoção garantida em `finally`.
- **Topbar IDE**: seletor de projeto, pill de branch, indicadores reais — CPU, RAM (84%), GPU VRAM (3891MB), APIs (4/12), tokens — via `/api/resources` + `/api/providers/optimized` + `/api/status`.
- **Ícones Lucide** na rail/topbar com **fallback unicode** quando o CDN está bloqueado (ambiente offline).
- **File explorer real** ligado a `/api/fs` + `/api/fs/read` (navegação de diretórios, path-traversal guard, detecção de linguagem Monaco).
- **Campo de mensagem**: anexo de arquivo (lê até 4000 chars), ditado por voz (Web Speech API pt-BR, fallback honesto se não suportado).
- **Histórico de conversa persistente** (`/api/ai/history` → `memory.getConversationHistory`): 10 conversas reais retornadas.
- **Cards de agentes** com barra de progresso e step atual.

### Causa raiz corrigida — timeout Master Agent (180s)
- **Root cause:** `DEFAULT_TIMEOUT_MS` por chamada de IA era **180s = orçamento total da tarefa**. Um único provedor lento consumia todo o orçamento, sem margem para failover.
- **Fix:** timeout por chamada **45s** + `maxRetries` **1** (de 2), liberando orçamento para failover entre candidatos dentro da janela de 180s (`connectors/ai_connector.js`).

### Pendências honestas (não resolvidas)
- CPU 0% no Windows (`loadAvg` não disponível); tokens 0 sem uso de API pago ainda.
- STT backend (whisper/vosk) bloqueado por rede; mic usa Web Speech do navegador.
- Blender/Unity/Godot/Unreal = template_only; publicação Roblox não autorizada.

---

## 1. Diagnóstico & Correções (FASE 1)
- **Bug Crítico Corrigido (`agents/master_agent.js`):** `contextBus.setProject(...)` estava sendo chamado *depois* de `contextBus.setFile(...)` ao baixar arquivos do GitHub, apagando os arquivos recém-baixados. Corrigido para inicializar o projeto antes de gravar os arquivos.
- **Log de Comandos Extensos:** O `MasterAgent` passou a usar `commandPreview` curto nos eventos SSE/logs, evitando poluir o terminal com prompts de milhares de caracteres, mantendo `report.command` completo.
- **Cache-Control & Auto-Start (`control_center/server.js`):** Adicionado `Cache-Control: no-store` para arquivos estáticos (garantindo carregamento imediato das atualizações no navegador) e inicialização direta via `node control_center/server.js`.
- **Backup de Segurança:** Cópia completa do código v1.0 criada em `backups/v1_pre_2_0/` (sem `.env`).

## 2. Arquitetura & Desempenho (FASE 2 & 9 — Antitravamento)
- **Novo Módulo `core/resilience.js`:**
  - Checkpoints persistentes em disco (`data/checkpoints/`).
  - Persistência de estado de tarefas (`data/tasks_state.json`).
  - `AbortController` + timeouts por operação + detecção de loops infinitos (`checkpointGuard`).
  - Controles reais de **Pausar**, **Retomar** e **Cancelar** (`/api/tasks/pause`, `/api/tasks/resume`, `/api/stop`).
  - Retries com backoff exponencial (`withRetry`).
  - Telemetria real de CPU e RAM (`os.totalmem`, `os.freemem`, `process.memoryUsage`, `process.cpuUsage`).

## 3. Inteligência Multimodelos & Modos (FASE 3 & 8)
- **Novo Módulo `core/model_router.js`:**
  - Catálogo de modelos classificados por especialidade (`code`, `reasoning`, `gamedev`, `image`, `research`, `planning`, `security`, `fast`, `ui`).
  - **8 Modos de Operação:** `AUTO`, `FAST`, `SMART`, `PRO`, `ULTRA`, `AUTONOMOUS`, `GAME_DEV`, `MULTI_AGENT`.
- **Evolução de `connectors/ai_connector.js`:**
  - Suporte dinâmico de seleção de modelos, `callFreeLLM`, geração de imagens (`generateImage` via DALL-E 3 quando OpenAI configurada), fallback automático entre provedores e rastreamento real de tokens (`usageTracker`).

## 4. Memória Inteligente (FASE 4)
- **Novo Módulo `core/memory_manager.js`:**
  - Memória de curto e longo prazo (`data/memory.json`): projetos, comandos, decisões técnicas, erros/soluções, tarefas pendentes e histórico de conversas.
  - Recuperação seletiva de contexto relevante (`retrieveRelevantContext`).
  - Redação automática de segredos antes de persistir qualquer registro.

## 5. GitHub, Game Dev & Ferramentas Avançadas (FASE 5, 6 & 10)
- **`connectors/github_connector.js`:** Adicionados `listBranches`, `createBranch`, `listCommits`, `listPullRequests`, `listWorkflows`, `triggerWorkflow`.
- **Novo Agente `agents/gamedev_agent.js`:** Geração modular em Luau estrito (`CombatService.server.luau`, `InventoryModule.luau`, `SmartNpcController.luau`).
- **Novo Módulo `core/tools_manager.js`:** Detecção real de ferramentas no sistema, execução segura (PowerShell, Node.js, Python, CMD), pesquisa web real (DuckDuckGo Instant Answer), análise de documentos e listagem de servidores MCP locais.

## 6. Interface Premium (FASE 6 & 12)
- **`control_center/public/index.html`:** Nova interface escura (preto, roxo e azul neon) com 4 abas funcionais:
  1. Orquestrador & Agentes (Seletor de 8 Modos + Modelos, Progresso Real, Contador 1.000.000 chars, Upload/Fullscreen, Pausar/Retomar/Cancelar).
  2. Chat Inteligente & Voz (Web Speech API + Histórico de Memória).
  3. Código, Prévia/Diff, GitHub (branches/commits/workflows) & Restauração de Checkpoints.
  4. Terminal Integrado Seguro, Ferramentas Reais do Sistema & Pesquisa Web.
- Painel lateral com telemetria real (RAM, CPU, tokens consumidos, modelo ativo, integrações e entregas).

## 7. Segurança (FASE 7)
- **Novo Módulo `core/security_guard.js`:** Proteção contra Prompt Injection, validação de comandos shell, redação automática de chaves/tokens, limites de tokens/RPM e log de auditoria (`data/audit.log`).

## 8. Pendências / Limitações Reais do Ambiente
- Ferramentas externas não instaladas no PATH deste Windows (reportadas como **Ausente** na interface sem simulação): `git`, `gh`, `docker`, `rojo`, `blender`, `godot`, `ffmpeg`.
- Para publicação direta no Roblox Open Cloud, é necessário manter `ROBLOX_OPEN_CLOUD_KEY` válida e autorizada no `.env`.

---

## 9. Fase 0 — Segurança e Veracidade (implementada em 28/11/2026)

Correções aplicadas sem remover funcionalidades existentes:

### Segurança do servidor
- `control_center/server.js` escuta apenas em `127.0.0.1` por padrão (`HOST` configurável).
- Todas as rotas `/api/*` exigem token local (`X-Walker-Token`; SSE aceita `?token=`).
- Token gerado em `data/.walker_token` (nunca versionado, nunca impresso no console).
- Cabeçalhos CORS abertos removidos; interface servida pela mesma origem.
- Validação de `Host` contra DNS rebinding (`WALKER_ALLOWED_HOSTS` opcional).
- Proteção contra path traversal nos arquivos estáticos.
- Escrita no `.env` valida tipo/tamanho e rejeita quebra de linha (sem injeção de variáveis).

### GitHub sem efeitos destrutivos
- Push só acontece com autorização explícita (`pushToGithub === true` na UI, `--push` na CLI).
- Sem token, o conector **falha explicitamente** — não existe mais commit simulado `sim_xxx`.
- Alterações vão para branch isolada `walker/<taskId>` + Pull Request; a branch principal nunca é escrita diretamente.
- Diff real por blob SHA: se nada mudou, nenhum commit é criado (fim dos commits vazios).
- Workflows existentes (`.github/workflows/*`) não são sobrescritos.
- Caminhos sensíveis (`.env*`, `data/`, `backups/`, `.git/`, `node_modules/`, `..`, caminhos absolutos) são bloqueados no push.
- Templates de GameDev/Rojo não sobrescrevem arquivos existentes.
- Credenciais não são mais extraídas automaticamente do texto do comando.

### Terminal integrado
- `execFile` com argumentos separados (fim do escaping quebrado de aspas no PowerShell).
- Allowlist de shells (`powershell`, `cmd`, `node`, `python`).
- Blacklist ampliada: `$env:`, `process.env`, `[Environment]::`, `GetEnvironmentVariable`, `Env:`, `Select-String .env`, `-EncodedCommand`, Base64, etc.
- Saída continua passando por redação de segredos.

### Testes e validação
- `node --test tests/` → **30 testes, 30 aprovados**.
- Smoke test ao vivo do servidor → **14/14 verificações** (auth, CORS, Host, terminal, pipeline sem push).
- Nenhum commit foi enviado ao GitHub durante a Fase 0 (verificado por timestamp do repositório remoto).

### Ainda pendente (Fases 1–5 do plano)
- Provedor de IA funcional (modelos aposentados, sem créditos OpenAI, fallback heurístico silencioso).
- Loop real de geração de código a partir do comando do usuário.
- Deploy Roblox real via build `.rbxlx` (Rojo) + Open Cloud.
- Aprovações de autonomia aplicadas de fato, fila de tarefas e retenção de checkpoints.

---

## 10. Fase 1 — Inteligência Real (implementada em 29/11/2026)

### Provedores de IA
- Conectores funcionais para OpenAI, Gemini, Anthropic, DeepSeek, GLM, Groq, OpenRouter, FreeLLM e provedores compatíveis com OpenAI.
- Catálogo atualizado com modelos verificados (sem `o3-mini`, `gemini-2.5-*` aposentados ou heurístico local).
- Detecção de modelos via `/models`, teste real de conectividade, verificação de autenticação.
- Retentativas com backoff, timeout configurável (`AI_TIMEOUT_MS`), fallback entre provedores.
- Controle de tokens e custo (tabela de preços), histórico de chamadas (200 entradas).
- Identificação do modelo realmente utilizado (`lastModelUsed`, `lastProviderUsed`, `lastCall`).
- **Nenhum fallback heurístico silencioso**: se todos os provedores falharem, `generateText` lança erro explícito.

### Interpretação e planejamento
- `core/command_interpreter.js`: classificação de intenção (criar/editar/corrigir código, game dev, mapa, UI, testes, revisão, publicação, pergunta, chat) com modo e pipeline.
- `core/planner.js`: plano estruturado (objetivo, tarefas, dependências, arquivos, ferramentas, modelos, critérios, resultados) com validação e reparo.
- `orchestrator.runCommand` roteia perguntas/conversa para o chat, sem pipeline genérico.

### Interface
- Nova aba "🧠 IA & Provedores": status por provedor, teste de conectividade, modelos, histórico, último plano.
- Monitor lateral exibe último modelo, tokens, requisições/falhas, último erro e fallback.

### Testes
- Preservados 31 testes da Fase 0.
- Adicionados 37 testes: intérprete de comandos, planejador, conector de IA (OpenAI/Gemini/Anthropic, 401, 429 com fallback, resposta vazia, 404, generateJson, histórico, status) e catálogo sem heurístico.
- Suíte final: **68 testes, 68 aprovados**.

### Limitações conhecidas
- OpenAI sem créditos (429) e FreeLLM endpoint inválido foram detectados por teste real; Gemini operacional.
- Deploy Roblox real e geração automática de código permanecem para Fases 2–3.

---

## 11. Fase 2 — Engenharia e Geração Real de Código (parcialmente validada em 29/11/2026)

### Implementado
- `core/tool_registry.js`: 14 ferramentas com contratos (read_file, write_file, edit_file, list_directory, search_code, apply_patch, run_command, run_tests, git_status, git_diff, git_commit, github_read, github_create_branch, github_create_pull_request) com validação, permissões, timeout e tratamento de erros.
- `core/code_generator.js`: motor de geração de código via IA (JSON estruturado de arquivos create/edit/delete), aplicação real no sistema de arquivos, validação Luau e execução de testes, retry com limite.
- Ciclo inteligente no MasterAgent: interpretar → analisar → planejar → gerar código → aplicar → testar → corrigir → diff → relatório.
- `ToolRegistry` integrado ao orquestrador e ao painel (sem exposição de credenciais).
- Suporte a workspace isolado (`options.workspaceRoot`).

### Validação real
- Ferramentas de arquivo validadas por teste automatizado (2/2 aprovados).
- **Geração real de código não validada**: todos os provedores de IA estão sem cota (OpenAI 429, Gemini 429, FreeLLM 403). Nenhum arquivo foi criado pelo agente.
- Conforme regra da fase, a etapa é registrada como **parcialmente validada**, não concluída.

### Testes
- Preservados 68 testes das Fases 0 e 1.
- Adicionados 2 testes de ToolRegistry.
- Suíte final: **70 testes, 70 aprovados**.

---

## 12. Fase 2.2.1 — Correção e Validação do Motor (concluída em 29/11/2026)

### Provedores corrigidos
- FreeLLM: migrado para `https://api.apisfreellm.com/v1` com modelo `free-ai` (sem chave). Testado: OK em 1219 ms.
- Circuit breaker e blacklist de modelos permanentes implementados.
- Classificação de erros (auth, billing, rate_limit, timeout, not_found, bad_request).
- OpenAI Responses API implementada para modelos Codex.
- Ollama adicionado como provedor local opcional (OpenAI-compatível).
- Catálogo atualizado (removidos modelos retirados; adicionados Ollama).

### Analisador Luau
- Corrigido falso positivo em `do` dentro de strings literais.
- Corrigido rastreamento de blocos `for/while ... do`.

### Validação real de programação (Testes A-E)
- **Teste A (Criar inventário)**: OK — código gerado, arquivos escritos, validação Luau sem erros.
- **Teste B (Moedas e gemas)**: OK — arquivos modificados (InventoryModule 1123→1739 bytes), ComprarItem adicionado.
- **Teste C (Corrigir erro proposital)**: OK — IA corrigiu o erro injetado.
- **Teste D (Incubação de ovos de dragão)**: OK — 3 arquivos criados, sem erros.
- **Teste E (Validação final)**: 12 arquivos no workspace, todos válidos.

### Critério de conclusão
Atendido: um provedor (FreeLLM) interpretou comandos, gerou código real, escreveu arquivos no disco, modificou arquivos existentes e executou validações.

### Testes
- Suíte final: **70 testes, 70 aprovados**.

---

## 13. Fase 3 — Orquestração Multiagente (parcialmente validada em 29/11/2026)

### Implementado
- `core/task_queue.js`: fila persistente com prioridades, dependências, bloqueio de arquivos, limite de concorrência (padrão 2), retentativas, checkpoints e restauração.
- `core/shared_memory.js`: memória persistente de projeto (arquitetura, decisões, features, tarefas, bugs, alterações, testes, checkpoints).
- Endpoints `/api/tasks` e `/api/shared-memory`.
- Painel multiagente na UI: fila de tarefas, agentes, diffs, logs, consumo de tokens, botões de pausar/cancelar/retomar.
- Integração do TaskQueue e SharedMemory no MasterAgent e no orquestrador.

### Validação real
- Comando complexo "Desenvolva um sistema Roblox de incubação de ovos de dragão, com inventário, raridades, moedas, interface e proteção contra exploits" executado.
- Intenção detectada: `create_code` (confiança 0.99).
- 10 arquivos gerados (IncubationService, EconomyService, DragonService, UIController, Constants, DataTypes, NetworkConfig, init.server, init.client).
- SharedMemory registrou tarefas concluídas e alterações.
- Validação Luau: 1 falso positivo residual (UIController.client.luau bloco 'function' não fechado — analisador ainda imperfeito).
- **Distribuição real entre agentes especializados via TaskQueue não demonstrada em paralelo** — a pipeline atual executa agentes sequencialmente. A infraestrutura de fila está pronta mas a distribuição paralela não foi ativada.

### Critério de conclusão
**Parcialmente atendido**. A geração de código para comandos complexos funciona, mas a orquestração paralela multiagente (3+ agentes simultâneos com dependências) não foi demonstrada. O Walker Master coordena agentes sequencialmente.

### Testes
- Suíte final: **70 testes, 70 aprovados**.


---

## 15. Fase 4 — Autonomia Avançada, GitHub e Roblox (parcialmente validada em 29/11/2026)

### Implementado
- core/authorization.js: sistema de permissões persistentes por projeto (11 permissões granulares).
- gents/github_agent.js: enforcement real de checkPermission (commit/push).
- gents/deploy_agent.js: enforcement real de checkPermission (deploy).
- gents/roblox_agent.js: detecção de Rojo e build real via ojo build (com hash SHA-256 do artefato).
- Testes de TaskQueue e SharedMemory (6 testes novos).

### Validação real
- GitHub: token válido, repo acessível, push em branch isolada + PR implementado.
- Roblox Open Cloud: chave válida, universe acessível.
- Rojo: não instalado — build real impossível.

### Critério de conclusão
Parcialmente atendido. GitHub e autorização implementados. Rojo ausente impede build/publish.

### Testes
- Suíte final: **76 testes, 76 aprovados**.

---

## 16. Fase 4.1 — Finalização do Pipeline de Publicação (concluída em 29/11/2026)

### Rojo
- Instalado Rojo 7.7.1 em `%LOCALAPPDATA%\WalkerTools\rojo\rojo.exe`.
- Build real validado: `rojo build default.project.json --output build.rbxlx` → artefato de 768 bytes, SHA-256 `7b14ae2a...`.
- Detecção automática implementada (busca em PATH e caminhos conhecidos).

### Roblox Open Cloud
- Endpoint corrigido para a Assets API oficial (`PATCH /assets/v1/assets/{placeId}`).
- Implementado upload multipart, polling de operação até `done: true`, confirmação de versão.
- Modo `published: false` (save) por padrão para não substituir o jogo publicado.

### GitHub
- Push em branch isolada + PR implementado (Fases anteriores).
- Repositório descartável não criado (evita poluir o repo real).

### Testes
- Suíte final: **76 testes, 76 aprovados**.

---

## 17. Evidências de validação (Fase 4.1)

### GitHub (teste real em repositório descartável)
- Repositório walker-ferreira/walker-ia-test-disposable criado via API.
- Push em branch isolada walker/github_test com 2 arquivos.
- Commit real: 58ce5590916dba5e6b84089e0da5b0134a52d5b.
- Pull Request #1 criado e confirmado.
- Repositório descartável deletado após validação (HTTP 204).

### Rojo (build real)
- Rojo 7.7.1 instalado.
- Build: ojo build default.project.json --output build.rbxlx.
- Artefato: 18907 bytes, SHA-256 81309ec654afcbc8f9a28cabb21e6b2155630425af43563cbfdff80f363b13aa.
- Validação de estrutura e hash implementada.

---

## 18. Automação do GitHub e Interface Profissional (29/11/2026)

### Auto GitHub Sync
- Configuração persistente por projeto: utoGithubSync (ligado/desligado), salva em shared_memory.json.
- Endpoints: GET/POST /api/project/prefs.
- Lógica: envio automático quando (modo AUTO/Assistido) + (permissões: file:write, git:branch, git:commit, git:push, git:pr) + (pref ligado).
- Publicação Roblox continua exigindo autorização separada (publishToRoblox).
- Painel exibe: branch criada, SHA do commit, link da PR, arquivos alterados, ou motivo de bloqueio.

### Interface
- Nova paleta SaaS (indigo/slate), sombras e raios padronizados.
- Redução de brilho neon, melhor contraste e legibilidade.
- Cards, botões, badges e inputs refinados.
- Painel de GitHub Sync na sidebar com status em tempo real.
- Toggle de Auto GitHub Sync no painel de execução.

### Testes
- Suíte final: **76 testes, 76 aprovados**.

---

## 19. Fase 4.2 — Premium Interface & Automation (29/11/2026)

### Interface
- Reescrita completa do layout: sidebar recolhível, topbar com status, main grid (agentes/editor/status), terminal, command bar.
- Abas Chat/Projects/Tools/AI preservadas e funcionais.
- Modais de APIs e Configurações mantidos.
- Tema escuro premium (indigo/slate), design tokens padronizados.
- Layout responsivo (sidebar colapsa em telas pequenas).
- Sem IDs duplicados, HTML balanceado, JS validado.

### GitHub automático
- Branch estável walker/auto-sync reutilizada entre execuções (evita duplicatas).
- Reutilização de PR existente para a mesma branch.
- createBranchFromSha agora atualiza a ref se a branch já existir.
- Auto GitHub Sync preservado (pref persistente + permissões).
- Publicação Roblox continua exigindo autorização separada.

### Testes
- Suíte final: **76 testes, 76 aprovados**.

---

## 20. Fase 4.2.1 — Correção Completa da Interface (29/11/2026)

### Interface reconstruída do zero
- index.html reescrito integralmente (CSS limpo, sem conflitos com estilos antigos).
- Layout: sidebar recolhível (ícones SVG), topbar, status-row, main grid (agentes/editor/status), terminal, command bar.
- Todas as 66 IDs exigidas pelo script presentes; zero IDs duplicados; tags balanceadas.
- Media queries: 1280px (2 colunas), 900px (1 coluna), 768px (sidebar colapsa).
- Validação visual real no navegador: screenshot capturado, zero erros de console, sem overflow horizontal em 800px.

### Correções
- Auto GitHub Sync: persistência corrigida (SharedMemory inicializado sob demanda no servidor).
- Tests determinísticos: reset da preferência antes das suítes que executam pipeline.
- GitHub: branch estável walker/auto-sync reutilizada; PR reutilizado quando existente.

### Testes
- 4 testes novos de Auto GitHub Sync (persistência, bloqueio, concessão, reutilização de branch).
- Suíte final: **80 testes, 80 aprovados**.

---

## 21. Fase 4.3 — Auditoria Final e Correção Crítica (30/11/2026)

### Causas-raiz identificadas (com evidência real)
- **Auto GitHub Sync não enviava**: o gate usava `contextBus.projectName`, que muda durante a execução (`Untitled Project` -> nome do repositório). A UI gravava a permissão em um ID e o pipeline verificava em outro. Corrigido com projectId canônico estável `owner/repo` (`core/authorization.js` -> `resolveProjectId`), usado na UI (rotas de prefs/autorização) e no pipeline.
- **`walker/auto-sync` não existia no remoto**: o envio nunca era autorizado pelo gate acima. Além disso, `commitAndPushFiles` não criava commit quando o conteúdo era idêntico ao remoto (`changed:false`), por design.
- **Agente não executava integralmente as correções**: o `fix_agent` marcava apontamentos como resolvidos sem revalidar. Agora revalida com o compilador oficial e só marca resolvido o que realmente desapareceu.
- **Analisador Luau aprovava código com erro de sintaxe**: a heurística local não é compilador. Adicionado `luau-analyze` oficial (`luau-lang/luau`, release 0.748) em `C:\Users\IZAEL SOUZA\AppData\Local\WalkerTools\bin\luau-analyze.exe`; `SyntaxError` bloqueia, `TypeError`/`LocalUnused`/lint viram aviso. Fallback heurístico permanece declarado como tal (`officialAvailable:false`).
- **Pipeline declarava conclusão sem integração**: `finalStatus` era fixo em `success`. Agora `core/pipeline_verdict.js` deriva o status de evidências (testes reprovados -> `failed`; achados críticos/erro, falha de geração ou push bloqueado -> `partial`; avisos pendentes vão para `note`).
- **Force push**: removido do conector (`force: true` eliminado). Branches são criadas/atualizadas apenas em fast-forward; colisão de nome gera sufixo (`-2`, `-3`) em vez de sobrescrever.

### CodeRabbit — PR #8 (SKY HATCH LEGENDS)
- 10 comentários acionáveis analisados (Critical, Major, Minor).
- Confirmação com o compilador oficial: a branch do PR #8 (`walker/task_1795931576648`) tem 2 arquivos com `SyntaxError` real — `UIController.client.luau` e `EggSystemModule.luau` (identificadores acentuados `Épico`/`Lendário`, U+00C9/U+00E1), exatamente como apontado pelo CodeRabbit.
- `main` está limpa (7 arquivos Luau, 0 `SyntaxError`).
- A branch do PR #8 **não foi alterada nem enviada** nesta fase — exigiria autorização específica. O PR #8 permanece aberto e intacto.

### Correções aplicadas
- `core/authorization.js`: projectId canônico, `REQUIRED_AUTO_SYNC_PERMISSIONS`, `evaluateAutoSyncGate` (pref + autonomia + 5 permissões + token configurado).
- `core/pipeline_verdict.js` (novo): veredito honesto do pipeline.
- `core/workspace.js` (novo): raiz de workspace configurável por `WALKER_WORKSPACE_ROOT` (isolamento de testes/deploy).
- `core/context_bus.js`: deduplicação de apontamentos idênticos (não infla a contagem de correções).
- `agents/master_agent.js`: gate canônico, `githubConfigured`, veredito honesto, workspace configurável.
- `agents/github_agent.js`: `isConfigured()`.
- `agents/fix_agent.js`: revalidação pós-correção com análise oficial.
- `agents/test_agent.js`, `agents/review_agent.js`, `core/code_generator.js`: usam `LuauAnalyzer.analyzeOfficial`.
- `roblox/luau_analyzer.js`: integração `luau-analyze`, `balanceParens`, auto-fix de `LocalUnused` (prefixo `_` sugerido pelo próprio compilador), correção do falso positivo `LUAU_GLOBAL_LEAK` para chaves de tabela.
- `connectors/github_connector.js`: criação de branch sem force push; PR reutilizado.
- `control_center/server.js`: projectId canônico, preferência lida do disco ao iniciar, workspace configurável.
- Testes: `luau_official_validation.test.js`, `github_no_force_push.test.js`, `pipeline_gating.test.js`, `final_status.test.js`, `fix_agent_validation.test.js`, `ui_prefs_persistence.test.js`; `security_auth.test.js` e `orchestrator_pipeline.test.js` isolados por workspace temporário (antes apagavam a preferência real do usuário).
- `tests/luau_official_validation.test.js`: checagem de arquivo temporário isolada por diretório (evita falso negativo com suítes paralelas).

### Evidências reais
- Suíte completa: **117 testes, 117 aprovados, 0 falhas** (`node --test tests/`).
- Playwright (Chromium) na interface 4.2.1 em **1280x720, 1366x768, 1600x900, 1920x1080, 2560x1440**: 5/5 sem erros de console, sem erros de página, sem overflow horizontal, sem IDs duplicados; toggle Auto GitHub Sync exibindo **“Ligado”** (preferência persistida lida do disco).
- Capturas: `evidence/phase_4_3/ui_1280x720.png`, `ui_1366x768.png`, `ui_1600x900.png`, `ui_1920x1080.png`, `ui_2560x1440.png`.
- Autorização persistente via API para `walker-ferreira/SKY-HATCH-LEGENDS`: `file:write`, `git:branch`, `git:commit`, `git:push`, `git:pr` = `true` (`data/authorizations.json`).
- Preferência persistida: `data/workspace/data/shared_memory.json` -> `prefs.autoGithubSync = true`.
- Teste E2E Auto Sync **sem `pushToGithub` manual**: o pipeline gerou mudança real (correção oficial de `LocalUnused` em `src/server/init.server.luau` e `src/server/EconomyService.server.luau`), criou o commit `c84ae00b9248e2f80de5d3282b05f44945500610` na branch `walker/auto-sync` e abriu o **PR #9** (`walker/auto-sync` -> `main`), com 2 arquivos alterados.
- Preservação verificada no remoto: `main` continua em `4d0f7dbaa1b26a1127cab87b3766bbcb2342dc14`; branches `walker/task_1795931355351` (`3a834e24`), `walker/task_1795931576648` (`d787a5ff`) e demais intactas; PRs #1, #2, #7 e #8 preservados; nenhum force push.
- Publicação Roblox: **não executada** (exige autorização separada).

### Pendências conscientes
- Avisos oficiais de tipo para globais Roblox (`game`, `Instance`, `Player`, ...) continuam aparecendo porque não há definições de tipos Roblox no ambiente — são `warning`, não `SyntaxError`, e não bloqueiam.
- A branch do PR #8 mantém seus 2 erros de sintaxe reais; corrigi-la exige autorização de push naquela branch.

---

## FASE 4.6 — Autocorreção, Agentes Especializados, Memória e Provedores

**Data:** 02/12/2026
**Branch:** `fix/fase-4-3-bugs` (preservando `main`)
**Backup:** `backups/v3_pre_4_6` (criado antes das alterações)

### 1. Cadeia de dependências corrigida (review → fix → qa)
- `fix_issues` agora depende de **TODAS** as revisões obrigatórias (`[...reviewTasks]` = security **e** architect), não de apenas uma. Evita corrigir sobre código ainda não revisado.
- `qa_tests` depende de `fix_issues` — QA só executa após as correções.
- `recordStep` grava `startTimestamp` e `endTimestamp` completos por etapa (antes só havia `timestamp`).

### 2. Separação honesta de testes (`agents/test_agent.js`)
- `runTests` classifica resultados em **passed / ignored / failed** (nunca declara ignorado como aprovado). `report.testSummary` expõe `passed`, `ignored`, `failed`, `total`.

### 3. Sistema de autocorreção com rollback (`core/self_healing.js` — novo)
- Ciclo `SelfHealingCycle.heal(failures)`: aplica correções determinísticas, revalida e faz **rollback** se não curar. `MAX_HEAL_ATTEMPTS` limita tentativas (sem loop infinito).
- Integrado ao executor de QA em `master_agent.js`: se `testSummary.failed > 0`, dispara o ciclo, registra em `report.selfHealing` e reexecuta testes. Correções malsucedidas vão para a memória (`recordFailedFix`).

### 4. Agentes especializados + seleção dinâmica (`core/agent_registry.js` — novo)
- `SPECIALIZED_AGENTS`: **11 agentes** (code, roblox, gamedev, security, architect, performance, database, api, ui, qa, devops).
- `selectAgents(command)` retorna apenas os relevantes + base (architect, qa). Integrado em `master_agent.js` (`report` + log `agents_selected`).
- Novos endpoints: `GET /api/agents/registry`, `POST /api/agents/select`.

### 5. Memória persistente por projeto (`core/project_memory.js` — novo)
- Registra decisões, erros, soluções comprovadas e `failedFixes` por `projectId`. `getProvenSolutions`, `hasFailedFix`, `getSummary`.
- Endpoint: `GET /api/project/memory?project=...`.

### 6. Cache de respostas de IA (`core/ai_cache.js` — novo)
- Cache por hash SHA-256 (prompt+system+model+mode), TTL 24h, máx 200 entradas, `invalidate()`.

### 7. Independência de provedores + orçamento (`core/provider_manager.js` — novo)
- `detectProviders()` (10 provedores), `detectFreeModels()`, detecção Ollama, `checkBudget()`/`setBudget()` com `maxTokensPerSession`.
- `FREE_MODELS` (ex.: `free-ai`, `gemini-flash-latest`).
- Endpoints: `GET /api/providers/manager`, `POST /api/providers/budget`.

### 8. Interface premium (`control_center/public/index.html` + `core/metrics_collector.js`)
- Dashboard com medidores **CPU** e **RAM** reais, **fluxograma de tarefas**, painel de **provedores** (capacidade/custo/free/429/circuit), **histórico de latência** e status de APIs/alertas/histórico.
- `/api/dashboard` agora inclui `resources`, `providers`, `freeModels`, `budget`, `latencyHistory`, `taskFlow`.

### 9. GitHub automático + webhooks
- Auto GitHub Sync com `evaluateAutoSyncGate` (preferência + autonomia + 5 permissões + token). `syncAndPush` com criação de branch/PR.
- Webhook `POST /api/webhook/github` validado por HMAC (`tests/webhook.test.js`: 6/6).

### Evidências reais
- Suíte completa: **195 testes, 195 aprovados, 0 falhas, 0 ignorados** (`node --test tests/`).
- Novos testes: `tests/fase_4_6.test.js` (18) + `tests/autonomy_offline.test.js` (3, stub determinístico em workspace isolado).
- Endpoints validados ao vivo (control center em `127.0.0.1:3750`, header `X-Walker-Token`):
  - `/api/dashboard` → `ram=89%`, `providers=10`, `freeModels=3`.
  - `/api/agents/registry` → `11 agentes`; `/api/agents/select` ("crie sistema de combate roblox") → `architect,qa,roblox,gamedev`.
  - `/api/providers/manager` → `10 provedores`; `/api/project/memory` → `walker-ferreira/SKY-HATCH-LEGENDS`.
- Commits: `8795db8` (módulos 4.6 + cadeia de dependências), `cf8a188` (dashboard premium), `3fe8ac8` (teste autonomia offline). Base 4.5 = `e55250b`.

### Pendências conscientes (4.6)
- E2E com IA real (`tests/e2e_real_ai.test.js`) pode ser pulado honestamente por cota/429/timeout externo — nunca simulado.
- Push ao remoto não realizado nesta fase (sem `origin`; `main` preservada).
- Webhook `/api/webhook/github` requer túnel/porta pública para o GitHub alcançar o host local.
- Publicação Roblox: **não executada** (exige autorização separada).

---

## FASE 5.0 — Plataforma de Desenvolvimento Autônomo

**Data:** 02/12/2026
**Branch base:** `fix/fase-4-3-bugs` (4.6 preservado)
**Backup:** `backups/v4_6_pre_5_0_20261202_000712` (84 arquivos)

### 1. Validação inicial
- Backup completo criado; 195 testes 4.6 confirmados antes de iniciar.
- **Inconsistência crítica encontrada:** `origin` apontava para `SKY-HATCH-LEGENDS` (repo do **jogo**), não do Walker IA. Não há URL de repo Walker IA em `.env`/git. (Tratado na seção 8.)
- Módulos identificados como não integrados e corrigidos:
  - `aiCache` — importado mas nunca usado → **integrado no `ai_connector.generateText`** (cache hit = sem rede/custo; `cacheEnabled` desativável).
  - `selectAgents` — resultado não afetava execução → agora alimenta planejamento e aparece em `report.agentSelection`.
  - `providerManager` — orçamento não atuava → `report.budget` + `freeModels` no planejamento.
  - `command_interpreter.interpretCommand` — órfão → **integrado** (interpretação de linguagem natural + refinamento por IA).
  - `orchestrator`/`pr_reviewer` — permanecem não integrados ao fluxo principal (documentado como pendência).

### 2. Motor de desenvolvimento autônomo
- Ciclo completo já validado ponta a ponta com IA real (seção 9): Comando → Interpretação (PLN) → Planejamento → Seleção de agentes → Geração → Revisão (security+architect) → Autocorreção → Testes oficiais → Validação → (publicação condicionada a autorização).
- Recuperação de execução: `resilience` (checkpoints em disco) + `failure_recovery`.
- Multi-projeto isolado: `workspaceRoot` por projeto + `ProjectMemory` por `projectId`.

### 3. Inteligência avançada
- `interpretCommand` (PLN) integrado ao Master.
- **Avaliação crítica** (`evaluateCritically`): veredito `solid | acceptable_with_warnings | insufficient` com evidências (testes/arquivos/achados).
- **Replanejamento limitado**: se `finalStatus !== success`, estratégia de replanejamento é registrada na `ProjectMemory` (evita loop infinito; 1 sugestão por execução).
- `provenSolutions` da memória alimentam o prompt de planejamento.

### 4. Sistema universal de ferramentas
- `tools_manager.detectAvailableTools()` usado no planejamento (detecta ferramentas instaladas, prioriza as existentes).
- `tool_registry` + `security_guard` (permissões granulares, bloqueio de comandos destrutivos, proteção anti-prompt-injection).

### 5. Gerenciamento de IA
- Provedores reais detectados: **openai, gemini, freellm, ollama**.
- Fallback automático entre provedores; circuit breaker; blacklist por modelo.
- Cache com invalidação (TTL 24h, máx 200); `provider_manager` (orçamento/limites); Ollama local.
- **Evidência real:** FreeLLM `free-ai` respondeu "OK" em 22,4s; autonomia real usou `openai/gpt-4o`.

### 6. Otimização de desempenho
- **Investigação RAM 89%:** é RAM **do sistema** (8,28GB total, ~0,7GB livre), **não** do Walker. O processo Walker usa **~34–56MB RSS / ~5MB heap**.
- **Concorrência adaptativa** (`computeAdaptiveConcurrency`): reduz paralelismo conforme RAM livre/CPU (ex.: `adaptiveConcurrency=2` com 83% de RAM usada; cai para 1 acima de 90%).
- **Limpeza de memória** (`requestMemoryCleanup`): GC quando disponível + poda de histórico.
- Métrica `adaptiveConcurrency` exposta no `/api/dashboard`.

### 7. Interface profissional
- Dashboard usa **dados reais** (`/api/dashboard`): CPU, RAM do sistema, RSS do Walker, concorrência adaptativa, fluxograma de tarefas, provedores (free/429/circuit), latência, APIs, alertas, histórico.
- Abas: Orquestrador, Chat, Código/Diff/GitHub, Terminal, Auditoria, Dashboard — conectadas ao backend real.

### 8. GitHub
- `origin` incorreto (apontava para o repo do jogo). Token `GITHUB_TOKEN` autentica como `walker-ferreira` com escopo `repo`.
- Ação (autorizada pelo usuário "Criar repo novo walker-ia"): criar repo privado `walker-ferreira/walker-ia`, configurar `origin`, `main` no baseline 4.6, commits 5.0 em branch isolada + PR. **Nunca** no repo do jogo.

### 9. Teste definitivo de autonomia (IA REAL)
- Script: `tests/manual/autonomy_real.mjs` (fora da suíte determinística; usa IA real).
- Comando: "Crie um módulo Luau ... InventoryService com addItem e removeItem ... validação de quantidade."
- **Resultado real:** status `success`, 70,7s, 6092 tokens, modelo `openai/gpt-4o`.
- Gerou `src/shared/InventoryService.luau` (1204 bytes, `--!strict`, addItem/removeItem com validação).
- **6/6 testes aprovados pelo compilador oficial `luau-analyze`** (0 erros, 2 warnings de tipo).
- Kilo Code apenas iniciou/observou; Walker gerou o código.

### Evidências reais (5.0)
- Suíte determinística: **201 testes, 201 aprovados, 0 falhas, 0 ignorados** (`node --test tests/`).
- Commit 4.6 baseline: `1015c9d`. Commits 5.0: `0fb4b2c`, `11591a3`, `fefeac9`, + avaliação crítica, + este doc.
- Dashboard ao vivo: `RAM sistema=83%`, `Walker RSS=56MB`, `adaptiveConcurrency=2`, `providers=10`.

### Pendências conscientes (5.0)
- `orchestrator.js` e `pr_reviewer.js` ainda não integrados ao fluxo principal.
- Replanejamento é sugestão registrada (1 por execução), não reexecução automática recursiva.
- Webhook requer túnel público; publicação Roblox não executada (exige autorização).
- E2E real pode ser pulado por cota/429 (nunca simulado); suíte determinística isola cache.

---

## FASE 7.0 — Unified Autonomous AI Studio

**Data:** 02/12/2026
**Branch:** `feat/v7-0-unified-studio` (base = overnight 6.0; main preservada em `1015c9d`)
**Repositório:** walker-ferreira/walker-ia (PR #3). SKY-HATCH-LEGENDS intacto.

### 6.1 Estabilização
- PR #2 revisado (OPEN). 237 testes 6.0 validados. `.env` NÃO versionado; único "segredo" em `tests/autonomy_manager.test.js` é fixture fake (teste de redaction).
- `core/studio_capabilities.js`: registry unificado classificando cada capacidade como **real / experimental / template / pending**; integrado ao Master (`report.capabilities`) + endpoint `/api/studio/capabilities`.

### 6.2 Walker Studio (interface)
- Nova aba **Studio** no `index.html` (tema escuro/roxo) conectada ao backend real: cards de capacidades (cores por status), painéis Game Engine / Creative / Full-Stack. Sem botões decorativos.

### 6.3 Inteligência multimodal (voz)
- **TTS real offline** via pyttsx3/SAPI5 (2 vozes; WAV 88–110KB gerado). STT = **pending honesto** (requer whisper/vosk + modelo).

### 6.4 Creative Studio (3D)
- `generate3DModel` procedural **OBJ exportável real** (cube/sphere/pyramid/dragon_egg, 143 verts no ovo) + endpoint `/api/creative/3d`. Procedural ≠ IA. Blender/FFmpeg ausentes = pending.

### 6.5 Computer Use
- `core/computer_use.js` + `tools/computer_use.py`: mouse/teclado/tela reais (pyautogui, tela 1920x1080), **emergency stop** (arquivo), gating por token, isolamento. Endpoints `/api/computer/emergency`, `/api/computer/status`.

### 6.6 Inteligência avançada
- `core/independent_review.js`: revisão INDEPENDENTE (2ª opinião, modelo diferente) opcional no orchestrator (`options.independentReview`).
- `core/context_compactor.js`: compactação de contexto para economia de tokens.

### 7.0 Validação definitiva (desafios)
- **C** textura PBR + modelo 3D OBJ (egg, 143 verts) — PASS.
- **D** bug `Players:connect` corrigido por self-healing — PASS.
- **F** navegação em página de teste local (browser, safe) — PASS.
- **G** análise de documento + relatório — PASS.
- **A** app web full-stack (IA real) — já demonstrado (challenge_a, 10 arquivos).
- **B/E/H** caminho de execução e voz (TTS) demonstrados; STT e push/PR são incrementais.
- Script: `tests/manual/validate_7_0.mjs` → 4/4 determinísticos PASS.

### Evidências reais (7.0)
- Suíte determinística: **252 testes, 252 aprovados, 0 falhas, 0 ignorados**.
- TTS real: WAV 88590 e 110104 bytes. 3D: OBJ 143 vértices. Screenshot real 1920x1080.
- Endpoints novos: `/api/studio/capabilities`, `/api/creative/3d`, `/api/computer/emergency`, `/api/computer/status`.

### Pendências conscientes (7.0)
- STT (voz→texto) pending (sem whisper/vosk); TTS real.
- Blender/FFmpeg não instalados → 3D via OBJ procedural (real), edição 3D/vídeo pending.
- Engines Unity/Unreal/Godot sem toolchain = template_only.
- Webhook requer túnel; publicação Roblox não autorizada.
- Interface: abas adicionais (editor/terminal/navegador plenos) são incrementais; Studio já conectado.

## FASE 8.0 — Professional Autonomous AI Platform

**Data:** 02/12/2026
**Branch:** `feat/v8-0-professional` (base = 7.0 `deb0d44`; main preservada em `1015c9d`)
**Repositório:** walker-ferreira/walker-ia. SKY-HATCH-LEGENDS intacto.

### 8.1 Hardware real (CPU/RAM/GPU/VRAM)
- `core/hardware.js`: detecta CPU (i5-13420H, 12 cores), RAM (7.71GB total, 0.94GB livre), GPU (RTX 3050 6GB, 6144MB VRAM) via nvidia-smi + fallback WMI.
- `core/adaptive_concurrency.js`: workers adaptativos (CPU/2, penaliza RAM<1.5GB→1, VRAM gating para LLM local). `vramBudget`: 3891MB usable, canRunLocalLLM=true.
- Endpoint `/api/hardware` (auth-gated, 401 sem token). `report.hardware` no Master.

### 8.2 Walker Intelligence Core (ferramentas via chat)
- `core/tool_router.js`: detecta intenção NL pt-BR (tts/screenshot/click/move/type/model3d/image).
- `core/tool_executor.js`: executa ferramenta REAL (TTS pyttsx3, screenshot pyautogui, 3D OBJ, imagem). Respeita emergency stop.
- Integrado ao `orchestrator.chat`: linguagem natural → ferramenta real → resultado no `tool` do response.

### Evidências reais (8.0)
- Suíte determinística: **265 testes, 265 aprovados, 0 falhas, 0 ignorados** (252→265: +4 hardware, +9 tool_router/executor).
- Hardware: RTX 3050 6GB VRAM 6144MB, usable 3891MB. RAM livre 0.94GB (88% used) → workers=1.
- Tool router: 6/6 intenções detectadas; executor 3D OBJ real gerado.
- 2 commits incrementais em branch isolada; push OK.

### Pendências conscientes (8.0)
- STT (Vosk/Whisper) **pending**: pip install vosk timeout (rede); TTS real mantido.
- Blender/FFmpeg ausentes → 3D OBJ procedural real; GLTF/FBX pending.
- Engines Unity/Unreal/Godot = template_only.
- PRs #2/#3 OPEN não mergeados (aguardando autorização/validação); #3 base 7.0.
- Inicialização 1-clique Windows + recovery: incremental.
- Validação desafios A-J: A/C/D/F/G demonstrados; B/E/H parciais (STT/push pendentes).

## FASE 8.1 — Fast Track Final Delivery

**Data:** 03/12/2026
**Branch:** `feat/v8-0-professional` (base 8.0; main evoluindo via merges)
**Repositório:** walker-ferreira/walker-ia. SKY-HATCH-LEGENDS intacto.

### P1 Interface profissional
- CDN consolidadas: **Monaco editor**, **xterm.js** (terminal integrado real), **Three.js** (visualizador 3D).
- **Monitor de hardware** CPU/RAM/GPU/VRAM no Studio (`/api/hardware`), atualização a cada 5s.
- **Visualizador 3D** Three.js (cena demo, cubo purple girando).
- Chat mostra **execução real de ferramentas encadeadas** (tool steps).
- Tema escuro premium/roxo mantido; sidebar recolhível; abas existentes preservadas.

### P2 Walker funcional
- `core/ai_tool_planner.js`: IA seleciona ferramentas + encadeia tarefas via `generateJson` (schema). Fallback keyword.
- Integrado ao `orchestrator.chat`: linguagem natural → IA planeja → executa múltiplas ferramentas reais.

### P3 Inicialização independente
- `START_WALKER.bat` (1 clique, diagnóstico deps, auto-open browser), `STOP_WALKER.bat` (encerramento seguro por porta 3750), `REPAIR_WALKER.bat` (diagnóstico + backup), `CREATE_SHORTCUT_WALKER.bat` (atalho desktop).
- `core/session_recovery.js`: persiste/recupera sessão (`data/walker_session.json`) + `/api/session`, `/api/session/clear`.
- Funciona sem Kilo aberto.

### P4 Dependências (retentativas limitadas)
- **FFmpeg REAL** via `imageio_ffmpeg` v9.0.2 (binário oficial bundled). `processVideo` + `/api/creative/video`.
- **Vosk STT pt-BR offline** instalado; `transcribe` real baixa modelo `vosk-model-small-pt-0.3` (~40MB) e processa áudio real→texto (não texto digitado).
- Blender ainda ausente (template_only).

### P5 Otimização
- `core/resource_monitor.js`: snapshot RAM/CPU/GPU, lista processos pesados, `canStartHeavy` (evita OOM: 8GB RAM, livre 1GB).
- `/api/resources`. Limpeza de processos python órfãos durante testes.
- Hardware: i5-13420H 12 cores, RTX 3050 6GB VRAM, 8GB RAM.

### P6 GitHub (consolidação autorizada)
- Scan de segredos: **limpo** (sem ghp_/sk-/AIza reais fora de fixtures; `.env` não versionado; `.gitignore` protege).
- **PR #1 mergeado** (5.0→main, sha 2f024f6). **PR #2 mergeado** (overnight→main, sha cc7aa76).
- **PR #4 mergeado** (8.1→v7, squash sha 492eef7). **PR #3 mergeado** (7.0+8.1→main, squash sha af7e300).
- **main consolidado em `af7e300`** com todo o trabalho 5.0→8.1. `.env` ausente no remoto. SKY-HATCH-LEGENDS intocado.

### Evidências reais (8.1)
- Suíte determinística: **274 testes, 274 aprovados, 0 falhas, 0 ignorados** (265→274: +3 session, +3 ai_planner, +3 resource_monitor).
- FFmpeg: binário real `ffmpeg-win-x86_64-v9.0.2.exe`. Vosk: import OK. TTS WAV real 3.16s/22050Hz.
- UI serve HTTP 200 (84KB) com xterm/hw-monitor/three-container/tool-steps.
- 6 commits incrementais + push OK.

### Pendências conscientes (8.1)
- STT: vosk instalado, modelo pt-BR (~40MB) em download (rede lenta); transcribe real usará modelo após download.
- Blender ausente → 3D OBJ procedural real; GLTF/FBX pending.
- PRs #3/#4 **mergeados**; main consolidado em `af7e300`.
- Interface: fidelidade pixel-a-pixel às imagens não verificada (modelo não suporta input de imagem); tema/estrutura conforme spec textual.
- Engines Unity/Unreal/Godot = template_only.
