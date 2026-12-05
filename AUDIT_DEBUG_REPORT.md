# Walker IA — Audit Debug Report

**Branch**: `audit/walker-full-debug`
**Date**: 2026-12-05
**Purpose**: Complete source snapshot for external debugging by ChatGPT

---

## 1. Current Issues Reported

### 1.1 Botão "Enviar" não funciona
- Clique no botão de envio no Composer não dispara a mensagem
- Nenhuma requisição visível na aba Network
- Console não mostra erros explícitos

### 1.2 Botão "Nova Conversa" não funciona
- Clique no botão "Nova Conversa" na WelcomeScreen/HomeView não cria sessão
- Não navega para a view de chat
- `newSession()` em `ChatView.tsx:280-283` e `App.tsx:154-161` podem não estar conectados

### 1.3 Logs não registram atividades
- Painel de Logs (BottomPanel > Logs tab) mostra "Sem eventos de auditoria"
- Endpoint `/api/audit` retorna array vazio
- Eventos do `eventBus` não estão sendo persistidos

### 1.4 Agentes não executam comandos
- Painel de Agentes mostra agentes mas status fica em "idle"
- Tasks não progridem (progress 0%)
- Orquestrador não dispara execução automática

### 1.5 Integração Frontend-Backend incompleta
- Token de autenticação injetado no HTML mas alguns endpoints retornam 401
- SSE streaming funciona via API direta mas não via UI
- WebSocket/EventSource para `/api/events/stream` pode não estar conectando

---

## 2. Arquitetura do Walker IA

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite)                   │
│  ├─ App.tsx — Root, layout, state, routing, views              │
│  ├─ components/                                                  │
│  │   ├─ ChatView.tsx — Chat, streaming, composer, attachments  │
│  │   ├─ Topbar.tsx — Mode/model/autonomy, metrics, project     │
│  │   ├─ Sidebar.tsx — Navigation, view switching               │
│  │   ├─ ConversationsPanel.tsx — History, search, pin, export  │
│  │   ├─ AgentsPanel.tsx — Agents + tasks, filters, expand      │
│  │   ├─ TerminalView.tsx — xterm.js tabs, search, collapse     │
│  │   ├─ ExplorerView.tsx — File tree, drag-drop, project       │
│  │   ├─ BottomPanel.tsx — Terminal/Logs/Problems/Git tabs      │
│  │   └─ SecondaryViews.tsx — Dashboard, Studio, Game, etc.     │
│  ├─ api.ts — fetch wrapper + SSE streamChat                    │
│  ├─ types.ts — TypeScript interfaces                           │
│  └─ index.css — Design system (CSS variables, components)      │
└─────────────────────────────────────────────────────────────────┘
                              │
                    HTTP / SSE (port 3750)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (Node.js ESM)                       │
│  ├─ control_center/server.js — HTTP server, routes, auth       │
│  ├─ core/                                                        │
│  │   ├─ orchestrator.js — Main coordinator, commands, chat     │
│  │   ├─ model_router.js — Mode/model selection, providers      │
│  │   ├─ ai_connector.js — Multi-provider streaming (OpenAI,    │
│  │   │   Gemini, Anthropic, FreeLLM, Ollama, custom)           │
│  │   ├─ tool_registry.js — Tool definitions (shell, file, etc.) │
│  │   ├─ tool_executor.js — Tool execution, validation          │
│  │   ├─ tool_router.js — Tool routing, planning                │
│  │   ├─ ai_tool_planner.js — AI-powered tool planning          │
│  │   ├─ task_queue.js — Task management, persistence           │
│  │   ├─ resource_monitor.js — CPU/RAM/GPU/VRAM, heavy processes │
│  │   ├─ provider_optimizer.js — Provider selection, budgets    │
│  │   ├─ provider_manager.js — Provider detection, registration │
│  │   ├─ session_recovery.js — Session persistence/recovery      │
│  │   ├─ hardware.js — Hardware detection, VRAM budget          │
│  │   ├─ shared_memory.js — Cross-agent memory                  │
│  │   ├─ project_memory.js — Project-specific memory            │
│  │   ├─ audit_logger.js — Structured audit logging             │
│  │   ├─ events.js — Event bus (pub/sub)                        │
│  │   ├─ auth.js — Token auth, host validation                  │
│  │   ├─ authorization.js — Project permissions                 │
│  │   ├─ workspace.js — Workspace resolution                    │
│  │   └─ config.js — Environment loading                        │
│  ├─ connectors/                                                  │
│  │   └─ ai_connector.js — Provider implementations             │
│  └─ data/                                                        │
│      ├─ .walker_token — Auth token (gitignored)                │
│      └─ workspace_skyhatch/ — SKY-HATCH-LEGENDS workspace      │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. Fluxo do Botão "Enviar"

```
User clicks "Enviar" (ChatView.tsx:236-275 Composer)
        │
        ▼
Composer.send() → ChatView.send() (line 103-147)
        │
        ▼
Creates user message + empty assistant message (streaming: true)
        │
        ▼
streamChat(message, mode, model, onEvent, abortSignal) (api.ts:23-55)
        │
        ▼
POST /api/chat/stream with { message, mode, model }
        │
        ▼
Server: control_center/server.js:275-319
        │
        ├─ Validates token (X-Walker-Token header)
        ├─ Resolves mode via orchestrator.router.resolveMode()
        ├─ Selects candidates via orchestrator.router.selectCandidates()
        ├─ For each candidate:
        │   ├─ Checks orchestrator.ai.isConfigured(provider)
        │   ├─ Streams via orchestrator.ai.streamProvider()
        │   │   └─ Yields chunks → SSE 'chunk' events
        │   ├─ On complete: records to memory, sends 'done' event
        │   └─ On error: tries next candidate (fallback)
        └─ If no streaming: falls back to orchestrator.chat()
        │
        ▼
Frontend: streamChat() reads SSE, calls onEvent({event, data})
        │
        ▼
ChatView updates assistant message text incrementally
        │
        ▼
On 'done': marks streaming=false, sets meta with provider/model/time
```

**Potential Break Points**:
1. `composerRef` was removed but `ref={composerRef}` may still exist in JSX
2. `send` callback not properly passed to Composer
3. `busy` state not reset on error
4. Token not sent in fetch headers (check `api.ts:getToken()`)

---

## 4. Fluxo do Botão "Nova Conversa"

### WelcomeScreen (ChatView.tsx:285-313)
```
<WelcomeScreen onPick={send} onNewSession={newSession} />
```
- `newSession()` defined at ChatView.tsx:280-283:
```typescript
function newSession() {
  return api<{ id: string }>('/api/conversations/session/new', 
    { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) })
    .then(res => res?.id);
}
```

### HomeView (App.tsx:337-429)
```
<HomeView onNewSession={newSession} onOpenProject={...} layout={layout} applyLayout={applyLayout} setView={setView} />
```
- `newSession` from App.tsx:154-161:
```typescript
const newSession = useCallback(async () => {
  const res = await api<{ id: string }>('/api/conversations/session/new', 
    { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) });
  if (res?.id) {
    setActiveSession(res.id);
    setSessionNonce(n => n + 1);
    setView('chat');
  }
}, []);
```

### Server Endpoint (server.js:371-375)
```javascript
if (pathname === '/api/conversations/session/new' && req.method === 'POST') {
  if (!orchestrator.memory?.createSession) return sendJson(res, 200, { id: null });
  const { title } = await parseJsonBody(req).catch(() => ({ title: null }));
  return sendJson(res, 200, { id: orchestrator.memory.createSession(title || 'Nova conversa') });
}
```

**Potential Break Points**:
1. `onNewSession` prop not passed correctly to WelcomeScreen/HomeView
2. `api()` call fails silently (catch returns undefined)
3. `setView('chat')` not triggering re-render
4. `loadSessionId` / `loadNonce` not updated in ChatView props

---

## 5. Fluxo dos Eventos SSE

### Frontend Connection (App.tsx useEffect)
```typescript
// No explicit EventSource connection in current code
// Events only via /api/chat/stream response
```

### Server SSE Endpoint (server.js:224-239)
```javascript
if (pathname === '/api/events/stream') {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', ... });
  res.write('retry: 2000\n\n');
  const listener = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  eventBus.on('*', listener);
  req.on('close', () => eventBus.off('*', listener));
  return;
}
```

### EventBus (core/events.js)
- `eventBus.emit(eventName, data)` — used by orchestrator, tools, etc.
- `eventBus.on('*', listener)` — catches all events for SSE

**Issue**: Frontend doesn't establish persistent `/api/events/stream` connection. Real-time updates (agent status, task progress, logs) won't appear without it.

---

## 6. Fluxo do Orquestrador

### Entry Points
1. **Chat**: `orchestrator.chat({ message, mode, model })` → `core/orchestrator.js`
2. **Command**: `orchestrator.runCommand(command, options)` → autonomous pipeline
3. **Stream Chat**: `orchestrator.ai.streamProvider(...)` → `connectors/ai_connector.js`

### Orchestrator.chat() (core/orchestrator.js)
```
1. Resolve mode via router
2. Select provider candidates via router.selectCandidates()
3. For each candidate:
   a. Check if configured (ai.isConfigured)
   b. Call provider.generateText() or .streamProvider()
   c. On success: record to memory, return result
   d. On error: log, try next candidate (fallback)
4. If all fail: return error response
```

### Autonomous Execution (runCommand)
```
1. Parse command → intent via interpretCommandAsync()
2. Build plan via buildPlan()
3. Queue tasks via taskQueue.add()
4. Execute via taskQueue.process() with agents
5. Emit events via eventBus for UI updates
```

---

## 7. Endpoints Utilizados

| Endpoint | Method | Frontend Caller | Purpose |
|----------|--------|-----------------|---------|
| `/api/chat/stream` | POST | `api.ts:streamChat()` | Streaming chat (SSE) |
| `/api/chat` | POST | `orchestrator.chat()` | Non-streaming chat |
| `/api/conversations/session/new` | POST | `ChatView.newSession()`, `App.newSession` | Create session |
| `/api/conversations/sessions` | GET | `ConversationsPanel.load()` | List sessions |
| `/api/conversations/session/messages` | GET | `ChatView` loadSessionId | Load session messages |
| `/api/conversations/session/rename` | POST | `ConversationsPanel.saveRename()` | Rename session |
| `/api/conversations/session/delete` | POST | `ConversationsPanel.del()` | Delete session |
| `/api/conversations/session/archive` | POST | `ConversationsPanel.toggleArchive()` | Archive session |
| `/api/resources` | GET | `Topbar`, `DashboardView` | CPU/RAM/GPU metrics |
| `/api/providers/optimized` | GET | `Topbar`, `DashboardView` | Provider status |
| `/api/status` | GET | `App` polling, `DashboardView` | System status |
| `/api/fs` | GET | `ExplorerView` | File tree |
| `/api/fs/read` | GET | `EditorView`, `ExplorerView` | Read file |
| `/api/fs/write` | POST | `EditorTabs.saveFile()` | Write file |
| `/api/git/status` | GET | `DashboardView`, `BottomPanel` | Git status |
| `/api/audit` | GET | `BottomPanel.LogsView` | Audit logs |
| `/api/tasks` | GET | `DashboardView`, `AgentsPanel` | Task queue |
| `/api/agents/pool` | GET | `DashboardView`, `AgentsPanel` | Agent pool |
| `/api/mode` | POST | `Topbar` mode change | Set mode/model |
| `/api/autonomy` | GET/POST | `Topbar` autonomy | Autonomy level |
| `/api/events/stream` | GET | (Not connected) | Real-time events |
| `/api/tools/exec` | POST | Terminal, agents | Execute shell command |

---

## 8. Sistema de Logs

### Audit Logger (core/audit_logger.js)
- `auditLogger.log(type, message, metadata)` — structured logging
- `auditLogger.readRecent(limit)` — retrieve recent entries
- Writes to `data/audit/` as JSONL files

### Event Bus (core/events.js)
- `eventBus.emit(eventName, data)` — fire event
- `eventBus.on(eventName, listener)` — subscribe
- `eventBus.on('*', listener)` — catch-all for SSE

### Current Issue
- `/api/audit` returns `{ entries: [] }` — no logs being written
- `eventBus` events not persisted to audit logger
- Frontend LogsView polls `/api/audit?limit=30` every 6s but gets empty array

---

## 9. Sistema de Agentes

### Agent Pool (core/orchestrator.js → masterAgent.agentPool)
- Agents registered via `core/agent_registry.js` (SPECIALIZED_AGENTS)
- Pool manages lifecycle: spawn, assign task, collect result, recycle
- Status: `idle` | `working` | `done` | `error`

### Task Queue (core/task_queue.js)
- Tasks: `{ id, title, agent, status, progress, priority, dependencies }`
- Status: `pending` | `running` | `completed` | `failed` | `interrupted`
- `taskQueue.process()` executes tasks with assigned agents

### Current Issue
- Agents show in panel but never transition from `idle` to `working`
- `taskQueue.process()` may not be running
- No tasks being added to queue from chat/commands

---

## 10. Erros do Console (Navegador)

### ReferenceError: layout is not defined
- **Fixed**: Passed `layout` prop to `HomeView` in `App.tsx`
- Was at `App.tsx:412` in `LAYOUTS.map()` callback

### Missing Imports (Fixed)
- `Clock` in `ChatView.tsx` → added to lucide-react import
- `Duplicate` removed from `ChatView.tsx` (not in lucide-react)
- `X`, `ChevronUp` in `TerminalView.tsx` → added
- `FileCode`, `Scale`, `X`, `History` in `SecondaryViews.tsx` → added

### TypeScript Errors (Remaining in SecondaryViews.tsx)
- Spread types, implicit any, JSX element issues — non-blocking for runtime

---

## 11. Últimas Alterações (Git Diff Summary)

### Frontend
- `App.tsx`: Smart layouts, project switching, composer settings, HomeView props
- `ChatView.tsx`: Tool cards, expanded editor, attachments, composer settings
- `Topbar.tsx`: Hardware panel, provider health, project selector
- `ConversationsPanel.tsx`: Search, pin, archive, export, duplicate
- `AgentsPanel.tsx`: Filters, expand/collapse, task controls
- `TerminalView.tsx`: Tabs, search, collapse, status bar
- `SecondaryViews.tsx`: Dashboard responsive, Studio enhancements
- `index.css`: Complete design system rewrite
- `types.ts`: Added ToolChat, loadPct to CPU

### Backend
- `server.js`: Project workspace resolution, provider optimized, resource monitor
- `core/resource_monitor.js`: Async, Windows CPU via wmic
- `core/provider_optimizer.js`: FreeLLM detection, VRAM budget
- `core/hardware.js`: VRAM budget export
- `core/tool_executor.js`: Command execution fixes

---

## 12. Instruções para Reproduzir

### Pré-requisitos
- Node.js 18+
- Windows (tested on Windows 11)
- Git

### Instalação
```bash
git clone https://github.com/walker-ferreira/walker-ia.git
cd walker-ia
git checkout audit/walker-full-debug

# Backend
cd control_center
npm install  # if package.json exists, otherwise uses native modules

# Frontend
cd ../frontend
npm install
npm run build
cp -r dist/* ../control_center/public/

# Iniciar servidor
cd ../control_center
node server.js
```

### Acessar
- Abrir `http://127.0.0.1:3750/`
- Token injetado automaticamente no HTML (`meta[name="walker-token"]`)

### Testar Problemas
1. **Nova Conversa**: Clicar botão "Nova Conversa" na tela inicial → deve criar sessão e ir para chat
2. **Enviar mensagem**: Digitar no composer, clicar "Enviar" → deve aparecer streaming response
3. **Logs**: Abrir BottomPanel > Logs → deve mostrar eventos de auditoria
4. **Agentes**: Ver painel direito → agentes devem executar tarefas ao enviar comando
5. **Dashboard**: View "Dashboard" → métricas, providers, git, tasks devem carregar

### Testar APIs Diretas
```bash
TOKEN=$(cat data/.walker_token)
curl -H "X-Walker-Token: $TOKEN" http://127.0.0.1:3750/api/resources
curl -H "X-Walker-Token: $TOKEN" -X POST -H "Content-Type: application/json" -d '{"message":"teste","mode":"AUTOFREE","model":"auto"}' http://127.0.0.1:3750/api/chat/stream
```

---

## 13. Comandos Úteis

```bash
# Ver logs do servidor
node server.js 2>&1

# Build frontend
cd frontend && npm run build

# Type check
cd frontend && npx tsc --noEmit

# Ver status git
git status
git diff HEAD~1 --stat

# Ver arquivos modificados
git diff --name-only
```

---

## 14. Arquivos de Configuração Principais

- `frontend/vite.config.ts` — Vite config, chunk splitting
- `frontend/tsconfig.json` — TypeScript config
- `frontend/package.json` — Dependencies
- `control_center/server.js` — Main server entry
- `.gitignore` — Excludes .env, node_modules, tokens, workspaces

---

## 15. Notas para o Auditor

1. **Não há .env no repositório** — credenciais devem ser configuradas localmente
2. **FreeLLM é o único provider funcionando** — OpenAI/Gemini/Anthropic sem créditos/chaves
3. **SKY-HATCH-LEGENDS workspace** em `data/workspace_skyhatch/` — preservado
4. **Build artifacts** em `control_center/public/assets/` — commitados para auditoria
5. **SSE streaming** funciona via API direta — problema é integração UI
6. **EventSource** para `/api/events/stream` não conectado no frontend
7. **Audit logger** não recebe eventos do `eventBus` — gap de integração

---

*Relatório gerado automaticamente para auditoria externa. Dados sensíveis removidos.*