import { useCallback, useEffect, useRef, useState, Suspense, lazy } from 'react';
import { MessageSquare, FileCode, Users, FolderTree, Zap, Monitor, Cpu, GitBranch, Network } from 'lucide-react';
import Topbar from './components/Topbar';
import Sidebar, { ViewId } from './components/Sidebar';
import ChatView from './components/ChatView';
import ExplorerView from './components/ExplorerView';
import ConversationsPanel from './components/ConversationsPanel';
import AgentsPanel from './components/AgentsPanel';
import BottomPanel from './components/BottomPanel';
import { api } from './api';
import type { StatusData } from './types';

// Lazy-loaded heavy components
const EditorView = lazy(() => import('./components/EditorView').then(m => ({ default: m.default })));
const TerminalView = lazy(() => import('./components/TerminalView'));
const BrowserView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.BrowserView })));
const View3DView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.View3DView })));
const StudioView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.StudioView })));
const ModelsView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.ModelsView })));
const AuditView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.AuditView })));
const SettingsView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.SettingsView })));
const GameEngineView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.GameEngineView })));
const DashboardView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.DashboardView })));
const AutonomousView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.AutonomousView })));

// Type for lazy-loaded EditorView
type EditorHandle = {
  setValue: (v: string) => void;
  getValue: () => string;
  setLanguage: (l: string) => void;
};

// Extended ViewId for new sidebar items
type ExtendedViewId = ViewId | 'home' | 'projects' | 'agents' | 'tasks' | 'game' | 'computer' | 'github' | 'dashboard';

export default function App() {
  const [view, setView] = useState<ExtendedViewId>('chat');
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState('AUTOFREE');
  const [model, setModel] = useState('auto');
  const [status, setStatus] = useState<StatusData>({ running: false, paused: false, activeMode: 'AUTOFREE', activeModel: 'auto', agents: [], tasks: [] });
  const [autonomy, setAutonomy] = useState('high');

  const editorRef = useRef<EditorHandle | null>(null);
  const [tabs, setTabs] = useState<{ path: string; name: string; language: string }[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const tabContent = useRef<Record<string, string>>({});
  const [tabContents, setTabContents] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [explorerW, setExplorerW] = useState(240);
  const [agentsW, setAgentsW] = useState(300);
  const [bottomH, setBottomH] = useState(200);
  const [leftTab, setLeftTab] = useState<'files' | 'conv' | 'agents'>('files');
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [sessionNonce, setSessionNonce] = useState(0);

  // persistência de layout
  useEffect(() => {
    try {
      const raw = localStorage.getItem('walker:layout');
      if (raw) {
        const l = JSON.parse(raw);
        if (l.explorerW) setExplorerW(l.explorerW);
        if (l.agentsW) setAgentsW(l.agentsW);
        if (l.bottomH) setBottomH(l.bottomH);
        if (l.collapsed != null) setCollapsed(l.collapsed);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem('walker:layout', JSON.stringify({ explorerW, agentsW, bottomH, collapsed })); } catch {}
  }, [explorerW, agentsW, bottomH, collapsed]);

  const saveFile = useCallback(async () => {
    if (!activeTab || !editorRef.current) return;
    setSaveState('saving');
    try {
      await api('/api/fs/write', { method: 'POST', body: JSON.stringify({ path: activeTab, content: editorRef.current.getValue() }) });
      setSaveState('saved');
    } catch { setSaveState('dirty'); }
  }, [activeTab]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [saveFile]);

  useEffect(() => {
    let alive = true;
    const tick = () => api<StatusData>('/api/status').then(d => { if (alive) setStatus(d); }).catch(() => {});
    tick();
    const id = setInterval(tick, 4000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const applyMode = useCallback((m: string, md: string) => {
    api('/api/mode', { method: 'POST', body: JSON.stringify({ mode: m, model: md }) }).catch(() => {});
  }, []);

  const handleRun = useCallback(async () => {
    await api('/api/command', {
      method: 'POST',
      body: JSON.stringify({ command: '', options: { mode, model, enableAiAnalysis: true } })
    }).catch(() => {});
  }, [mode, model]);

  const handlePause = useCallback(async () => {
    await api('/api/tasks/pause', { method: 'POST' }).catch(() => {});
  }, []);

  const handleStop = useCallback(async () => {
    await api('/api/stop', { method: 'POST' }).catch(() => {});
  }, []);

  const openFile = useCallback((path: string, name: string) => {
    const ext = (name.split('.').pop() || '').toLowerCase();
    const lang: Record<string, string> = { js: 'javascript', ts: 'typescript', py: 'python', lua: 'lua', luau: 'lua', json: 'json', md: 'markdown', html: 'html', css: 'css' };
    const language = lang[ext] || 'plaintext';
    setTabs(t => (t.find(x => x.path === path) ? t : [...t, { path, name, language }]));
    setActiveTab(path);
    setSaveState('saved');
    setView('editor');
    if (tabContent.current[path] === undefined) {
      api<any>('/api/fs/read?path=' + encodeURIComponent(path)).then(d => {
        tabContent.current[path] = d.content || '';
        setTabContents(c => ({ ...c, [path]: d.content || '' }));
      }).catch(() => { tabContent.current[path] = ''; setTabContents(c => ({ ...c, [path]: '' })); });
    }
  }, []);

  const closeTab = (path: string) => {
    setTabs(t => {
      const next = t.filter(x => x.path !== path);
      if (activeTab === path) setActiveTab(next.length ? next[next.length - 1].path : null);
      return next;
    });
  };

  const renderView = () => {
    const Loading = () => <div className="h-full flex items-center justify-center text-text-dim">Carregando...</div>;
    switch (view) {
      case 'home': return <HomeView />;
      case 'chat': return <ChatView mode={mode} model={model} loadSessionId={activeSession} loadNonce={sessionNonce} />;
      case 'projects': return <ProjectsView />;
      case 'files': return <ExplorerView onOpen={openFile} />;
      case 'editor': return (
        <div className="flex flex-col h-full">
          <EditorTabs tabs={tabs} activeTab={activeTab} saveState={saveState}
            onTabClick={(path) => { setActiveTab(path); setSaveState('saved'); }}
            onTabClose={closeTab} onSave={saveFile} />
          <div className="flex-1 min-h-0">
            {activeTab ? (
              <Suspense fallback={<Loading />}>
                <EditorView
                  path={activeTab}
                  language={tabs.find(t => t.path === activeTab)?.language || 'plaintext'}
                  initialValue={tabContents[activeTab] ?? ''}
                  onReady={(h: EditorHandle) => (editorRef.current = h)}
                />
              </Suspense>
            ) : <EmptyState icon={<FileCode size={48} />} title="Nenhum arquivo aberto" description="Selecione um arquivo no explorador ou crie um novo." />}
          </div>
        </div>
      );
      case 'agents': return <AgentsView agents={status.agents} tasks={status.tasks} />;
      case 'tasks': return <TasksView tasks={status.tasks} />;
      case 'terminal': return <Suspense fallback={<Loading />}><TerminalView /></Suspense>;
      case 'browser': return <Suspense fallback={<Loading />}><BrowserView /></Suspense>;
      case 'studio': return <Suspense fallback={<Loading />}><StudioView /></Suspense>;
      case 'game': return <Suspense fallback={<Loading />}><GameEngineView /></Suspense>;
      case 'computer': return <ComputerUseView />;
      case 'github': return <GitHubView />;
      case 'models': return <Suspense fallback={<Loading />}><ModelsView /></Suspense>;
      case 'dashboard': return <Suspense fallback={<Loading />}><DashboardView /></Suspense>;
      case 'autonomous': return <Suspense fallback={<Loading />}><AutonomousView /></Suspense>;
      case 'audit': return <Suspense fallback={<Loading />}><AuditView /></Suspense>;
      case 'settings': return <Suspense fallback={<Loading />}><SettingsView /></Suspense>;
      default: return <ChatView mode={mode} model={model} loadSessionId={activeSession} loadNonce={sessionNonce} />;
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-bg">
      <Topbar
        mode={mode} model={model} autonomy={autonomy}
        onMode={m => { setMode(m); applyMode(m, model); }}
        onModel={m => { setModel(m); applyMode(mode, m); }}
        onPause={() => api('/api/tasks/pause', { method: 'POST' }).catch(() => {})}
        onStop={() => api('/api/stop', { method: 'POST' }).catch(() => {})}
        onRun={handleRun}
        onSettings={() => setView('settings')}
        running={status.running}
      />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar
          view={view as ViewId}
          onView={(v) => setView(v as ExtendedViewId)}
          collapsed={collapsed}
          onToggle={() => setCollapsed(c => !c)}
        />
        <div style={{ width: explorerW }} className="hidden md:flex flex-col border-r border-border shrink-0 min-w-[200px] max-w-[480px] bg-bg-elev/50">
          <div className="flex items-center gap-1 px-3 h-9 border-b border-border bg-bg-elev text-[11px] shrink-0">
            <button onClick={() => setLeftTab('files')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'files' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Arquivos</button>
            <button onClick={() => setLeftTab('conv')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'conv' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Conversas</button>
            <button onClick={() => setLeftTab('agents')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'agents' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Agentes</button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            {leftTab === 'files' && <ExplorerView onOpen={openFile} />}
            {leftTab === 'conv' && <ConversationsPanel activeId={activeSession} onLoad={id => { setActiveSession(id); setSessionNonce(n => n + 1); setView('chat'); }} />}
            {leftTab === 'agents' && <AgentsPanel agents={status.agents} tasks={status.tasks} />}
          </div>
        </div>
        <Splitter orientation="v" onDrag={dx => setExplorerW(w => clamp(w + dx, 200, 480))} />
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 relative overflow-hidden">
            {renderView()}
          </div>
          <Splitter orientation="h" onDrag={dy => setBottomH(h => clamp(h - dy, 120, 480))} />
          <div style={{ height: bottomH }} className="border-t border-border bg-bg-elev shrink-0 flex flex-col min-h-[120px] max-h-[480px]">
            <BottomPanel />
          </div>
        </main>
        <div style={{ width: agentsW }} className="hidden xl:flex flex-col border-l border-border shrink-0 min-w-[260px] max-w-[520px] bg-bg-elev/50">
          <AgentsPanel agents={status.agents} tasks={status.tasks} />
        </div>
        <Splitter orientation="v" onDrag={dx => setAgentsW(w => clamp(w - dx, 260, 520))} />
      </div>
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function Splitter({ orientation, onDrag }: { orientation: 'v' | 'h'; onDrag: (d: number) => void }) {
  const start = useRef<{ pos: number } | null>(null);
  return (
    <div
      className={orientation === 'v' ? 'splitter-v' : 'splitter-h'}
      onMouseDown={e => {
        start.current = { pos: orientation === 'v' ? e.clientX : e.clientY };
        const move = (ev: MouseEvent) => {
          if (!start.current) return;
          const cur = orientation === 'v' ? ev.clientX : ev.clientY;
          onDrag(cur - start.current.pos);
          start.current = { pos: cur };
        };
        const up = () => { start.current = null; window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
      }}
    />
  );
}

/* Placeholder views */
function EmptyState({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-4 text-center px-8">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-600/20 to-purple-700/20 flex items-center justify-center text-purple-400">{icon}</div>
      <div>
        <h3 className="text-lg font-bold text-text">{title}</h3>
        <p className="text-text-muted text-sm mt-1">{description}</p>
      </div>
    </div>
  );
}

function HomeView() {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center max-w-3xl mx-auto">
      <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center font-extrabold text-white text-4xl shadow-glow-lg animate-in">W</div>
      <div className="text-center">
        <h1 className="text-4xl font-extrabold bg-gradient-to-r from-white to-purple-300 bg-clip-text text-transparent">WALKER IA</h1>
        <p className="text-lg text-text-muted mt-2">Autonomous Intelligence Studio</p>
      </div>
      <div className="flex flex-wrap gap-3 justify-center mt-4">
        <button className="btn-primary" onClick={() => { /* navigate */ }}>Nova Conversa</button>
        <button className="btn-secondary" onClick={() => { /* navigate */ }}>Abrir Projeto</button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8 max-w-2xl w-full">
        {[
          { icon: <MessageSquare size={24} />, title: 'Chat Inteligente', desc: 'Streaming real, markdown, código' },
          { icon: <FileCode size={24} />, title: 'IDE Integrada', desc: 'Editor Monaco, terminal, arquivos' },
          { icon: <Users size={24} />, title: 'Agentes Autônomos', desc: 'Planejamento, execução, revisão' },
        ].map((item, i) => (
          <div key={i} className="card-hover p-5 text-left group">
            <div className="w-10 h-10 rounded-xl bg-purple-600/20 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">{item.icon}</div>
            <h3 className="font-bold text-text mt-3">{item.title}</h3>
            <p className="text-text-muted text-sm mt-1">{item.desc}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 text-text-dim text-sm">v8.1 · AUTO FREE · Autonomous Intelligence Studio</div>
    </div>
  );
}

function ProjectsView() {
  return <EmptyState icon={<FolderTree size={48} />} title="Projetos" description="Gerencie seus projetos, repositórios e workspaces." />;
}
function AgentsView({ agents, tasks }: { agents: any[]; tasks: any[] }) {
  return <EmptyState icon={<Users size={48} />} title="Central de Agentes" description="Visualize e gerencie agentes especializados." />;
}
function TasksView({ tasks }: { tasks: any[] }) {
  return <EmptyState icon={<Zap size={48} />} title="Plano de Execução" description="Acompanhe tarefas, dependências e progresso." />;
}
function ComputerUseView() {
  return <EmptyState icon={<Cpu size={48} />} title="Computer Use" description="Automação de desktop, captura de tela, controle." />;
}
function GitHubView() {
  return <EmptyState icon={<GitBranch size={48} />} title="GitHub Integration" description="Repositórios, PRs, CI/CD, issues." />;
}

/* Editor Tabs Component */
function EditorTabs({ tabs, activeTab, saveState, onTabClick, onTabClose, onSave }: {
  tabs: { path: string; name: string; language: string }[];
  activeTab: string | null;
  saveState: 'saved' | 'dirty' | 'saving';
  onTabClick: (path: string) => void;
  onTabClose: (path: string) => void;
  onSave: () => void;
}) {
  return (
    <div className="flex items-center gap-1 px-2 h-9 border-b border-border bg-bg-elev text-[11px] shrink-0 overflow-x-auto">
      {tabs.map(t => (
        <div key={t.path} className={`flex items-center gap-1 px-2 py-1 rounded-sm shrink-0 ${activeTab === t.path ? 'bg-purple-600/15 text-purple-300' : 'text-text-muted'}`}>
          <button onClick={() => onTabClick(t.path)} className="flex items-center gap-1 truncate max-w-[160px]">
            {t.name}{activeTab === t.path && saveState === 'dirty' && <span className="text-amber-400">●</span>}
          </button>
          <button onClick={() => onTabClose(t.path)} className="text-text-dim hover:text-red-400 p-0.5">×</button>
        </div>
      ))}
      {activeTab && <button onClick={onSave} className="ml-auto px-3 py-1 rounded-sm bg-panel border border-border text-text-muted hover:border-purple-500/50 hover:text-white text-xs shrink-0">Salvar (Ctrl+S)</button>}
    </div>
  );
}