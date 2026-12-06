import { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from 'react';
import {
  MessageSquare, FileCode, Users, FolderTree, Zap, Monitor, Cpu, GitBranch, Network, Terminal, Globe, Layers, Sparkles, Settings, LayoutDashboard, Code, Database, Wrench, Palette, ArrowRight, ArrowLeft, ChevronDown, Save, Plus, Search, Play, Zap as ZapIcon, Brain, Maximize2, Minimize2, Grid, Layout, Menu, X, ChevronLeft, ChevronRight, BarChart3, Image, Box, GitMerge, Shield, Bug, FlaskConical as TestTube, Globe as GlobeIcon, Server, FileText, FolderOpen, RefreshCw, Trash2, Edit2, Copy, Pin, Archive, Download, MoreVertical, Mic, MicOff, Paperclip, Expand, RotateCcw, Filter, Loader2, CheckCircle, AlertCircle, AlertTriangle, Info, Hash, Square, Circle, Triangle, Diamond, Hexagon, Star, Heart, Flag, Bookmark, Tag, Link, Unlink, Eye, EyeOff, Lock, Unlock, Key, Command, Delete, Home, ArrowUp, ArrowDown, ArrowLeft as ArrowLeftIcon, ArrowRight as ArrowRightIcon
} from 'lucide-react';

import Topbar from './components/Topbar';
import Sidebar from './components/Sidebar';
import ChatView from './components/ChatView';
import ExplorerView from './components/ExplorerView';
import ConversationsPanel from './components/ConversationsPanel';
import AgentsPanel from './components/AgentsPanel';
import BottomPanel from './components/BottomPanel';
import { api } from './api';
import type { StatusData } from './types';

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
const CreativeStudioView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.CreativeStudioView })));
const ExecutionPlanView = lazy(() => import('./components/SecondaryViews').then(m => ({ default: m.ExecutionPlanView })));

type EditorHandle = {
  setValue: (v: string) => void;
  getValue: () => string;
  setLanguage: (l: string) => void;
};

type ExtendedViewId = 
  | 'home' | 'chat' | 'projects' | 'files' | 'editor' 
  | 'agents' | 'tasks' | 'terminal' | 'browser' | 'studio' 
  | 'game' | 'computer' | 'github' | 'models' | 'dashboard' 
  | 'autonomous' | 'audit' | 'settings' | 'creative' | 'execution';

type LayoutMode = 'chat' | 'dev' | 'multiagent' | 'dashboard' | 'creative' | 'execution';

const LAYOUTS: { id: LayoutMode; label: string; icon: React.ReactNode; desc: string; shortcut: string }[] = [
  { id: 'chat', label: 'Chat', icon: <MessageSquare size={16} />, desc: 'Conversa focada com IA', shortcut: '1' },
  { id: 'dev', label: 'Desenvolvimento', icon: <Code size={16} />, desc: 'IDE + Terminal + Arquivos', shortcut: '2' },
  { id: 'multiagent', label: 'Multi-Agente', icon: <Users size={16} />, desc: 'Orquestração de agentes', shortcut: '3' },
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} />, desc: 'Métricas e visão geral', shortcut: '4' },
  { id: 'creative', label: 'Criativo', icon: <Sparkles size={16} />, desc: '3D, Design, Game Dev', shortcut: '5' },
  { id: 'execution', label: 'Execução', icon: <ZapIcon size={16} />, desc: 'Plano e monitoramento', shortcut: '6' },
];

const PROJECTS = [
  { id: 'walker-ferreira/SKY-HATCH-LEGENDS', name: 'SKY-HATCH-LEGENDS', icon: <Monitor size={13} /> },
  { id: 'default', name: 'Projeto Padrão', icon: <FolderTree size={13} /> },
];

const AGENT_SPECS = [
  { id: 'master', name: 'Master', role: 'Coordenador Geral', icon: Brain, color: 'purple', category: 'core' },
  { id: 'code', name: 'Code Agent', role: 'Desenvolvedor', icon: Code, color: 'code', category: 'dev' },
  { id: 'roblox', name: 'Roblox Agent', role: 'Especialista Luau/Rojo', icon: Monitor, color: 'roblox', category: 'game' },
  { id: 'gamedev', name: 'Game Dev', role: 'Arquitetura de Jogos', icon: Box, color: 'gamedev', category: 'game' },
  { id: 'api', name: 'API Agent', role: 'Integração Externa', icon: Network, color: 'info', category: 'dev' },
  { id: 'review', name: 'Review Agent', role: 'Auditor de Código', icon: Shield, color: 'review', category: 'quality' },
  { id: 'test', name: 'Test Agent', role: 'Validação Automatizada', icon: TestTube, color: 'test', category: 'quality' },
  { id: 'fix', name: 'Fix Agent', role: 'Corretor de Bugs', icon: Wrench, color: 'fix', category: 'quality' },
  { id: 'github', name: 'GitHub Agent', role: 'Versionamento', icon: GitBranch, color: 'github', category: 'ops' },
  { id: 'deploy', name: 'Deploy Agent', role: 'Publicação', icon: Server, color: 'deploy', category: 'ops' },
  { id: 'architect', name: 'Architect', role: 'Arquitetura & Planejamento', icon: Layers, color: 'architect', category: 'core' },
  { id: 'security', name: 'Security', role: 'Segurança & Vulnerabilidades', icon: Shield, color: 'security', category: 'quality' },
];

function Gamepad({ size = 16, ...props }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="3" width="20" height="18" rx="2" ry="2"/>
      <circle cx="8.5" cy="14.5" r="1.5"/>
      <circle cx="15.5" cy="14.5" r="1.5"/>
      <circle cx="15.5" cy="9.5" r="1.5"/>
      <path d="M8.5 9.5 L8.5 9.5"/>
    </svg>
  );
}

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
  const [fileErrors, setFileErrors] = useState<Record<string,string>>({});
  const savingRef = useRef(false);
  const [writeAllowed, setWriteAllowed] = useState(false);
  const [savingPath, setSavingPath] = useState<string|null>(null);
  const dirty = (p:string) => tabContent.current[p] !== undefined && tabContent.current[p] !== savedContents.current[p];
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [explorerW, setExplorerW] = useState(280);
  const [agentsW, setAgentsW] = useState(320);
  const [bottomH, setBottomH] = useState(240);
  const [leftTab, setLeftTab] = useState<'files' | 'conv' | 'agents' | 'tasks'>('files');
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [sessionNonce, setSessionNonce] = useState(0);
  const [initialPrompt, setInitialPrompt] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [projectsList, setProjectsList] = useState<Array<{id: string; name: string; permissions: any; grantedAt: string}>>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [showCreateProject, setShowCreateProject] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      setProjectsError(null);
      const data = await api<{projects: any[]; current: string}>('/api/projects');
      setProjectsList(data.projects || []);
      if (data.current && !projectsList.some(p => p.id === data.current)) {
        setProject(data.current);
      }
    } catch (e) {
      setProjectsError(e instanceof Error ? e.message : String(e));
    } finally {
      setProjectsLoading(false);
    }
  }, [projectsList]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('walker:composer');
      if (saved) setComposerSettings(JSON.parse(saved));
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem('walker:composer', JSON.stringify(composerSettings)); } catch {}
  }, [composerSettings]);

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

  const applyLayout = useCallback((newLayout: LayoutMode) => {
    setLayout(newLayout);
    switch (newLayout) {
      case 'chat':
        setExplorerW(280); setAgentsW(320); setBottomH(200); setShowExplorer(true); setShowBottom(false); setLeftTab('conv'); 
        if (activeSession) setView('chat'); else void newSession();
        break;
      case 'dev':
        setExplorerW(280); setAgentsW(300); setBottomH(280); setShowExplorer(true); setShowAgents(true); setShowBottom(true); setLeftTab('files'); setView('editor');
        break;
      case 'multiagent':
        setExplorerW(220); setAgentsW(420); setBottomH(260); setLeftTab('agents'); setView('autonomous');
        break;
      case 'dashboard':
        setExplorerW(220); setAgentsW(320); setBottomH(160); setLeftTab('files'); setView('dashboard');
        break;
      case 'creative':
        setExplorerW(300); setAgentsW(320); setBottomH(220); setLeftTab('files'); setView('creative');
        break;
      case 'execution':
        setExplorerW(240); setAgentsW(360); setBottomH(300); setLeftTab('tasks'); setView('execution');
        break;
    }
    setLayoutMenuOpen(false);
  }, [activeSession]);

  const saveFile = useCallback(async () => {
    if (!activeTab || view !== 'editor' || !writeAllowed || savingRef.current || tabContent.current[activeTab] === undefined) return;
    const content = tabContent.current[activeTab];
    const target = activeTab;
    savingRef.current = true;
    setSavingPath(target);
    setSaveState('saving');
    try {
      const result = await api<{success?:boolean;ok?:boolean;error?:string}>('/api/fs/write?project=' + encodeURIComponent(project), { method: 'POST', body: JSON.stringify({ path: target, content }) });
      if (result.success === false || result.ok === false) throw new Error(result.error || 'O servidor recusou o salvamento.');
      savedContents.current[target] = content;
      setSaveState(tabContent.current[target] === content ? 'saved' : 'dirty');
    } catch (e) { setSaveState('dirty'); setSessionError(e instanceof Error ? e.message : String(e)); }
    finally { savingRef.current = false; setSavingPath(null); }
  }, [activeTab, project, view, writeAllowed]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [saveFile]);

  useEffect(() => {
    let alive = true;
    const tick = () => api<StatusData & {autonomyLevel?:string}>('/api/status').then(d => { if (alive) { setStatus(d); setConnected(true); if (d.autonomyLevel) setAutonomy(d.autonomyLevel); } }).catch(() => { if (alive) setConnected(false); });
    tick();
    const id = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const applyMode = useCallback((m: string, md: string) => {
    api('/api/mode', { method: 'POST', body: JSON.stringify({ mode: m, model: md }) }).catch(() => {});
  }, []);

  const handleRun = useCallback(() => { if (activeSession) { setView('chat'); setLeftTab('conv'); } else void newSession(); }, [activeSession, newSession]);

  const handlePause = useCallback(async () => { await api('/api/tasks/pause', { method: 'POST' }).catch(() => {}); }, []);
  const handleStop = useCallback(async () => { await api('/api/stop', { method: 'POST' }).catch(() => {}); }, []);

  const openFile = useCallback((path: string, name: string) => {
    const ext = (name.split('.').pop() || '').toLowerCase();
    const lang: Record<string, string> = { js: 'javascript', ts: 'typescript', py: 'python', lua: 'lua', luau: 'lua', json: 'json', md: 'markdown', html: 'html', css: 'css', jsx: 'javascript', tsx: 'typescript', rs: 'rust', go: 'go', java: 'java', cs: 'csharp', php: 'php', rb: 'ruby', yaml: 'yaml', yml: 'yaml', toml: 'toml', ini: 'ini', cfg: 'ini', conf: 'ini', config: 'ini', sh: 'bash', zsh: 'bash', fish: 'fish', ps1: 'powershell', bat: 'bat', cmd: 'bat', dockerfile: 'dockerfile', compose: 'yaml', sql: 'sql', graphql: 'graphql', gql: 'graphql', proto: 'protobuf', thrift: 'thrift', avro: 'avro', parquet: 'parquet', orc: 'orc', csv: 'csv', tsv: 'tsv', xml: 'xml', svg: 'xml', htm: 'html', xhtml: 'html', vue: 'vue', svelte: 'svelte', astro: 'astro', scss: 'scss', sass: 'scss', less: 'less', styl: 'stylus', stylus: 'stylus', postcss: 'postcss', jsonc: 'json', json5: 'json' };
    const language = lang[ext] || 'plaintext';
    setTabs(t => (t.find(x => x.path === path) ? t : [...t, { path, name, language }]));
    setActiveTab(path);
    setSaveState(dirty(path) ? 'dirty' : 'saved');
    setView('editor');
    if (tabContent.current[path] === undefined) {
      api<any>('/api/fs/read?path=' + encodeURIComponent(path) + '&project=' + encodeURIComponent(project)).then(d => {
        if (projectRef.current !== project) return;
        if (typeof d.content !== 'string') throw new Error('Resposta de leitura inválida.');
        if (tabContent.current[path] !== undefined) return;
        tabContent.current[path] = d.content; savedContents.current[path] = d.content;
        setTabContents(c => ({ ...c, [path]: d.content }));
        setFileErrors(c => { const next = { ...c }; delete next[path]; return next; });
      }).catch(e => { if (projectRef.current === project) setFileErrors(c => ({ ...c, [path]: String(e.message || e) })); });
    }
  }, [project]);

  const closeTab = (path: string) => {
    if (savingRef.current) return;
    if (dirty(path) && !window.confirm('Descartar as alterações não salvas deste arquivo?')) return;
    delete tabContent.current[path]; delete savedContents.current[path];
    setTabContents(c => { const next = { ...c }; delete next[path]; return next; });
    const next = tabs.filter(t => t.path !== path); setTabs(next);
    if (activeTab === path) { const target = next[next.length - 1]?.path ?? null; setActiveTab(target); setSaveState(target && dirty(target) ? 'dirty' : 'saved'); }
  };

  const selectProject = (p: string) => {
    if (p === project) return true;
    if (savingRef.current) return false;
    if (Object.keys(tabContent.current).some(dirty) && !window.confirm('Trocar de projeto e descartar alterações não salvas?')) return false;
    projectRef.current = p; setProject(p); setInitialPrompt(''); setActiveSession(null); setSessionNonce(n => n + 1); setView('home'); setTabs([]); setActiveTab(null); tabContent.current = {}; savedContents.current = {}; setTabContents({}); setFileErrors({}); setWriteAllowed(false); return true;
  };

  const Loading = () => <div className="h-full w-full flex-center text-text-dim">Carregando...</div>;

  const renderView = () => {
    switch (view) {
      case 'home': return (
        <HomeView 
          onNewSession={newSession} 
          onOpenProject={() => setView('projects')} 
          layout={layout} 
          applyLayout={applyLayout} 
          setView={setView} 
          mode={mode} 
          onMode={m => { setMode(m); applyMode(m, model); }}
          setShowBottom={setShowBottom}
        />
      );
      case 'chat': return (
        <ChatView 
          key={`${project}:${activeSession}:${sessionNonce}`}
          mode={mode} model={model} project={project}
          initialPrompt={initialPrompt}
          onInitialPromptConsumed={() => setInitialPrompt('')}
          onNewSession={() => newSession()}
          onOpenProject={() => setView('projects')}
          onModeChange={m => { setMode(m); applyMode(m, model); }}
          onModelChange={m => { setModel(m); applyMode(mode, m); }}
          loadSessionId={activeSession}
          loadNonce={sessionNonce}
          composerSettings={composerSettings}
        />
      );
      case 'projects': return (
        <div className="p-6 overflow-auto h-full">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold flex-gap-2"><FolderTree size={18} className="text-purple-400" /> Projetos</h2>
            <button onClick={() => setShowCreateProject(true)} className="btn-primary">
              <Plus size={14} className="mr-1" /> Novo Projeto
            </button>
          </div>
          {projectsLoading ? (
            <div className="flex-center h-64 text-text-dim">Carregando projetos...</div>
          ) : projectsError ? (
            <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive flex-gap-2">
              <AlertTriangle size={18} /> Falha ao carregar: {projectsError}
              <button onClick={loadProjects} className="btn-ghost btn-sm ml-4">Tentar novamente</button>
            </div>
          ) : projectsList.length === 0 ? (
            <div className="p-8 text-center text-text-muted">
              <FolderOpen size={48} className="mx-auto mb-3 text-text-dim" />
              <p className="text-lg font-medium mb-1">Nenhum projeto encontrado</p>
              <p className="text-sm mb-4">Clique em "Novo Projeto" para criar seu primeiro workspace</p>
              <button onClick={() => setShowCreateProject(true)} className="btn-primary">
                <Plus size={14} className="mr-1" /> Criar Projeto
              </button>
            </div>
          ) : (
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
              {projectsList.map(p => (
                <div key={p.id} className="card-hover p-4 flex flex-col gap-3 group border border-border-default/50">
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl flex-center bg-gradient-to-br from-purple-600/20 to-purple-700/20 group-hover:scale-110 transition-transform text-purple-400">
                      <FolderTree size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-text truncate">{p.name || p.id}</h3>
                      <p className="text-sm text-text-muted truncate">{p.id}</p>
                      <p className="text-xs text-text-dim mt-1">{new Date(p.grantedAt).toLocaleString()}</p>
                    </div>
                    <span className={`badge ${project === p.id ? 'badge-success' : 'badge-neutral'}`}>
                      {project === p.id ? 'Ativo' : 'Selecionar'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-border-default/50">
                    <button 
                      onClick={() => selectProject(p.id)} 
                      disabled={project === p.id}
                      className="flex-1 btn-primary btn-sm"
                    >
                      {project === p.id ? 'Projeto Ativo' : 'Selecionar'}
                    </button>
                    <button 
                      onClick={async () => { if (window.confirm(`Excluir projeto ${p.id}?`)) { await api(`/api/projects/${encodeURIComponent(p.id)}`, { method: 'DELETE' }); loadProjects(); }}}
                      disabled={project === p.id}
                      className="btn-ghost btn-sm text-destructive hover:bg-destructive/10"
                      title="Excluir projeto"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
      case 'files': return <ExplorerView onOpen={openFile} project={project} />;
      case 'editor': return (
        <div className="h-full w-full flex flex-col">
          <EditorTabs 
            tabs={tabs} activeTab={activeTab} 
            saveState={savingPath === activeTab ? 'saving' : activeTab && dirty(activeTab) ? 'dirty' : 'saved'}
            canSave={writeAllowed && activeTab !== null && tabContents[activeTab] !== undefined && !savingPath}
            onTabClick={(path) => { setActiveTab(path); setSaveState(dirty(path) ? 'dirty' : 'saved'); }}
            onTabClose={closeTab} onSave={saveFile} 
          />
          <div className="flex-1 min-h-0 relative">
            {activeTab ? (
              fileErrors[activeTab] ? (
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <AlertTriangle size={48} className="text-warning" />
                  <h3 className="font-semibold text-text">Falha ao ler arquivo</h3>
                  <p className="text-text-muted text-sm max-w-md">{fileErrors[activeTab]}</p>
                  <button onClick={() => openFile(activeTab, tabs.find(t => t.path === activeTab)?.name || activeTab)} className="btn-primary mt-2">Tentar novamente</button>
                </div>
              ) : tabContents[activeTab] === undefined ? (
                <Loading />
              ) : (
                <Suspense fallback={<Loading />}>
                  <EditorView
                    key={project + ':' + activeTab}
                    path={activeTab}
                    readOnly={!writeAllowed || savingPath === activeTab}
                    onChange={value => { tabContent.current[activeTab] = value; setTabContents(c => ({ ...c, [activeTab]: value })); setSaveState(dirty(activeTab) ? 'dirty' : 'saved'); }}
                    language={tabs.find(t => t.path === activeTab)?.language || 'plaintext'}
                    initialValue={tabContents[activeTab] ?? ''}
                    onReady={(h: EditorHandle) => (editorRef.current = h)}
                  />
                </Suspense>
              )
            ) : (
              <EmptyState icon={<FileCode size={48} />} title="Nenhum arquivo aberto" description="Selecione um arquivo no explorador ou crie um novo." />
            )}
          </div>
        </div>
      );
      case 'agents': return <AgentsPanel agents={status.agents} tasks={status.tasks} specs={AGENT_SPECS} />;
      case 'tasks': return <ExecutionPlanView tasks={status.tasks} agents={status.agents} />;
      case 'terminal': return <Suspense fallback={<Loading />}><TerminalView /></Suspense>;
      case 'browser': return <Suspense fallback={<Loading />}><BrowserView /></Suspense>;
      case 'studio': return <Suspense fallback={<Loading />}><StudioView /></Suspense>;
      case 'game': return <Suspense fallback={<Loading />}><GameEngineView /></Suspense>;
      case 'computer': return <Suspense fallback={<Loading />}><EmptyState icon={<Cpu size={48} />} title="Computer Use" description="Automação de desktop, captura de tela, controle." /></Suspense>;
      case 'github': return <Suspense fallback={<Loading />}><EmptyState icon={<GitBranch size={48} />} title="GitHub Integration" description="Repositórios, PRs, CI/CD, issues." /></Suspense>;
      case 'models': return <Suspense fallback={<Loading />}><ModelsView /></Suspense>;
      case 'dashboard': return <Suspense fallback={<Loading />}><DashboardView status={status} project={project} /></Suspense>;
      case 'autonomous': return <Suspense fallback={<Loading />}><AutonomousView /></Suspense>;
      case 'audit': return <Suspense fallback={<Loading />}><AuditView /></Suspense>;
      case 'settings': return <Suspense fallback={<Loading />}><SettingsView /></Suspense>;
      case 'creative': return <Suspense fallback={<Loading />}><CreativeStudioView /></Suspense>;
      case 'execution': return <Suspense fallback={<Loading />}><ExecutionPlanView tasks={status.tasks} agents={status.agents} /></Suspense>;
      default: return (
        <ChatView 
          key={`${project}:${activeSession}:${sessionNonce}`}
          mode={mode} model={model} project={project}
          initialPrompt={initialPrompt}
          onInitialPromptConsumed={() => setInitialPrompt('')}
          onNewSession={() => newSession()}
          onOpenProject={() => setView('projects')}
          onModeChange={m => { setMode(m); applyMode(m, model); }}
          onModelChange={m => { setModel(m); applyMode(mode, m); }}
          loadSessionId={activeSession}
          loadNonce={sessionNonce}
          composerSettings={composerSettings}
        />
      );
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-bg-deep text-text-primary font-sans" style={{ fontSize: '13px' }}>
      <Topbar
        connected={connected} paused={status.paused}
        onResume={() => { void api('/api/tasks/resume', { method: 'POST' }).catch(e => setSessionError(e.message)); }}
        onAutonomy={level => { void api<{level:string}>('/api/autonomy', { method: 'POST', body: JSON.stringify({ level }) }).then(d => setAutonomy(d.level)).catch(e => setSessionError(e.message)); }}
        mode={mode} model={model} autonomy={autonomy}
        onMode={m => { setMode(m); applyMode(m, model); }}
        onModel={m => { setModel(m); applyMode(mode, m); }}
        onPause={handlePause}
        onStop={handleStop}
        onRun={handleRun}
        onSettings={() => setView('settings')}
        running={status.running}
        project={project}
        onProjectChange={selectProject}
        layout={layout}
        onLayoutChange={applyLayout}
        layoutMenuOpen={layoutMenuOpen}
        setLayoutMenuOpen={setLayoutMenuOpen}
        showExplorer={showExplorer}
        setShowExplorer={setShowExplorer}
        showAgents={showAgents}
        setShowAgents={setShowAgents}
        showBottom={showBottom}
        setShowBottom={setShowBottom}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />
      
      <div className="flex-1 min-h-0 flex overflow-hidden" style={{ padding: '6px' }}>
        <Sidebar 
          connected={connected}
          view={view as any}
          onView={(v) => { if (v === 'chat' && !activeSession) { void newSession(); } else setView(v); }}
          collapsed={collapsed}
          onToggle={() => setCollapsed(c => !c)}
          leftTab={leftTab}
          setLeftTab={setLeftTab}
          explorerW={explorerW}
          setExplorerW={setExplorerW}
          project={project}
          openFile={openFile}
          activeSession={activeSession}
          sessionNonce={sessionNonce}
          specs={AGENT_SPECS}
          agents={status.agents}
          tasks={status.tasks}
        />
        
        <div className="splitter-v" onMouseDown={e => startDrag(e, 'v', dx => setExplorerW(w => clamp(w + dx, 200, 520)))} />
        
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden" style={{ borderRadius: '12px', border: '1px solid var(--border-default)', background: 'linear-gradient(150deg, var(--bg-surface), var(--bg-base) 65%)' }}>
          <div className="h-10 min-h-[38px] flex items-center justify-between gap-3 border-b border-border-default px-3 bg-bg-surface/80 backdrop-blur-sm flex-shrink-0">
            <div className="flex-gap-2 text-xs text-text-muted">
              <span>Workspace</span><span className="text-border-strong">/</span>
              <strong className="text-text-primary capitalize">{view === 'home' ? 'Visão geral' : view === 'chat' ? 'Conversa' : view === 'editor' ? 'Editor' : view === 'dashboard' ? 'Dashboard' : view === 'creative' ? 'Creative Studio' : view === 'execution' ? 'Execução' : view === 'autonomous' ? 'Autônomo' : view}</strong>
            </div>
            <div className="flex-gap-1">
              <button onClick={() => setShowExplorer(v => !v)} className="toolbar-btn" aria-pressed={showExplorer} title="Alternar explorador"><FolderTree size={14} /><span className="hidden sm:inline">Arquivos</span></button>
              <button onClick={() => setShowAgents(v => !v)} className="toolbar-btn" aria-pressed={showAgents} title="Alternar agentes"><Users size={14} /><span className="hidden sm:inline">Agentes</span></button>
              <button onClick={() => setShowBottom(v => !v)} className="toolbar-btn" aria-pressed={showBottom} title="Alternar terminal/painel inferior"><Terminal size={14} /><span className="hidden sm:inline">Terminal</span></button>
              <button onClick={() => void newSession()} className="toolbar-btn" title="Nova conversa"><Plus size={14} /></button>
            </div>
          </div>
          
          <div className="flex-1 min-h-0 relative overflow-hidden">
            {renderView()}
          </div>
          
          {showBottom && <div className="splitter-h" onMouseDown={e => startDrag(e, 'h', dy => setBottomH(h => clamp(h - dy, 120, 520)))} />}
          
          <div style={{ height: showBottom ? bottomH : 0, display: showBottom ? 'flex' : 'none' }} className="flex flex-col bg-bg-elevated border-t border-border-default flex-shrink-0 min-h-[120px] max-h-[520px] rounded-b-xl overflow-hidden">
            {showBottom && <BottomPanel />}
          </div>
        </main>
        
        {showAgents && agentsW > 0 && <div className="splitter-v" onMouseDown={e => startDrag(e, 'v', dx => setAgentsW(w => clamp(w - dx, 260, 580)))} />}
        
        <div style={{ width: showAgents ? agentsW : 0, display: showAgents && agentsW > 0 ? 'flex' : 'none' }} className="hidden xl:flex flex-col border-l border-border-default flex-shrink-0 min-w-[260px] max-w-[580px] bg-bg-surface/50 rounded-r-xl overflow-hidden">
          <AgentsPanel agents={status.agents} tasks={status.tasks} specs={AGENT_SPECS} />
        </div>
      </div>
      
      <footer className="h-[28px] min-h-[28px] flex items-center gap-3 px-3 bg-bg-elevated border-t border-border-default flex-shrink-0 overflow-hidden text-xs" style={{ background: 'linear-gradient(180deg, var(--bg-elevated), var(--bg-surface))' }}>
        <span className="flex-gap-2">
          <span className={`status-dot ${connected === true ? 'online' : connected === false ? 'offline' : 'idle'}`} />
          <span className="wordmark-walker-sm">WALKER IA 10.1</span>
        </span>
        <span className="text-text-muted flex-gap-2"><span className="status-secondary">Projeto:</span><strong className="text-text-secondary">{PROJECTS.find(p => p.id === project)?.name || project}</strong></span>
        <span className="text-text-muted flex-gap-2"><span className="status-secondary">Modo:</span><strong className="text-text-secondary">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</strong></span>
        <span className="text-text-muted flex-gap-2"><span className="status-secondary">Modelo:</span><strong className="text-text-secondary">{model === 'auto' ? 'Automático' : model}</strong></span>
        <span className="flex-1 min-w-0" />
        <span className="text-text-muted flex-gap-2"><span className="status-secondary">Agentes:</span><strong className="text-text-secondary">{connected === true ? (status.agents || []).filter(a => ['running', 'working', 'busy'].includes(a.status)).length + '/' + (status.agents || []).length : '—'}</strong></span>
        <span className="text-text-muted flex-gap-2"><span className="status-secondary">Tarefas:</span><strong className="text-text-secondary">{connected === true ? (status.tasks || []).filter(t => t.status === 'running').length : '—'}</strong></span>
        <span className="text-text-dim flex-gap-2">{connected === true ? (status.running ? 'Em execução' : 'Conectado') : connected === false ? 'Offline' : 'Conectando'}</span>
      </footer>
      
      {showCreateProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowCreateProject(false)}>
          <div className="bg-bg-surface border border-border-default rounded-xl p-6 w-full max-w-md mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Novo Projeto</h3>
              <button onClick={() => setShowCreateProject(false)} className="text-text-muted hover:text-white p-1 rounded">
                <X size={20} />
              </button>
            </div>
            <CreateProjectForm onClose={() => setShowCreateProject(false)} onCreated={loadProjects} />
          </div>
        </div>
      )}
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function startDrag(e: React.MouseEvent, orientation: 'v' | 'h', onDrag: (d: number) => void) {
  e.preventDefault();
  const startPos = orientation === 'v' ? e.clientX : e.clientY;
  const target = e.currentTarget;
  target.classList.add('dragging');
  const move = (ev: MouseEvent) => {
    const cur = orientation === 'v' ? ev.clientX : ev.clientY;
    onDrag(cur - startPos);
  };
  const up = () => { target.classList.remove('dragging'); window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}

function HomeView({ onNewSession, onOpenProject, layout, applyLayout, setView, mode, onMode, setShowBottom }: { 
  onNewSession: (prompt?: string) => Promise<string | undefined>; 
  onOpenProject: () => void; 
  layout: LayoutMode; 
  applyLayout: (l: LayoutMode) => void; 
  setView: (v: any) => void; 
  mode: string; 
  onMode: (m: string) => void;
  setShowBottom: (v: boolean) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [creating, setCreating] = useState(false);
  const start = async () => { if (creating) return; setCreating(true); try { if (await onNewSession(prompt)) setPrompt(''); } finally { setCreating(false); } };
  
  return (
    <div className="h-full w-full overflow-auto flex flex-col items-center gap-5 p-6 pt-8" style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
      <div className="w-20 h-20 rounded-2xl flex-center text-4xl font-black text-white animate-in" style={{ background: 'linear-gradient(155deg, #b56cff, #6c21d8 70%, #45139e)', border: '1px solid #a778ee', boxShadow: '0 0 24px rgba(141, 63, 240, 0.28)' }}>W</div>
      
      <div className="text-center animate-in-fast">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-pure" style={{ letterSpacing: '-0.045em' }}>O que vamos construir hoje?</h1>
        <p className="text-lg text-text-secondary mt-2 max-w-2xl mx-auto">Assistente de inteligência artificial autônoma para desenvolvimento, criação e automação completa.</p>
      </div>

      <div className="w-full max-w-3xl animate-in">
        <div className="card p-5" style={{ borderColor: 'var(--border-default)', background: 'var(--bg-panel)' }}>
          <div className="flex items-center gap-2 mb-3">
            <ZapIcon size={18} className="text-amber-400" />
            <span className="font-semibold text-text-primary">O que você quer criar?</span>
            <div className="flex-1" />
            <span className="text-[10px] text-text-dim">Enter para enviar · Shift+Enter para nova linha</span>
          </div>
          <textarea
            placeholder="Descreva sua ideia, tarefa ou problema... (ex: 'Crie um sistema de inventário em Luau para Roblox com persistência')"
            className="w-full bg-bg-base border border-border-default rounded-xl px-4 py-4 text-base text-text-primary placeholder:text-text-dim resize-none font-sans focus:border-purple-500/50 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            rows={4}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            spellCheck={false}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void start(); } }}
          />
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-border-default">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] text-text-dim">Modo:</span>
              <select value={mode} onChange={e => onMode(e.target.value)} className="select max-w-[140px]" style={{ fontSize: '12px' }}>
                <option value="AUTOFREE">AUTO FREE</option>
                <option value="AUTO">AUTO</option>
                <option value="FAST">FAST</option>
                <option value="SMART">SMART</option>
                <option value="PRO">PRO</option>
                <option value="ULTRA">ULTRA</option>
                <option value="GAME_DEV">GAME DEV</option>
                <option value="MULTI_AGENT">MULTI AGENT</option>
                <option value="AUTONOMOUS">AUTONOMOUS</option>
              </select>
            </div>
            <button onClick={() => void start()} disabled={creating} className="btn-primary btn-lg gap-2">
              <ArrowRight size={16} /> <span>Iniciar Conversa</span>
            </button>
          </div>
        </div>
      </div>

      <div className="w-full max-w-3xl animate-in">
        <h3 className="text-sm font-semibold text-text-muted mb-3 flex-gap-2">
          <Sparkles size={14} className="text-purple-400" /> Atalhos Rápidos
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { icon: <MessageSquare size={20} />, label: 'Nova Conversa', desc: 'Chat livre com IA', action: () => void start(), gradient: 'from-purple-600 to-purple-700' },
              { icon: <Code size={20} />, label: 'Desenvolver', desc: 'Código, testes, debug', action: () => { setView('editor'); onOpenProject(); }, gradient: 'from-blue-600 to-blue-700' },
              { icon: <Terminal size={20} />, label: 'Terminal', desc: 'Shell integrado', action: () => { setView('terminal'); setShowBottom(true); }, gradient: 'from-green-600 to-green-700' },
              { icon: <Users size={20} />, label: 'Multi-Agente', desc: 'Orquestração paralela', action: () => { setView('autonomous'); }, gradient: 'from-cyan-600 to-cyan-700' },
              { icon: <LayoutDashboard size={20} />, label: 'Dashboard', desc: 'Métricas e status', action: () => { setView('dashboard'); }, gradient: 'from-indigo-600 to-indigo-700' },
              { icon: <Sparkles size={20} />, label: 'Creative Studio', desc: '3D, Imagens, Design', action: () => { setView('creative'); }, gradient: 'from-fuchsia-600 to-fuchsia-700' },
              { icon: <ZapIcon size={20} />, label: 'Execução', desc: 'Plano e monitoramento', action: () => { setView('execution'); }, gradient: 'from-orange-600 to-orange-700' },
              { icon: <Brain size={20} />, label: 'Autônomo', desc: 'Agentes independentes', action: () => { setView('autonomous'); }, gradient: 'from-emerald-600 to-emerald-700' },
            ].map((item, i) => (
            <button key={i} onClick={item.action} className="card-hover p-4 text-left group h-full flex flex-col" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)' }}>
              <div className="w-10 h-10 rounded-xl flex-center group-hover:scale-110 transition-transform text-white" style={{ background: `linear-gradient(135deg, ${item.gradient})` }}>{item.icon}</div>
              <h4 className="font-semibold text-text-primary mt-3">{item.label}</h4>
              <p className="text-text-muted text-sm mt-1">{item.desc}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="w-full max-w-3xl animate-in">
        <h3 className="text-sm font-semibold text-text-muted mb-3 flex-gap-2">
          <Layout size={14} className="text-purple-400" /> Layouts Inteligentes
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          {LAYOUTS.map((l, i) => (
            <button key={l.id} onClick={() => applyLayout(l.id)} className={`card-hover p-3 text-left group flex flex-col gap-2 ${layout === l.id ? 'border-purple-500/50 bg-purple-600/10' : ''}`} style={{ borderColor: layout === l.id ? 'var(--purple-500)' : 'var(--border-default)', background: layout === l.id ? 'rgba(139, 92, 246, 0.08)' : 'var(--bg-panel)' }}>
              <div className={`w-10 h-10 rounded-lg flex-center text-white ${layout === l.id ? 'bg-purple-600/30' : 'bg-bg-elevated'}`}>{l.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-text-primary truncate">{l.label}</div>
                <div className="text-[10px] text-text-dim truncate">{l.desc}</div>
              </div>
              <kbd className="px-1.5 py-0.5 bg-bg-base border border-border-default rounded text-[10px] text-text-dim font-mono">{l.shortcut}</kbd>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 text-text-dim text-sm flex-gap-2">
        <span>v10.1</span><span className="text-border-strong">·</span><span className="badge badge-purple">AUTO FREE</span><span className="text-border-strong">·</span><span>Autonomous Intelligence Studio</span>
      </div>
    </div>
  );
}

function EmptyState({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="h-full w-full empty-state">
      <div className="empty-state-icon">{icon}</div>
      <h3 className="empty-state-title">{title}</h3>
      <p className="empty-state-desc">{description}</p>
    </div>
  );
}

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
    <div className="tabs-bar" role="tablist">
      {tabs.map(t => (
        <div key={t.path} className={`tab ${activeTab === t.path ? 'active' : ''} ${saveState === 'dirty' && activeTab === t.path ? 'dirty' : ''}`} role="tab" aria-selected={activeTab === t.path}>
          <button onClick={() => onTabClick(t.path)} className="flex items-center gap-1 truncate max-w-[180px] p-0">
            {t.name}
            {activeTab === t.path && saveState === 'dirty' && <span className="text-warning">●</span>}
            {activeTab === t.path && saveState === 'saving' && <Loader2 size={10} className="text-purple-400 animate-spin" />}
          </button>
          <button onClick={() => onTabClose(t.path)} className="text-text-dim hover:text-error p-0.5 ml-1" aria-label="Fechar aba">×</button>
        </div>
      ))}
      {activeTab && (
        <button disabled={!canSave} onClick={onSave} className="ml-auto px-3 py-1.5 rounded-sm bg-bg-elevated border border-border-default text-text-muted hover:border-purple-500/50 hover:text-white text-xs shrink-0 flex-gap-1" style={{ fontSize: '11px' }}>
          <Save size={10} /> Salvar <kbd className="px-1 bg-bg-base rounded">Ctrl+S</kbd>
        </button>
      )}
    </div>
  );
}

function ProjectPermissions({ project, onWriteChange }: { project: string; onWriteChange: (v: boolean) => void }) {
  const [permissions, setPermissions] = useState<Record<string, boolean> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => api<{ permissions: Record<string, boolean> }>('/api/authorization?project=' + encodeURIComponent(project))
      .then(d => { if (alive) { setPermissions(d.permissions || {}); onWriteChange(d.permissions?.['file:write'] === true); setError(''); } })
      .catch(e => { if (alive) { setError(String(e.message || e)); setPermissions(null); onWriteChange(false); } });
    void load();
    const id = setInterval(load, 10000);
    return () => { alive = false; clearInterval(id); };
  }, [project, onWriteChange]);

  const grant = async (permission: 'file:read' | 'file:write', granted: boolean) => {
    if (busy) return;
    if (granted && permission === 'file:write' && !window.confirm('Autorizar alterações locais neste projeto? Isso não autoriza publicação.')) return;
    setBusy(true); setError('');
    try {
      const r = await api<{ success: boolean }>('/api/authorization/grant', { method: 'POST', body: JSON.stringify({ project, permission, granted }) });
      if (!r.success) throw new Error('Permissão não alterada.');
      const d = await api<{ permissions: Record<string, boolean> }>('/api/authorization?project=' + encodeURIComponent(project));
      setPermissions(d.permissions || {}); onWriteChange(d.permissions?.['file:write'] === true);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const readOk = permissions?.['file:read'] === true;
  const writeOk = permissions?.['file:write'] === true;

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-bg-surface border border-border-default rounded-lg min-h-[36px] flex-shrink-0" role="status" style={{ fontSize: '11px' }}>
      <button onClick={() => setExpanded(v => !v)} aria-expanded={expanded} className="flex-gap-2 text-text-secondary hover:text-white px-2 py-1 rounded transition-colors flex-shrink-0">
        <Shield size={12} />
        Permissões · {permissions === null ? 'Indisponível' : readOk ? 'Leitura OK' : 'Leitura bloqueada'} · {writeOk ? 'Escrita OK' : 'Somente leitura'}
      </button>
      {permissions && !readOk && <button className="btn-primary btn-sm" disabled={busy} onClick={() => void grant('file:read', true)}>Autorizar leitura</button>}
      {error && <span className="text-error text-xs">{error}</span>}
      {expanded && permissions && (
        <div className="flex-wrap flex-gap-2 ml-2">
          {(['file:read', 'file:write'] as const).map(p =>
            <button key={p} className="btn-secondary btn-sm" disabled={busy} onClick={() => void grant(p, !permissions[p])} style={{ fontSize: '10px' }}>
              {permissions[p] ? 'Revogar ' : 'Autorizar '}{p === 'file:read' ? 'leitura' : 'escrita local'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function CreateProjectForm({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [fileRead, setFileRead] = useState(true);
  const [fileWrite, setFileWrite] = useState(true);
  const [gitBranch, setGitBranch] = useState(true);
  const [gitCommit, setGitCommit] = useState(true);
  const [gitPush, setGitPush] = useState(false);
  const [gitPr, setGitPr] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!owner.trim() || !repo.trim()) { setError('Owner e repositório são obrigatórios.'); return; }
    if (!/^[A-Za-z0-9_-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) { setError('Owner/repo inválidos. Use apenas letras, números, -, _ ou .'); return; }
    setBusy(true);
    try {
      const projectId = `${owner.trim()}/${repo.trim()}`;
      const permissions = { 'file:read': fileRead, 'file:write': fileWrite, 'git:branch': gitBranch, 'git:commit': gitCommit, 'git:push': gitPush, 'git:pr': gitPr };
      const res = await api<{ ok: boolean; projectId: string }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ owner: owner.trim(), repo: repo.trim(), permissions })
      });
      if (res.ok) { onCreated(); onClose(); }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-text-muted mb-1">Owner</label>
          <input type="text" value={owner} onChange={e => setOwner(e.target.value)} className="input-field w-full" placeholder="walker-ferreira" disabled={busy} />
        </div>
        <div>
          <label className="block text-xs text-text-muted mb-1">Repositório</label>
          <input type="text" value={repo} onChange={e => setRepo(e.target.value)} className="input-field w-full" placeholder="SKY-HATCH-LEGENDS" disabled={busy} />
        </div>
      </div>
      <div className="pt-2 border-t border-border-default">
        <div className="text-sm font-medium text-text-secondary mb-2">Permissões</div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={fileRead} onChange={e => setFileRead(e.target.checked)} className="accent-purple-500" disabled={busy} /> Leitura</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={fileWrite} onChange={e => setFileWrite(e.target.checked)} className="accent-purple-500" disabled={busy} /> Escrita local</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitBranch} onChange={e => setGitBranch(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git branch</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitCommit} onChange={e => setGitCommit(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git commit</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitPush} onChange={e => setGitPush(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git push</label>
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={gitPr} onChange={e => setGitPr(e.target.checked)} className="accent-purple-500" disabled={busy} /> Git PR</label>
        </div>
      </div>
      {error && <div className="p-2 bg-destructive/10 border border-destructive/30 rounded text-error text-sm">{error}</div>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancelar</button>
        <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Criando...' : 'Criar Projeto'}</button>
      </div>
    </form>
  );
}