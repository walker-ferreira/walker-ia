import { useCallback, useEffect, useRef, useState, Suspense, lazy } from 'react';
import { MessageSquare, FileCode, Users, FolderTree, Zap, Monitor, Cpu, GitBranch, Network, Terminal, Globe, Layers, Sparkles, Settings, LayoutDashboard, Code, Database, Wrench, Palette, ArrowRight, ArrowLeft, ChevronDown, Save, Plus, Search, Play, Zap as ZapIcon, Brain, Maximize2, Minimize2, Grid, Layout } from 'lucide-react';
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

type LayoutMode = 'chat' | 'dev' | 'multiagent' | 'dashboard' | 'creative';

const LAYOUTS: { id: LayoutMode; label: string; icon: React.ReactNode; desc: string; shortcut: string }[] = [
  { id: 'chat', label: 'Chat', icon: <MessageSquare size={16} />, desc: 'Conversa focada com IA', shortcut: '1' },
  { id: 'dev', label: 'Desenvolvimento', icon: <Code size={16} />, desc: 'IDE + Terminal + Arquivos', shortcut: '2' },
  { id: 'multiagent', label: 'Multi-Agente', icon: <Users size={16} />, desc: 'Orquestração de agentes', shortcut: '3' },
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} />, desc: 'Métricas e visão geral', shortcut: '4' },
  { id: 'creative', label: 'Criativo', icon: <Sparkles size={16} />, desc: '3D, Design, Game Dev', shortcut: '5' },
];

const PROJECTS = [
  { id: 'walker-ferreira/SKY-HATCH-LEGENDS', name: 'SKY-HATCH-LEGENDS', icon: <Monitor size={13} /> },
  { id: 'default', name: 'Projeto Padrão', icon: <FolderTree size={13} /> },
];

export default function App() {
  const [view, setView] = useState<ExtendedViewId>('home');
  const [collapsed, setCollapsed] = useState(true);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [showExplorer, setShowExplorer] = useState(true);
  const [showAgents, setShowAgents] = useState(true);
  const [showBottom, setShowBottom] = useState(false);
  const [mode, setMode] = useState('AUTOFREE');
  const [model, setModel] = useState('auto');
  const [status, setStatus] = useState<StatusData>({ running: false, paused: false, activeMode: 'AUTOFREE', activeModel: 'auto', agents: [], tasks: [] });
  const [autonomy, setAutonomy] = useState('');
  const [layout, setLayout] = useState<LayoutMode>('chat');
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [project, setProject] = useState('walker-ferreira/SKY-HATCH-LEGENDS');
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [composerSettings, setComposerSettings] = useState({ fontSize: 14, lineHeight: 1.6, tabSize: 2, wordWrap: true, minimap: false, autoSave: true });
  const [showComposerSettings, setShowComposerSettings] = useState(false);

  const editorRef = useRef<EditorHandle | null>(null);
  const [tabs, setTabs] = useState<{ path: string; name: string; language: string }[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const tabContent = useRef<Record<string, string>>({});
  const [tabContents, setTabContents] = useState<Record<string, string>>({});
  const savedContents = useRef<Record<string,string>>({});
  const projectRef = useRef(project);
  const [fileErrors,setFileErrors] = useState<Record<string,string>>({});
  const savingRef = useRef(false);
  const [writeAllowed,setWriteAllowed] = useState(false);
  const [savingPath,setSavingPath] = useState<string|null>(null);
  const dirty = (p:string) => tabContent.current[p] !== undefined && tabContent.current[p] !== savedContents.current[p];
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [explorerW, setExplorerW] = useState(240);
  const [agentsW, setAgentsW] = useState(300);
  const [bottomH, setBottomH] = useState(200);
  const [leftTab, setLeftTab] = useState<'files' | 'conv' | 'agents'>('files');
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [sessionNonce, setSessionNonce] = useState(0);
  const [initialPrompt, setInitialPrompt] = useState('');
  const [sessionError, setSessionError] = useState('');

  // Load saved settings
  useEffect(() => {
    try {
      const saved = localStorage.getItem('walker:composer');
      if (saved) setComposerSettings(JSON.parse(saved));
    } catch {}
  }, []);

  // Persist composer settings
  useEffect(() => {
    try { localStorage.setItem('walker:composer', JSON.stringify(composerSettings)); } catch {}
  }, [composerSettings]);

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
        if (l.layout) setLayout(l.layout);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem('walker:layout', JSON.stringify({ explorerW, agentsW, bottomH, collapsed, layout })); } catch {}
  }, [explorerW, agentsW, bottomH, collapsed, layout]);

  const applyLayout = (newLayout: LayoutMode) => {
    setLayout(newLayout);
    switch (newLayout) {
      case 'chat':
        setExplorerW(240); setAgentsW(300); setBottomH(200); setShowExplorer(true); setShowBottom(false); setLeftTab('conv'); if (activeSession) setView('chat'); else void newSession();
        break;
      case 'dev':
        setExplorerW(240); setAgentsW(280); setBottomH(240); setShowExplorer(true); setShowAgents(true); setShowBottom(true); setLeftTab('files'); setView('editor');
        break;
      case 'multiagent':
        setExplorerW(200); setAgentsW(400); setBottomH(250); setLeftTab('agents'); setView('autonomous');
        break;
      case 'dashboard':
        setExplorerW(200); setAgentsW(300); setBottomH(150); setLeftTab('files'); setView('dashboard');
        break;
      case 'creative':
        setExplorerW(260); setAgentsW(300); setBottomH(200); setLeftTab('files'); setView('game');
        break;
    }
    setLayoutMenuOpen(false);
  };

  const saveFile = useCallback(async () => {
    if (!activeTab || view !== 'editor' || !writeAllowed || savingRef.current || tabContent.current[activeTab] === undefined) return;
    const content = tabContent.current[activeTab];
    const target = activeTab;
    savingRef.current = true;
    setSavingPath(target);
    setSaveState('saving');
    try {
      const result=await api<{success?:boolean;ok?:boolean;error?:string}>('/api/fs/write?project=' + encodeURIComponent(project), { method: 'POST', body: JSON.stringify({ path: target, content }) });
      if(result.success===false||result.ok===false)throw new Error(result.error||'O servidor recusou o salvamento.');
      savedContents.current[target]=content;
      setSaveState(tabContent.current[target]===content?'saved':'dirty');
    } catch(e) { setSaveState('dirty');setSessionError(e instanceof Error?e.message:String(e)); }
    finally {savingRef.current=false;setSavingPath(null);}
  }, [activeTab, project, view, writeAllowed]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [saveFile]);

  useEffect(() => {
    let alive = true;
    const tick = () => api<StatusData & {autonomyLevel?:string}>('/api/status').then(d => { if (alive) { setStatus(d); setConnected(true); if(d.autonomyLevel) setAutonomy(d.autonomyLevel); } }).catch(() => { if(alive) setConnected(false); });
    tick();
    const id = setInterval(tick, 4000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const newSession = useCallback(async (prompt = '') => {
    try {
      setSessionError('');
      const res = await api<{ id: string }>('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) });
      if (!res?.id || typeof res.id !== 'string') throw new Error('O servidor não retornou uma sessão válida.');
      setInitialPrompt(prompt);
      setActiveSession(res.id);
      setSessionNonce(n => n + 1);
      setLeftTab('conv');
      setView('chat');
      return res.id;
    } catch (e) {
      setSessionError(e instanceof Error ? e.message : String(e));
      return undefined;
    }
  }, []);

  const applyMode = useCallback((m: string, md: string) => {
    api('/api/mode', { method: 'POST', body: JSON.stringify({ mode: m, model: md }) }).catch(() => {});
  }, []);

  const handleRun = useCallback(() => { if (activeSession) { setView('chat'); setLeftTab('conv'); } else void newSession(); }, [activeSession, newSession]);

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
    setSaveState(dirty(path)?'dirty':'saved');
    setView('editor');
    if (tabContent.current[path] === undefined) {
      api<any>('/api/fs/read?path=' + encodeURIComponent(path) + '&project=' + encodeURIComponent(project)).then(d => {
        if(projectRef.current!==project)return;
        if(typeof d.content!=='string')throw new Error('Resposta de leitura inválida.');
        if(tabContent.current[path]!==undefined)return;
        tabContent.current[path]=d.content;savedContents.current[path]=d.content;
        setTabContents(c => ({ ...c, [path]: d.content }));
        setFileErrors(c=>{const next={...c};delete next[path];return next;});
      }).catch(e => { if(projectRef.current===project)setFileErrors(c=>({...c,[path]:String(e.message||e)})); });
    }
  }, [project]);

  const closeTab = (path: string) => {
    if(savingRef.current)return;
    if(dirty(path)&&!window.confirm('Descartar as alterações não salvas deste arquivo?'))return;
    delete tabContent.current[path];delete savedContents.current[path];
    setTabContents(c=>{const next={...c};delete next[path];return next;});
    const next=tabs.filter(t=>t.path!==path);setTabs(next);
    if(activeTab===path){const target=next[next.length-1]?.path??null;setActiveTab(target);setSaveState(target&&dirty(target)?'dirty':'saved');}
  };
  const selectProject=(p:string)=>{
    if(p===project)return true;
    if(savingRef.current)return false;
    if(Object.keys(tabContent.current).some(dirty)&&!window.confirm('Trocar de projeto e descartar alterações não salvas?'))return false;
    projectRef.current=p;setProject(p);setInitialPrompt('');setActiveSession(null);setSessionNonce(n=>n+1);setView('home');setTabs([]);setActiveTab(null);tabContent.current={};savedContents.current={};setTabContents({});setFileErrors({});setWriteAllowed(false);return true;
  };

  const renderView = () => {
    const Loading = () => <div className="h-full flex items-center justify-center text-text-dim">Carregando...</div>;
    switch (view) {
      case 'home': return <HomeView onNewSession={newSession} onOpenProject={() => setView('projects')} layout={layout} applyLayout={applyLayout} setView={setView} mode={mode} onMode={m=>{setMode(m);applyMode(m,model);}} />;
      case 'chat': return <ChatView key={`${project}:${activeSession}:${sessionNonce}`} mode={mode} model={model} project={project} initialPrompt={initialPrompt} onInitialPromptConsumed={() => setInitialPrompt('')} onNewSession={() => newSession()} onOpenProject={() => setView('projects')} onModeChange={m => { setMode(m); applyMode(m, model); }} onModelChange={m => { setModel(m); applyMode(mode, m); }} loadSessionId={activeSession} loadNonce={sessionNonce} composerSettings={composerSettings} />;
      case 'projects': return <div className="p-6 overflow-auto h-full"><h2 className="text-xl font-semibold mb-4">Projetos disponíveis</h2>{PROJECTS.map(p=><button key={p.id} className="premium-task-row w-full text-left" onClick={()=>{if(selectProject(p.id))setView('home');}}>{p.icon}<strong>{p.name}</strong><span>{project===p.id?'Ativo':'Selecionar'}</span></button>)}</div>;
      case 'files': return <ExplorerView onOpen={openFile} project={project} />;
      case 'editor': return (
        <div className="flex flex-col h-full">
          <EditorTabs tabs={tabs} activeTab={activeTab} saveState={savingPath===activeTab?'saving':activeTab&&dirty(activeTab)?'dirty':'saved'}
            canSave={writeAllowed && activeTab!==null && tabContents[activeTab]!==undefined && !savingPath}
            onTabClick={(path) => { setActiveTab(path); setSaveState(dirty(path)?'dirty':'saved'); }}
            onTabClose={closeTab} onSave={saveFile} />
          <div className="flex-1 min-h-0">
            {activeTab ? (fileErrors[activeTab] ? <div className="p-5" role="alert">Falha ao ler: {fileErrors[activeTab]} <button className="btn-secondary" onClick={()=>openFile(activeTab,tabs.find(t=>t.path===activeTab)?.name||activeTab)}>Tentar novamente</button></div> : tabContents[activeTab]===undefined ? <Loading/> : (
              <Suspense fallback={<Loading />}>
                <EditorView
                  key={project+':'+activeTab}
                  path={activeTab}
                  readOnly={!writeAllowed||savingPath===activeTab}
                  onChange={value=>{tabContent.current[activeTab]=value;setTabContents(c=>({...c,[activeTab]:value}));setSaveState(dirty(activeTab)?'dirty':'saved');}}
                  language={tabs.find(t => t.path === activeTab)?.language || 'plaintext'}
                  initialValue={tabContents[activeTab] ?? ''}
                  onReady={(h: EditorHandle) => (editorRef.current = h)}
                />
              </Suspense>
            )) : <EmptyState icon={<FileCode size={48} />} title="Nenhum arquivo aberto" description="Selecione um arquivo no explorador ou crie um novo." />}
          </div>
        </div>
      );
      case 'agents': return <AgentsPanel agents={status.agents} tasks={status.tasks} />;
      case 'tasks': return <div className="p-5 overflow-auto h-full"><h2 className="text-xl font-semibold mb-4">Plano de execução</h2>{status.tasks.length===0?<p className="text-text-muted">Nenhuma tarefa registrada.</p>:status.tasks.map((t,i)=><div key={i} className="premium-task-row"><strong>{t.label||t.currentStep||'Tarefa'}</strong><span>{t.status}</span><span>{typeof t.progress==='number'?t.progress+'%':'—'}</span></div>)}</div>;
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
      default: return <ChatView key={`${project}:${activeSession}:${sessionNonce}`} mode={mode} model={model} project={project} initialPrompt={initialPrompt} onInitialPromptConsumed={() => setInitialPrompt('')} onNewSession={() => newSession()} onOpenProject={() => setView('projects')} onModeChange={m => { setMode(m); applyMode(m, model); }} onModelChange={m => { setModel(m); applyMode(mode, m); }} loadSessionId={activeSession} loadNonce={sessionNonce} composerSettings={composerSettings} />;
    }
  };

  return (
    <div className="premium-shell flex flex-col h-full w-full bg-bg">
      <Topbar
        connected={connected} paused={status.paused}
        onResume={() => { void api('/api/tasks/resume', {method:'POST'}).catch(e=>setSessionError(e.message)); }}
        onAutonomy={level => { void api<{level:string}>('/api/autonomy',{method:'POST',body:JSON.stringify({level})}).then(d=>setAutonomy(d.level)).catch(e=>setSessionError(e.message)); }}
        mode={mode} model={model} autonomy={autonomy}
        onMode={m => { setMode(m); applyMode(m, model); }}
        onModel={m => { setModel(m); applyMode(mode, m); }}
        onPause={() => api('/api/tasks/pause', { method: 'POST' }).catch(() => {})}
        onStop={() => api('/api/stop', { method: 'POST' }).catch(() => {})}
        onRun={handleRun}
        onSettings={() => setView('settings')}
        running={status.running}
        project={project}
        onProjectChange={selectProject}
      />
      <ProjectPermissions key={project} project={project} onWriteChange={setWriteAllowed} />
      {sessionError && <div role="alert" className="p-3 text-rose-400 bg-panel">{sessionError} <button className="ml-3 underline" onClick={()=>setSessionError('')}>Fechar</button></div>}
      <div className="studio-workspace flex flex-1 min-h-0 overflow-hidden">
        <Sidebar connected={connected}
          view={view as ViewId}
          onView={(v) => { if (v === 'chat' && !activeSession) { void newSession(); } else setView(v as ExtendedViewId); }}
          collapsed={collapsed}
          onToggle={() => setCollapsed(c => !c)}
        />
        <div style={{ width: explorerW, display: showExplorer ? undefined : "none" }} className="premium-explorer hidden md:flex flex-col border-r border-border shrink-0 min-w-[200px] max-w-[480px] bg-bg-elev/50">
          <div className="flex items-center gap-1 px-3 h-9 border-b border-border bg-bg-elev text-[11px] shrink-0">
            <button onClick={() => setLeftTab('files')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'files' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Arquivos</button>
            <button onClick={() => setLeftTab('conv')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'conv' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Conversas</button>
            <button onClick={() => setLeftTab('agents')} className={`px-2 py-1 rounded-sm text-sm ${leftTab === 'agents' ? 'text-purple bg-purple/10' : 'text-text-muted hover:text-white'}`}>Agentes</button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            {leftTab === 'files' && <ExplorerView onOpen={openFile} project={project} />}
            {leftTab === 'conv' && <ConversationsPanel key={`${project}:${sessionNonce}`} activeId={activeSession} onLoad={id => { setInitialPrompt(''); setActiveSession(id); setSessionNonce(n => n + 1); setView('chat'); }} />}
            {leftTab === 'agents' && <AgentsPanel agents={status.agents} tasks={status.tasks} />}
          </div>
        </div>
        {showExplorer && <div className="hidden md:flex shrink-0"><Splitter orientation="v" onDrag={dx => setExplorerW(w => clamp(w + dx, 200, 480))} /></div>}
        <main className="premium-main flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="premium-workbar"><div className="premium-breadcrumb"><span>Workspace</span><span>/</span><strong>{view === "home" ? "Visão geral" : view === "chat" ? "Conversa" : view}</strong></div><div className="premium-panel-controls"><button title="Alternar explorador" aria-pressed={showExplorer} onClick={()=>setShowExplorer(v=>!v)}><FolderTree size={15}/><span>Arquivos</span></button><button title="Alternar agentes" aria-pressed={showAgents} onClick={()=>setShowAgents(v=>!v)}><Users size={15}/><span>Agentes</span></button><button title="Alternar terminal" aria-pressed={showBottom} onClick={()=>setShowBottom(v=>!v)}><Terminal size={15}/><span>Terminal</span></button><button title="Nova conversa" onClick={()=>void newSession()}><Plus size={15}/></button></div></div>
          <div className="flex-1 min-h-0 relative overflow-hidden">
            {renderView()}
          </div>
          {showBottom && <Splitter orientation="h" onDrag={dy => setBottomH(h => clamp(h - dy, 120, 480))} />}
          <div style={{ height: showBottom ? bottomH : 0, display: showBottom ? undefined : "none" }} className="studio-bottom-dock bg-bg-elev shrink-0 flex flex-col min-h-[120px] max-h-[480px]">
            {showBottom && <BottomPanel />}
          </div>
        </main>
        {showAgents && <div className="hidden xl:flex shrink-0"><Splitter orientation="v" onDrag={dx => setAgentsW(w => clamp(w - dx, 260, 520))} /></div>}
        <div style={{ width: agentsW, display: showAgents ? undefined : "none" }} className="premium-agents hidden xl:flex flex-col border-l border-border shrink-0 min-w-[260px] max-w-[520px] bg-bg-elev/50">
          <AgentsPanel agents={status.agents} tasks={status.tasks} />
        </div>
      </div>
      <footer className="studio-statusbar"><span><span className={'connection-dot '+(connected===true?'connected':connected===false?'disconnected':'')}/>WALKER IA 9.0</span><span className="status-secondary">Projeto: {PROJECTS.find(p=>p.id===project)?.name||project}</span><span>Modo: {mode==='AUTOFREE'?'AUTO FREE':mode}</span><span className="status-secondary">Modelo: {model==='auto'?'Automático':model}</span><span className="status-grow"/><span>Agentes: {connected===true?(status.agents||[]).filter(a=>['running','working','busy'].includes(a.status)).length+'/'+(status.agents||[]).length:'—'}</span><span>Tarefas: {connected===true?(status.tasks||[]).filter(t=>t.status==='running').length:'—'}</span><span className="status-secondary">{connected===true?(status.running?'Em execução':'Conectado'):connected===false?'Offline':'Conectando'}</span></footer>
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

function HomeView({ onNewSession, onOpenProject, layout, applyLayout, setView, mode, onMode }: { onNewSession: (prompt?: string) => Promise<string | undefined>; onOpenProject: () => void; layout: LayoutMode; applyLayout: (l: LayoutMode) => void; setView: (v: ExtendedViewId) => void; mode: string; onMode: (m:string)=>void }) {
  const [prompt, setPrompt] = useState('');
  const [creating, setCreating] = useState(false);
  const start = async () => { if (creating) return; setCreating(true); try { if (await onNewSession(prompt)) setPrompt(''); } finally { setCreating(false); } };
  return (
    <div className="premium-home h-full overflow-auto">
      <div className="premium-hero-mark">W</div>
      <div className="text-center">
        <h1 className="premium-hero-title">O que vamos construir?</h1>
        <p className="text-lg text-text-muted mt-2 max-w-xl">Assistente de inteligência artificial autônoma para desenvolvimento, criação e automação.</p>
      </div>

      {/* Large Composer on Home */}
      <div className="w-full max-w-3xl animate-in">
        <div className="bg-panel/50 border border-border/50 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <ZapIcon size={18} className="text-amber-400" />
            <span className="font-semibold text-text">O que você quer criar hoje?</span>
            <div className="flex-1" />
            <span className="text-[11px] text-text-dim">Enter para enviar · Shift+Enter para nova linha</span>
          </div>
          <textarea
            placeholder="Descreva sua ideia, tarefa ou problema... (ex: 'Crie um sistema de inventário em Luau para Roblox')"
            className="w-full bg-bg/80 border border-border/50 rounded-xl px-4 py-4 text-base text-text placeholder:text-text-dim resize-none font-sans focus:border-purple-500/50 focus:outline-none"
            rows={3}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            spellCheck={false}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void start();
              }
            }}
          />
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/50">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-text-dim">Modo:</span>
              <select value={mode} onChange={e=>onMode(e.target.value)} className="bg-bg border border-border rounded-lg px-3 py-1.5 text-sm text-text outline-none focus:border-purple-500/50">
                <option value="AUTOFREE">AUTO FREE</option>
                <option value="AUTO">AUTO</option>
                <option value="GAME_DEV">GAME_DEV</option>
                <option value="MULTI_AGENT">MULTI_AGENT</option>
              </select>
            </div>
            <button onClick={() => void start()} disabled={creating} className="btn-primary px-6 py-2.5 gap-2">
              <ArrowRight size={16} /> <span>Iniciar Conversa</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick Actions / Shortcuts */}
      <div className="w-full max-w-3xl">
        <h3 className="text-sm font-semibold text-text-muted mb-3 flex items-center gap-2">
          <Sparkles size={14} className="text-purple-400" /> Atalhos Rápidos
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { icon: <MessageSquare size={20} />, label: 'Nova Conversa', desc: 'Chat livre', action: () => void start(), color: 'from-purple-600 to-purple-700' },
            { icon: <Code size={20} />, label: 'Desenvolver', desc: 'Código, testes, debug', action: () => { setView('editor'); onOpenProject(); }, color: 'from-blue-600 to-blue-700' },
            { icon: <Terminal size={20} />, label: 'Terminal', desc: 'Shell integrado', action: () => { setView('terminal'); }, color: 'from-green-600 to-green-700' },
            { icon: <Users size={20} />, label: 'Multi-Agente', desc: 'Orquestração', action: () => { setView('autonomous'); }, color: 'from-cyan-600 to-cyan-700' },
          ].map((item, i) => (
            <button key={i} onClick={item.action} className="card-hover p-4 text-left group h-full">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br group-hover:scale-110 transition-transform flex items-center justify-center text-white">{item.icon}</div>
              <h4 className="font-semibold text-text mt-3">{item.label}</h4>
              <p className="text-text-muted text-sm mt-1">{item.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Layout Switcher */}
      <div className="w-full max-w-3xl">
        <h3 className="text-sm font-semibold text-text-muted mb-3 flex items-center gap-2">
          <Layout size={14} className="text-purple-400" /> Layouts Inteligentes
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          {LAYOUTS.map((l, i) => (
            <button key={l.id} onClick={() => applyLayout(l.id)} className={`card-hover p-3 text-left group flex items-center gap-3 ${layout === l.id ? 'border-purple-500/50 bg-purple-600/10' : ''}`}>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${layout === l.id ? 'bg-purple-600/30' : 'bg-panel/50'} text-white`}>
                {l.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-text truncate">{l.label}</div>
                <div className="text-[10px] text-text-dim truncate">{l.desc}</div>
              </div>
              <kbd className="px-1.5 py-0.5 bg-bg rounded text-[10px] text-text-dim font-mono">{l.shortcut}</kbd>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 text-text-dim text-sm">v9.0 · AUTO FREE · Autonomous Intelligence Studio</div>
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
function EditorTabs({ tabs, activeTab, saveState, canSave, onTabClick, onTabClose, onSave }: {
  tabs: { path: string; name: string; language: string }[];
  activeTab: string | null;
  saveState: 'saved' | 'dirty' | 'saving';
  canSave: boolean;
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
      {activeTab && <button disabled={!canSave} onClick={onSave} className="ml-auto px-3 py-1 rounded-sm bg-panel border border-border text-text-muted hover:border-purple-500/50 hover:text-white text-xs shrink-0">Salvar (Ctrl+S)</button>}
    </div>
  );
}
function ProjectPermissions({project,onWriteChange}:{project:string;onWriteChange:(v:boolean)=>void}){
  const [permissions,setPermissions]=useState<Record<string,boolean>|null>(null);
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{let alive=true;const load=()=>api<{permissions:Record<string,boolean>}>('/api/authorization?project='+encodeURIComponent(project)).then(d=>{if(alive){setPermissions(d.permissions||{});onWriteChange(d.permissions?.['file:write']===true);setError('');}}).catch(e=>{if(alive){setError(String(e.message||e));setPermissions(null);onWriteChange(false);}});void load();const id=setInterval(load,10000);return()=>{alive=false;clearInterval(id)}},[project,onWriteChange]);
  const grant=async(permission:'file:read'|'file:write',granted:boolean)=>{
    if(busy)return;if(granted&&permission==='file:write'&&!window.confirm('Autorizar alterações locais neste projeto? Isso não autoriza publicação.'))return;
    setBusy(true);setError('');
    try{const r=await api<{success:boolean}>('/api/authorization/grant',{method:'POST',body:JSON.stringify({project,permission,granted})});if(!r.success)throw new Error('Permissão não alterada.');const d=await api<{permissions:Record<string,boolean>}>('/api/authorization?project='+encodeURIComponent(project));setPermissions(d.permissions||{});onWriteChange(d.permissions?.['file:write']===true);}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  };
  const readOk = permissions?.['file:read'] === true;
  const writeOk = permissions?.['file:write'] === true;
  return (
    <div className="premium-permissions" role="status">
      <button onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>
        Permissões · {permissions===null?'Indisponível':readOk?'Leitura OK':'Leitura bloqueada'} · {writeOk?'Escrita OK':'Somente leitura'}
      </button>
      {permissions && !readOk && <button className="btn-primary btn-sm" disabled={busy} onClick={()=>void grant('file:read',true)}>Autorizar leitura</button>}
      {error && <span className="text-rose-400 text-xs">{error}</span>}
      {expanded && permissions && (
        <div className="flex-wrap">
          {(['file:read','file:write'] as const).map(p=>
            <button key={p} className="btn-secondary btn-sm" disabled={busy} onClick={()=>void grant(p,!permissions[p])}>
              {permissions[p]?'Revogar ':'Autorizar '}{p==='file:read'?'leitura':'escrita local'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
