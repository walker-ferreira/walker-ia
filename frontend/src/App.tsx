import { useCallback, useEffect, useRef, useState } from 'react';
import Topbar from './components/Topbar';
import Sidebar, { ViewId } from './components/Sidebar';
import ChatView from './components/ChatView';
import EditorView, { EditorHandle } from './components/EditorView';
import TerminalView from './components/TerminalView';
import ExplorerView from './components/ExplorerView';
import ConversationsPanel from './components/ConversationsPanel';
import AgentsPanel from './components/AgentsPanel';
import BottomPanel from './components/BottomPanel';
import { BrowserView, View3DView, StudioView, ModelsView, AuditView, SettingsView } from './components/SecondaryViews';
import { api } from './api';
import type { StatusData } from './types';

export default function App() {
  const [view, setView] = useState<ViewId>('chat');
  const [collapsed, setCollapsed] = useState(false);
  const [mode, setMode] = useState('AUTOFREE');
  const [model, setModel] = useState('auto');
  const [status, setStatus] = useState<StatusData>({ running: false, paused: false, activeMode: 'AUTOFREE', activeModel: 'auto', agents: [], tasks: [] });
  const editorRef = useRef<EditorHandle | null>(null);
  const [tabs, setTabs] = useState<{ path: string; name: string; language: string }[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const tabContent = useRef<Record<string, string>>({});
  const [tabContents, setTabContents] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<'saved' | 'dirty' | 'saving'>('saved');
  const [explorerW, setExplorerW] = useState(240);
  const [agentsW, setAgentsW] = useState(300);
  const [bottomH, setBottomH] = useState(200);
  const [leftTab, setLeftTab] = useState<'files' | 'conv'>('files');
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

  return (
    <div className="flex flex-col h-full w-full">
      <Topbar mode={mode} model={model} onMode={m => { setMode(m); applyMode(m, model); }} onModel={m => { setModel(m); applyMode(mode, m); }}
        onPause={() => api('/api/tasks/pause', { method: 'POST' }).catch(() => {})} onStop={() => api('/api/stop', { method: 'POST' }).catch(() => {})} onSettings={() => setView('settings')} />
      <div className="flex flex-1 min-h-0">
        <Sidebar view={view} onView={setView} collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />
        <div style={{ width: explorerW }} className="hidden md:flex flex-col border-r border-border shrink-0 min-w-[160px] max-w-[420px]">
          <div className="flex items-center gap-1 px-2 h-9 border-b border-border bg-bg-elev text-[11px] shrink-0">
            <button onClick={() => setLeftTab('files')} className={`px-2 py-1 rounded-sm ${leftTab === 'files' ? 'text-purple bg-purple/10' : 'text-text-muted'}`}>Arquivos</button>
            <button onClick={() => setLeftTab('conv')} className={`px-2 py-1 rounded-sm ${leftTab === 'conv' ? 'text-purple bg-purple/10' : 'text-text-muted'}`}>Conversas</button>
          </div>
          <div className="flex-1 min-h-0">
            {leftTab === 'files'
              ? <ExplorerView onOpen={openFile} />
              : <ConversationsPanel activeId={activeSession} onLoad={id => { setActiveSession(id); setSessionNonce(n => n + 1); setView('chat'); }} />}
          </div>
        </div>
        <Splitter orientation="v" onDrag={dx => setExplorerW(w => clamp(w + dx, 160, 420))} />
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-h-0 relative">
            {view === 'chat' && <ChatView mode={mode} model={model} loadSessionId={activeSession} loadNonce={sessionNonce} />}
            {view === 'editor' && (
              <div className="flex flex-col h-full">
                <div className="flex items-center gap-1 px-2 h-9 border-b border-border bg-bg-elev text-[11px] shrink-0 overflow-x-auto">
                  {tabs.map(t => (
                    <div key={t.path} className={`flex items-center gap-1 px-2 py-1 rounded-sm shrink-0 ${activeTab === t.path ? 'bg-purple/10 text-purple' : 'text-text-muted'}`}>
                      <button onClick={() => { setActiveTab(t.path); setSaveState('saved'); }} className="truncate max-w-[140px]">{t.name}{activeTab === t.path && saveState === 'dirty' ? ' ●' : ''}</button>
                      <button onClick={() => closeTab(t.path)} className="text-text-dim hover:text-rose">×</button>
                    </div>
                  ))}
                  {activeTab && <button onClick={saveFile} className="ml-auto px-2 py-0.5 rounded-sm bg-panel border border-border text-text-muted hover:border-purple hover:text-purple shrink-0">Salvar</button>}
                </div>
                <div className="flex-1 min-h-0">
                  {activeTab ? (
                    <EditorView
                      path={activeTab}
                      language={tabs.find(t => t.path === activeTab)?.language || 'plaintext'}
                      initialValue={tabContents[activeTab] ?? ''}
                      onReady={h => (editorRef.current = h)}
                    />
                  ) : <div className="h-full flex items-center justify-center text-text-dim text-sm">Abra um arquivo pelo explorador.</div>}
                </div>
              </div>
            )}
            {view === 'browser' && <BrowserView />}
            {view === 'view3d' && <View3DView />}
            {view === 'studio' && <StudioView />}
            {view === 'models' && <ModelsView />}
            {view === 'audit' && <AuditView />}
            {view === 'settings' && <SettingsView />}
          </div>
          <Splitter orientation="h" onDrag={dy => setBottomH(h => clamp(h - dy, 120, 480))} />
          <div style={{ height: bottomH }} className="border-t border-border bg-bg-elev shrink-0 flex flex-col min-h-[120px] max-h-[480px]">
            <BottomPanel />
          </div>
        </main>
        <div style={{ width: agentsW }} className="hidden xl:flex flex-col border-l border-border shrink-0 min-w-[220px] max-w-[460px]">
          <AgentsPanel agents={status.agents} tasks={status.tasks} />
        </div>
        <Splitter orientation="v" onDrag={dx => setAgentsW(w => clamp(w - dx, 220, 460))} />
      </div>
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function Splitter({ orientation, onDrag }: { orientation: 'v' | 'h'; onDrag: (d: number) => void }) {
  const start = useRef<{ pos: number } | null>(null);
  return (
    <div
      className={orientation === 'v' ? 'w-1 cursor-col-resize hover:bg-purple/40 bg-transparent shrink-0 z-10' : 'h-1 cursor-row-resize hover:bg-purple/40 bg-transparent shrink-0 z-10'}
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