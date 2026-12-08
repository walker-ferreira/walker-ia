import {
  Home, MessageSquare, FolderTree, FileCode, Code, Users, Zap, Terminal, Globe,
  Monitor, Cpu, GitBranch, Brain, Network, ScrollText, Settings,
  ChevronLeft, ChevronRight, BarChart3, Sparkles, Activity, Database,
  FolderOpen, Pin, Archive, ListChecks, Layers, Shield, TestTube,
  Wrench, Server, GitMerge, MemoryStick, Palette, Joystick
} from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import type { ReactNode } from 'react';

export type ViewId =
  | 'home' | 'chat' | 'projects' | 'files' | 'editor'
  | 'agents' | 'tasks' | 'terminal' | 'browser' | 'studio'
  | 'game' | 'computer' | 'github' | 'models' | 'dashboard'
  | 'audit' | 'settings' | 'autonomous' | 'creative' | 'execution'
  | 'memory' | 'diagnostics';

const NAV_GROUPS = [
  {
    id: 'workspace',
    title: 'WORKSPACE',
    items: [
      { id: 'home', label: 'Visão Geral', icon: <Home size={16} />, shortcut: '1' },
      { id: 'chat', label: 'Conversas', icon: <MessageSquare size={16} />, shortcut: '2' },
      { id: 'projects', label: 'Projetos', icon: <FolderTree size={16} />, shortcut: '3' },
      { id: 'files', label: 'Arquivos', icon: <FileCode size={16} />, shortcut: '4' },
      { id: 'editor', label: 'Editor', icon: <Code size={16} />, shortcut: '5' },
    ]
  },
  {
    id: 'intelligence',
    title: 'INTELIGÊNCIA',
    items: [
      { id: 'agents', label: 'Agentes', icon: <Users size={16} />, shortcut: 'A' },
      { id: 'tasks', label: 'Plano de Execução', icon: <ListChecks size={16} />, shortcut: 'T' },
      { id: 'autonomous', label: 'Autônomo', icon: <Brain size={16} /> },
      { id: 'execution', label: 'Execução', icon: <Zap size={16} /> },
      { id: 'dashboard', label: 'Dashboard', icon: <BarChart3 size={16} />, shortcut: 'D' },
      { id: 'models', label: 'Modelos e APIs', icon: <Network size={16} /> },
      { id: 'memory', label: 'Memória', icon: <Database size={16} /> },
    ]
  },
  {
    id: 'development',
    title: 'DESENVOLVIMENTO',
    items: [
      { id: 'terminal', label: 'Terminal', icon: <Terminal size={16} /> },
      { id: 'game', label: 'Game Studio', icon: <Joystick size={16} /> },
      { id: 'creative', label: 'Creative Studio', icon: <Palette size={16} /> },
      { id: 'browser', label: 'Navegador', icon: <Globe size={16} /> },
      { id: 'computer', label: 'Computer Use', icon: <Cpu size={16} /> },
      { id: 'github', label: 'GitHub', icon: <GitBranch size={16} /> },
      { id: 'audit', label: 'Auditoria', icon: <ScrollText size={16} /> },
      { id: 'settings', label: 'Configurações', icon: <Settings size={16} /> },
    ]
  },
  {
    id: 'system',
    title: 'SISTEMA',
    items: [
      { id: 'diagnostics', label: 'Diagnóstico', icon: <Activity size={16} /> },
    ]
  }
];

interface Props {
  version?: string;
  view: ViewId;
  onView: (v: ViewId) => void;
  collapsed: boolean;
  onToggle: () => void;
  connected?: boolean | null;
  leftTab: 'files' | 'conv' | 'agents' | 'tasks';
  setLeftTab: (tab: 'files' | 'conv' | 'agents' | 'tasks') => void;
  explorerW: number;
  setExplorerW: (w: number | ((prev: number) => number)) => void;
  project: string;
  openFile: (path: string, name: string) => void;
  activeSession: string | null;
  onSelectSession?: (id: string) => void;
  sessionNonce: number;
  specs: any[];
  agents: any[];
  tasks: any[];
}

export default function Sidebar({
  version, view, onView, collapsed, onToggle, connected,
  leftTab, setLeftTab, explorerW, setExplorerW,
  project, openFile, activeSession, onSelectSession, sessionNonce,
  specs, agents, tasks
}: Props) {
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const officialVersion = version || 'V10.2';

  const handleNavClick = (id: ViewId) => {
    if (id === 'chat' && !activeSession) {
      onView(id);
      return;
    }
    onView(id);
  };

  const getActiveGroup = () => {
    for (const group of NAV_GROUPS) {
      if (group.items.some(item => item.id === view)) return group.id;
    }
    return 'workspace';
  };

  return (
    <nav
      className={`flex flex-col h-full overflow-hidden ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Navegação principal"
      style={{ minWidth: collapsed ? '56px' : '280px', width: collapsed ? '56px' : '280px' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 h-[var(--topbar-height)] px-3 border-b border-border-default bg-bg-elevated/50 flex-shrink-0">
        {!collapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <div className="logo-tech flex-shrink-0" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="wordmark-walker text-sm leading-tight">WALKER IA</div>
              <span className="text-[10px] text-text-dim font-mono">{officialVersion}</span>
            </div>
          </div>
        )}
        <button
          onClick={onToggle}
          title={collapsed ? 'Expandir navegação (B)' : 'Recolher navegação (B)'}
          aria-label={collapsed ? 'Expandir navegação' : 'Recolher navegação'}
          className="toolbar-btn flex-shrink-0"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 min-h-0 overflow-auto px-2 py-2 scrollbar-thin" ref={scrollRef}>
        {NAV_GROUPS.map((group, groupIndex) => (
          <section
            key={group.id}
            className={`mb-3 ${hoveredGroup === group.id ? 'group-hovered' : ''}`}
            onMouseEnter={() => !collapsed && setHoveredGroup(group.id)}
            onMouseLeave={() => setHoveredGroup(null)}
          >
            {!collapsed && (
              <div className="flex items-center gap-2 px-2 py-1.5">
                <h2 className="text-[10px] font-semibold text-text-dim tracking-wider uppercase flex-1">
                  {group.title}
                </h2>
                <span className="divider" />
              </div>
            )}
            <div className="space-y-1">
              {group.items.map(item => {
                const isActive = view === item.id;
                return (
                <button
                  key={item.id}
                  title={collapsed ? (item.shortcut ? `${item.label} (${item.shortcut})` : item.label) : ''}
                  aria-label={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`sidebar-nav-item w-full ${collapsed ? 'justify-center' : 'justify-start'} ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item.id as ViewId)}
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <span className="icon" style={{ width: '20px', height: '20px', flexShrink: 0 }}>{item.icon}</span>
                  {!collapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!collapsed && item.shortcut && (
                    <kbd className="px-1.5 py-0.5 bg-bg-input border border-border-default rounded text-[9px] text-text-dim font-mono flex-shrink-0 ml-auto">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
                );
              })}
            </div>
          </section>
        ))}

        {/* Explorer Tabs when in files view */}
        {!collapsed && view === 'files' && (
          <section className="mt-4 pt-4 border-t border-border-subtle">
            <div className="flex items-center gap-1 px-1 mb-2">
              {(['files', 'conv', 'agents', 'tasks'] as const).map(tab => (
                <button
                  key={tab}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
                    leftTab === tab
                      ? 'text-purple-300 bg-purple-600/10 border border-purple-500/15'
                      : 'text-text-muted hover:text-white hover:bg-bg-hover'
                  }`}
                  onClick={() => setLeftTab(tab)}
                  title={tab === 'files' ? 'Arquivos' : tab === 'conv' ? 'Conversas' : tab === 'agents' ? 'Agentes' : 'Tarefas'}
                >
                  {tab === 'files' && <FolderOpen size={13} className="mx-auto" />}
                  {tab === 'conv' && <MessageSquare size={13} className="mx-auto" />}
                  {tab === 'agents' && <Users size={13} className="mx-auto" />}
                  {tab === 'tasks' && <ListChecks size={13} className="mx-auto" />}
                </button>
              ))}
            </div>

            {leftTab === 'files' && (
              <ExplorerViewInline project={project} onOpen={openFile} width={explorerW} />
            )}
            {leftTab === 'conv' && (
              <ConversationsPanelInline
                project={project}
                activeId={activeSession}
                nonce={sessionNonce}
                onLoad={id => { onSelectSession?.(id); onView('chat'); }}
              />
            )}
            {leftTab === 'agents' && (
              <AgentsPanelInline agents={agents} tasks={tasks} specs={specs} />
            )}
            {leftTab === 'tasks' && (
              <ExecutionPlanInline tasks={tasks} agents={agents} />
            )}
          </section>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border-subtle bg-bg-elevated/50 flex-shrink-0">
        <span
          className={`status-dot ${connected === true ? 'online' : connected === false ? 'offline' : 'idle'}`}
          style={{ width: '7px', height: '7px' }}
        />
        {!collapsed && (
          <span className="text-[10px] text-text-dim flex-1 truncate">
            {connected === true ? 'Conectado' : connected === false ? 'Sem conexão' : 'Conectando'} · {officialVersion}
          </span>
        )}
      </div>
    </nav>
  );
}

// Inline components for sidebar explorer tabs
function ExplorerViewInline({ project, onOpen, width }: { project: string; onOpen: (path: string, name: string) => void; width: number }) {
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [childrenMap, setChildrenMap] = useState<Record<string, FsEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['']));
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  const fetchDir = useCallback(async (dirPath: string): Promise<FsEntry[]> => {
    const q = `path=${encodeURIComponent(dirPath)}&project=${encodeURIComponent(project)}`;
    const data = await api<FsData>(`/api/fs?${q}`);
    if (data.error) throw new Error(data.error);
    return Array.isArray(data.entries) ? data.entries : [];
  }, [project]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const list = await fetchDir('');
        if (alive) {
          setEntries(list);
          setChildrenMap(prev => ({ ...prev, '': list }));
          setErr('');
        }
      } catch (e: any) {
        if (alive) setErr(e?.message || 'Erro ao carregar arquivos');
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, [fetchDir, project]);

  const toggle = async (dirPath: string) => {
    const next = new Set(expanded);
    if (next.has(dirPath)) {
      next.delete(dirPath);
      setExpanded(next);
      return;
    }
    next.add(dirPath);
    setExpanded(next);
    if (!childrenMap[dirPath]) {
      try {
        const sub = await fetchDir(dirPath);
        setChildrenMap(prev => ({ ...prev, [dirPath]: sub }));
      } catch (e: any) {
        setErr(e?.message || 'Erro ao abrir pasta');
      }
    }
  };

  const renderNode = (node: FsEntry, depth = 0): React.ReactNode => {
    const isDir = node.dir === true;
    const hasChildren = isDir && (childrenMap[node.path]?.length ?? 0) > 0;
    const isExpanded = expanded.has(node.path);

    if (isDir) {
      return (
        <div key={node.path}>
          <button
            className="w-full flex items-center gap-1 px-1 py-1 rounded text-sm text-left hover:bg-bg-hover transition-colors"
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            onClick={() => hasChildren && toggle(node.path)}
          >
            {hasChildren && (
              <span className={`flex-shrink-0 text-text-dim transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}>
                <ChevronRight size={10} />
              </span>
            )}
            {!hasChildren && <span className="flex-shrink-0 w-4" />}
            <FolderOpen size={13} className="text-amber-400 flex-shrink-0" />
            <span className="truncate flex-1">{node.name}</span>
          </button>
          {isExpanded && hasChildren && (
            <div>{(childrenMap[node.path] || []).map((child: FsEntry) => renderNode(child, depth + 1))}</div>
          )}
        </div>
      );
    }
    return (
      <button
        key={node.path}
        className="w-full flex items-center gap-1 px-1 py-1 rounded text-sm text-left hover:bg-bg-hover transition-colors"
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        onClick={() => onOpen(node.path, node.name)}
      >
        <span className="flex-shrink-0 w-4" />
        <FileCode size={13} className="text-text-muted flex-shrink-0" />
        <span className="truncate flex-1">{node.name}</span>
      </button>
    );
  };

  if (loading) return <div className="px-2 py-4 text-center text-text-dim text-sm">Carregando...</div>;
  if (err) return <div className="px-2 py-4 text-center text-error text-sm">{err}</div>;

  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin">
      {entries.map(e => renderNode(e))}
    </div>
  );
}

function ConversationsPanelInline({ project, activeId, nonce, onLoad }: { project: string; activeId: string | null; nonce: number; onLoad: (id: string) => void }) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const token = (document.querySelector('meta[name="walker-token"]')?.getAttribute('content') || '').trim();
        const res = await fetch(`/api/conversations/sessions?project=${encodeURIComponent(project)}`, {
          headers: { 'X-Walker-Token': token }
        });
        if (res.ok) {
          const data = await res.json();
          if (alive) setSessions(data.sessions || []);
        }
      } catch {}
      finally { if (alive) setLoading(false); }
    };
    load();
    return () => { alive = false; };
  }, [project, nonce]);

  if (loading) return <div className="px-2 py-4 text-center text-text-dim text-sm">Carregando...</div>;

  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin space-y-1">
      {sessions.length === 0 ? (
        <div className="px-2 py-4 text-center text-text-dim text-sm">Nenhuma conversa</div>
      ) : (
        sessions.map(s => (
          <button
            key={s.id}
            className={`conversation-item w-full ${activeId === s.id ? 'active' : ''}`}
            onClick={() => onLoad(s.id)}
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <div className="avatar bg-purple-600/20 text-purple-400">
              <MessageSquare size={14} />
            </div>
            <div className="content">
              <span className="title">{s.title || 'Sem título'}</span>
              <span className="meta">{s.messages} mensagens · {new Date(s.updatedAt).toLocaleString()}</span>
            </div>
            {s.pinned && <Pin size={12} className="text-amber-400 flex-shrink-0" />}
            {s.archived && <Archive size={12} className="text-text-dim flex-shrink-0" />}
          </button>
        ))
      )}
    </div>
  );
}

function AgentsPanelInline({ agents, tasks, specs }: { agents: any[]; tasks: any[]; specs: any[] }) {
  const isActive = (s: string) => ['working', 'running', 'busy'].includes(s);

  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin space-y-1">
      {specs.map(spec => {
        const agent = agents.find(a => a.name === spec.name || a.id === spec.id);
        const status = agent?.status || 'idle';
        const runningTasks = tasks.filter(t => t.agent === spec.id && isActive(t.status)).length;
        const kind = (spec.id || '').toLowerCase();
        return (
          <div key={spec.id} className="agent-card">
            <div className="agent-card-header">
              <span className={`status-dot ${isActive(status) ? 'busy' : status === 'error' || status === 'failed' ? 'error' : 'idle'}`} style={{ width: '7px', height: '7px' }} />
              <span className={`agent-icon ${kind}`}>{spec.icon}</span>
              <div className="info">
                <div className="flex items-center gap-1">
                  <span className="name">{spec.name}</span>
                  <span className={`status-dot ${isActive(status) ? 'busy' : status === 'error' ? 'error' : 'idle'}`} style={{ width: '6px', height: '6px' }} />
                </div>
                <div className="role">{spec.role}</div>
              </div>
            </div>
            {runningTasks > 0 && (
              <div className="details flex items-center gap-1 text-info">
                <Zap size={10} /> {runningTasks} ativa(s)
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ExecutionPlanInline({ tasks, agents }: { tasks: any[]; agents: any[] }) {
  const isActive = (s: string) => ['working', 'running', 'busy'].includes(s);

  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin space-y-1">
      {tasks.length === 0 ? (
        <div className="px-2 py-4 text-center text-text-dim text-sm">Nenhuma tarefa registrada</div>
      ) : (
        tasks.map((task, i) => (
          <div key={i} className="agent-card">
            <div className="agent-card-header">
              <span className={`badge ${isActive(task.status) ? 'badge-running' : task.status === 'completed' || task.status === 'success' || task.status === 'done' ? 'badge-success' : task.status === 'error' || task.status === 'failed' ? 'badge-error' : 'badge-neutral'}`}>
                {task.status}
              </span>
              <span className="name truncate flex-1">{task.label || task.currentStep || 'Tarefa'}</span>
            </div>
            <div className="details flex items-center gap-2 text-[10px] text-text-dim">
              {task.agent && <span className="flex items-center gap-1"><Users size={10} /> {task.agent}</span>}
              {typeof task.progress === 'number' && (
                <div className="flex-1 h-1.5 bg-bg-input rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, task.progress))}%` }} />
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}