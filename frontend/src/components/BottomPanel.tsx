import { useEffect, useState, Suspense, lazy, useRef, useCallback } from 'react';
import { 
  Terminal as TermIcon, ScrollText, AlertCircle, GitBranch, RefreshCw, 
  X, Maximize2, Minimize2, Copy, Trash2, Search, Filter, Download,
  ChevronLeft, ChevronRight, PanelBottom, PanelBottomClose
} from 'lucide-react';
import { api } from '../api';

const TerminalView = lazy(() => import('./TerminalView'));

type Tab = 'terminal' | 'logs' | 'problems' | 'git';

interface BottomPanelProps {
  onClose?: () => void;
}

export default function BottomPanel({ onClose }: BottomPanelProps) {
  const [tab, setTab] = useState<Tab>('terminal');
  const [logsAutoScroll, setLogsAutoScroll] = useState(true);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const scrollLogsToBottom = useCallback(() => {
    if (logsAutoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logsAutoScroll]);

  const Loading = () => <div className="h-full flex items-center justify-center text-text-dim">Carregando...</div>;

  return (
    <div className="flex flex-col h-full w-full bg-bg-elevated">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 px-3 h-9 border-b border-border-default bg-bg-surface shrink-0">
        <div className="flex items-center gap-1">
          <button onClick={() => setTab('terminal')} className={`tab ${tab === 'terminal' ? 'active' : ''}`}><TermIcon size={13} /> Terminal</button>
          <button onClick={() => setTab('logs')} className={`tab ${tab === 'logs' ? 'active' : ''}`}><ScrollText size={13} /> Logs</button>
          <button onClick={() => setTab('problems')} className={`tab ${tab === 'problems' ? 'active' : ''}`}><AlertCircle size={13} /> Problemas</button>
          <button onClick={() => setTab('git')} className={`tab ${tab === 'git' ? 'active' : ''}`}><GitBranch size={13} /> Git</button>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          {tab === 'logs' && (
            <label className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer">
              <input type="checkbox" checked={logsAutoScroll} onChange={e => setLogsAutoScroll(e.target.checked)} className="w-3 h-3 accent-purple-500" />
              Auto-scroll
            </label>
          )}
          {tab === 'terminal' && (
            <button className="toolbar-btn" title="Limpar terminal"><Trash2 size={12} /></button>
          )}
          {tab === 'git' && (
            <button className="toolbar-btn" onClick={() => { /* refresh git */ }} title="Atualizar"><RefreshCw size={12} /></button>
          )}
          {onClose && (
            <button onClick={onClose} className="toolbar-btn" title="Fechar painel inferior"><PanelBottomClose size={12} /></button>
          )}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {tab === 'terminal' && <Suspense fallback={<Loading />}><TerminalView /></Suspense>}
        {tab === 'logs' && <LogsView ref={logsEndRef} autoScroll={logsAutoScroll} />}
        {tab === 'problems' && <ProblemsView />}
        {tab === 'git' && <GitView />}
      </div>
    </div>
  );
}

function LogsView({ autoScroll, ref }: { autoScroll: boolean; ref: React.RefObject<HTMLDivElement> }) {
  const [entries, setEntries] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => api<any>('/api/audit?limit=100').then(d => { setEntries(d.entries || []); setErr(''); }).catch(e => setErr(e.message));
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => { if (autoScroll) endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [entries, autoScroll]);

  const filtered = entries.filter(e => 
    JSON.stringify(e).toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border-default bg-bg-surface shrink-0">
        <Search size={13} className="text-text-dim" />
        <input 
          type="text" 
          value={filter} 
          onChange={e => setFilter(e.target.value)} 
          placeholder="Filtrar logs..." 
          className="input-sm flex-1 max-w-md"
        />
        <span className="text-[10px] text-text-muted">{filtered.length} de {entries.length}</span>
      </div>
      <div className="flex-1 overflow-auto p-2 font-mono text-[11px]" style={{ fontFamily: 'var(--font-mono)' }}>
        {err && <div className="text-error mb-2">Erro: {err}</div>}
        {filtered.length === 0 && !err && <div className="text-text-dim h-full flex-center">Sem eventos de auditoria.</div>}
        {filtered.map((e, i) => (
          <div key={i} className="flex gap-2 py-0.5 px-2 border-b border-border-default/30 hover:bg-bg-hover rounded-xs transition-colors">
            <span className="text-text-dim shrink-0 font-mono">{(e.timestamp || e.ts || '').slice(11, 19)}</span>
            <span className="text-purple-400 shrink-0 font-mono">[{e.type || e.event || e.action || 'log'}]</span>
            <span className="text-text-muted break-all flex-1">{e.message || e.summary || [e.agent, e.result].filter(Boolean).join(' · ') || JSON.stringify(e)}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}

function ProblemsView() {
  const [problems, setProblems] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');

  const check = () => {
    setLoading(true);
    api<any>('/api/git/status').then(d => {
      setProblems((d.files || []).map((f: any) => `${f.code} ${f.file}`));
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { check(); }, []);

  const filtered = problems.filter(p => p.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border-default bg-bg-surface shrink-0">
        <button onClick={check} disabled={loading} className="btn-secondary btn-sm flex-gap-1">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Verificar
        </button>
        <div className="flex-1" />
        <Search size={13} className="text-text-dim" />
        <input 
          type="text" 
          value={filter} 
          onChange={e => setFilter(e.target.value)} 
          placeholder="Filtrar problemas..." 
          className="input-sm max-w-xs"
        />
        <span className="text-[10px] text-text-muted">{filtered.length} problemas</span>
      </div>
      <div className="flex-1 overflow-auto p-2 text-[11px]">
        {filtered.length === 0 ? (
          <div className="text-text-dim h-full flex-center">Nenhum problema detectado.</div>
        ) : (
          filtered.map((p, i) => (
            <div key={i} className="flex items-center gap-2 py-1 px-2 border-b border-border-default/30 hover:bg-bg-hover rounded-xs transition-colors">
              <AlertCircle size={12} className="text-amber-400 flex-shrink-0" />
              <span className="text-text-muted font-mono break-all flex-1">{p}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function GitView() {
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api<any>('/api/git/status');
      setData(res);
    } catch (e: any) {
      setData({ error: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, []);

  const files = data?.files || [];
  const filtered = files.filter((f: any) => f.file.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border-default bg-bg-surface shrink-0">
        <button onClick={load} disabled={loading} className="btn-secondary btn-sm flex-gap-1">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
        <div className="flex-1" />
        {data && !data.error && (
          <div className="flex items-center gap-2 text-sm">
            <GitBranch size={12} className="text-purple-400" />
            <span className="text-text-primary">{data.branch}</span>
            <span className="text-text-dim">@{data.short}</span>
            {data.clean && <span className="badge badge-success">limpo</span>}
          </div>
        )}
        <Search size={13} className="text-text-dim" />
        <input 
          type="text" 
          value={filter} 
          onChange={e => setFilter(e.target.value)} 
          placeholder="Filtrar arquivos..." 
          className="input-sm max-w-xs"
        />
        <span className="text-[10px] text-text-muted">{filtered.length} de {files.length}</span>
      </div>
      <div className="flex-1 overflow-auto p-2 text-[11px] font-mono">
        {data?.error && <div className="text-error mb-2">{data.error}</div>}
        {data && !data.error && (
          <>
            <div className="flex items-center gap-2 mb-2 pb-2 border-b border-border-default">
              <GitBranch size={12} className="text-purple-400" />
              <span className="text-text-primary">{data.branch}</span>
              <span className="text-text-dim">@{data.short}</span>
              {data.clean && <span className="badge badge-success text-[9px]">limpo</span>}
            </div>
            {filtered.length === 0 ? (
              <div className="text-text-dim">Nenhuma alteração.</div>
            ) : (
              filtered.map((f: any, i: number) => (
                <div key={i} className="flex gap-2 py-1 px-2 border-b border-border-default/30 hover:bg-bg-hover rounded-xs transition-colors">
                  <span className="text-amber-400 shrink-0 w-6 font-mono text-[10px]">{f.code}</span>
                  <span className="text-text-muted break-all flex-1">{f.file}</span>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}