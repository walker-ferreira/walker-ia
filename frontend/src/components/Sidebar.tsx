import {
  Home, MessageSquare, FolderTree, FileCode, Code, Users, Zap, Terminal, Globe,
  Monitor, Cpu, GitBranch, Brain, Network, ScrollText, Settings,
  ChevronLeft, ChevronRight, BarChart3, Sparkles, Activity, Database,
  FolderOpen, Pin, Archive, ListChecks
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
    title: 'WORKSPACE',
    items: [
      { id: 'home', label: 'Visão geral', icon: <Home size={16} /> },
      { id: 'chat', label: 'Conversas', icon: <MessageSquare size={16} /> },
      { id: 'projects', label: 'Projetos', icon: <FolderTree size={16} /> },
      { id: 'files', label: 'Arquivos', icon: <FileCode size={16} /> },
      { id: 'editor', label: 'Editor', icon: <Code size={16} /> },
    ]
  },
  {
    title: 'INTELIGÊNCIA',
    items: [
      { id: 'agents', label: 'Agentes', icon: <Users size={16} /> },
      { id: 'tasks', label: 'Plano Execução', icon: <Zap size={16} /> },
      { id: 'autonomous', label: 'Autônomo', icon: <Brain size={16} /> },
      { id: 'execution', label: 'Execução', icon: <Zap size={16} /> },
      { id: 'dashboard', label: 'Dashboard', icon: <BarChart3 size={16} /> },
      { id: 'models', label: 'Modelos e APIs', icon: <Network size={16} /> },
      { id: 'memory', label: 'Memória', icon: <Database size={16} /> },
    ]
  },
  {
    title: 'DESENVOLVIMENTO',
    items: [
      { id: 'terminal', label: 'Terminal', icon: <Terminal size={16} /> },
      { id: 'game', label: 'Game Studio', icon: <Monitor size={16} /> },
      { id: 'creative', label: 'Creative Studio', icon: <Sparkles size={16} /> },
      { id: 'browser', label: 'Navegador', icon: <Globe size={16} /> },
      { id: 'computer', label: 'Computer Use', icon: <Cpu size={16} /> },
      { id: 'github', label: 'GitHub', icon: <GitBranch size={16} /> },
      { id: 'audit', label: 'Auditoria', icon: <ScrollText size={16} /> },
      { id: 'settings', label: 'Configurações', icon: <Settings size={16} /> },
    ]
  },
  {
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

  return (
    <nav className={`flex flex-col h-full bg-bg-surface border-r border-border-default rounded-xl overflow-hidden transition-all duration-200 ${collapsed ? 'w-[56px]' : 'w-[280px]'}`} aria-label="Navegação principal" style={{ minWidth: collapsed ? '56px' : '280px' }}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 h-12 px-3 border-b border-border-default bg-bg-elevated/50 flex-shrink-0">
        {!collapsed && (
          <span className="font-semibold text-xs text-text-muted tracking-wider uppercase flex items-center gap-2">
            <span className="text-purple-400">WALKER</span>
            <span className="text-border-strong">IA</span>
            <span className="text-purple-300 font-mono text-[10px]">{officialVersion}</span>
          </span>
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
          <section key={group.title} className="mb-3" onMouseEnter={() => setHoveredGroup(group.title)} onMouseLeave={() => setHoveredGroup(null)}>
            {!collapsed && (
              <h2 className="px-2 py-1 text-[10px] font-semibold text-text-dim tracking-wider uppercase flex items-center gap-2">
                <span>{group.title}</span>
                <span className="flex-1 divider" />
              </h2>
            )}
            <div className="space-y-1">
              {group.items.map(item => (
                <button
                  key={item.id}
                  title={collapsed ? item.label : ''}
                  aria-label={item.label}
                  aria-current={view === item.id ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-sm transition-all duration-150 ${collapsed ? 'justify-center' : ''} ${
                    view === item.id
                      ? 'active bg-gradient-to-r from-purple-600/20 to-purple-700/10 text-white border border-purple-500/30 shadow-[0_0_12px_rgba(139,92,246,0.15)]'
                      : 'text-text-secondary hover:text-white hover:bg-bg-hover'
                  }`}
                  onClick={() => handleNavClick(item.id as ViewId)}
                  style={{ borderRadius: '8px' }}
                >
                  <span className="flex-shrink-0" style={{ width: '20px', height: '20px' }}>{item.icon}</span>
                  {!collapsed && <span className="truncate flex-1">{item.label}</span>}
                </button>
              ))}
            </div>
          </section>
        ))}

        {/* Explorer Tabs when in files view */}
        {view === 'files' && !collapsed && (
          <section className="mt-4 pt-4 border-t border-border-default">
            <div className="flex items-center gap-2 px-1 mb-2">
              {['files', 'conv', 'agents', 'tasks'].map(tab => (
                <button
                  key={tab}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-all ${
                    leftTab === tab
                      ? 'text-purple-300 bg-purple-600/15 border border-purple-500/20'
                      : 'text-text-muted hover:text-white hover:bg-bg-hover'
                  }`}
                  onClick={() => setLeftTab(tab as any)}
                >
                  {tab === 'files' && <FolderOpen size={13} className="mx-auto" />}
                  {tab === 'conv' && <MessageSquare size={13} className="mx-auto" />}
                  {tab === 'agents' && <Users size={13} className="mx-auto" />}
                  {tab === 'tasks' && <Zap size={13} className="mx-auto" />}
                  {!collapsed && <span className="hidden sm:inline ml-1">{tab === 'files' ? 'Arquivos' : tab === 'conv' ? 'Conversas' : tab === 'agents' ? 'Agentes' : 'Tarefas'}</span>}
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
      <div className="flex items-center gap-2 px-3 py-2 border-t border-border-default bg-bg-elevated/50 flex-shrink-0">
        <span className={`status-dot ${connected === true ? 'online' : connected === false ? 'offline' : 'idle'}`} style={{ width: '7px', height: '7px' }} />
        {!collapsed && (
          <span className="text-[10px] text-text-muted flex-1 truncate">
            {connected === true ? 'Conectado' : connected === false ? 'Sem conexão' : 'Conectando'} · {officialVersion}
          </span>
        )}
      </div>
    </nav>
  );
}

// Inline components for sidebar explorer tabs
function ExplorerViewInline({ project, onOpen, width }: { project: string; onOpen: (path: string, name: string) => void; width: number }) {
  const [tree, setTree] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['.']));

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/fs/tree?project=${encodeURIComponent(project)}&depth=3`);
        if (res.ok) {
          const data = await res.json();
          if (alive) setTree(data);
        }
      } catch {}
      finally { if (alive) setLoading(false); }
    };
    load();
    return () => { alive = false; };
  }, [project]);

  const toggle = (path: string) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(path)) next.delete(path); else next.add(path);
    return next;
  });

  const renderNode = (node: any, depth = 0): React.ReactNode => {
    const isDir = node.type === 'directory';
    const hasChildren = isDir && node.children && node.children.length > 0;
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
            <div>{node.children?.map((child: any) => renderNode(child, depth + 1))}</div>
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
  if (!tree) return <div className="px-2 py-4 text-center text-text-dim text-sm">Projeto não registrado</div>;

  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin">
      {renderNode(tree)}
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
        const res = await fetch(`/api/conversations/sessions?project=${encodeURIComponent(project)}`, {
          headers: { 'X-Walker-Token': (document.querySelector('meta[name="walker-token"]')?.getAttribute('content') || '').trim() }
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
            className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm text-left transition-colors ${
              activeId === s.id
                ? 'bg-gradient-to-r from-purple-600/20 to-purple-700/10 text-white border border-purple-500/30'
                : 'text-text-secondary hover:text-white hover:bg-bg-hover'
            }`}
            onClick={() => onLoad(s.id)}
            style={{ borderRadius: '8px' }}
          >
            <MessageSquare size={14} className={activeId === s.id ? 'text-purple-300' : 'text-text-muted'} />
            <div className="flex-1 min-w-0 flex flex-col">
              <span className="truncate font-medium">{s.title || 'Sem título'}</span>
              <span className="text-[10px] text-text-dim truncate">{s.messages} mensagens · {new Date(s.updatedAt).toLocaleString()}</span>
            </div>
            {s.pinned && <Pin size={10} className="text-amber-400" />}
            {s.archived && <Archive size={10} className="text-text-dim" />}
          </button>
        ))
      )}
    </div>
  );
}

function AgentsPanelInline({ agents, tasks, specs }: { agents: any[]; tasks: any[]; specs: any[] }) {
  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin space-y-1">
      {specs.map(spec => {
        const agent = agents.find(a => a.name === spec.name || a.id === spec.id);
        const status = agent?.status || 'idle';
        const runningTasks = tasks.filter(t => t.agent === spec.id && t.status === 'running').length;
        return (
          <div key={spec.id} className="p-2 rounded-lg bg-bg-elevated/50 border border-border-default/50">
            <div className="flex items-center gap-2 mb-1">
              <span className={`agent-icon ${spec.color}`}>{spec.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  <span className="font-medium text-xs truncate">{spec.name}</span>
                  <span className={`status-dot ${status === 'running' || status === 'working' || status === 'busy' ? 'busy' : status === 'error' ? 'error' : 'idle'}`} style={{ width: '6px', height: '6px' }} />
                </div>
                <div className="text-[10px] text-text-dim truncate">{spec.role}</div>
              </div>
            </div>
            {runningTasks > 0 && (
              <div className="text-[10px] text-info flex items-center gap-1">
                <Zap size={10} /> {runningTasks} tarefa(s) ativa(s)
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ExecutionPlanInline({ tasks, agents }: { tasks: any[]; agents: any[] }) {
  return (
    <div className="h-[calc(100%-60px)] overflow-auto scrollbar-thin space-y-1">
      {tasks.length === 0 ? (
        <div className="px-2 py-4 text-center text-text-dim text-sm">Nenhuma tarefa registrada</div>
      ) : (
        tasks.map((task, i) => (
          <div key={i} className="p-2 rounded-lg bg-bg-elevated/50 border border-border-default/50">
            <div className="flex items-center gap-2 mb-1">
              <span className={`badge ${task.status === 'running' ? 'badge-running' : task.status === 'completed' ? 'badge-success' : task.status === 'error' ? 'badge-error' : 'badge-neutral'}`}>
                {task.status}
              </span>
              <span className="text-xs font-medium text-text-primary truncate flex-1">{task.label || task.currentStep || 'Tarefa'}</span>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-text-dim">
              {task.agent && <span className="flex items-center gap-1"><Users size={10} /> {task.agent}</span>}
              {typeof task.progress === 'number' && (
                <div className="flex-1 h-1.5 bg-bg-base rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${task.progress}%` }} />
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}