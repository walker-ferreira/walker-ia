import { useEffect, useState, Suspense, lazy } from 'react';
import { Terminal as TermIcon, ScrollText, AlertCircle, GitBranch, RefreshCw } from 'lucide-react';
import { api } from '../api';

const TerminalView = lazy(() => import('./TerminalView'));

type Tab = 'terminal' | 'logs' | 'problems' | 'git';

export default function BottomPanel() {
  const [tab, setTab] = useState<Tab>('terminal');
  const Loading = () => <div className="h-full flex items-center justify-center text-text-dim">Carregando...</div>;
  return (
    <div className="flex flex-col h-full bg-bg-elev">
      <div className="flex items-center gap-0.5 px-2 h-8 border-b border-border text-[11px] text-text-muted shrink-0">
        <TabBtn id="terminal" tab={tab} set={setTab} icon={<TermIcon size={12} />} label="Terminal" />
        <TabBtn id="logs" tab={tab} set={setTab} icon={<ScrollText size={12} />} label="Logs" />
        <TabBtn id="problems" tab={tab} set={setTab} icon={<AlertCircle size={12} />} label="Problemas" />
        <TabBtn id="git" tab={tab} set={setTab} icon={<GitBranch size={12} />} label="Git" />
      </div>
      <div className="flex-1 min-h-0">
        {tab === 'terminal' && <Suspense fallback={<Loading />}><TerminalView /></Suspense>}
        {tab === 'logs' && <LogsView />}
        {tab === 'problems' && <ProblemsView />}
        {tab === 'git' && <GitView />}
      </div>
    </div>
  );
}

function TabBtn({ id, tab, set, icon, label }: { id: Tab; tab: Tab; set: (t: Tab) => void; icon: React.ReactNode; label: string }) {
  return (
    <button onClick={() => set(id)} className={`flex items-center gap-1 px-2 py-1 rounded-sm ${tab === id ? 'text-text border-b-2 border-purple' : 'hover:text-text'}`}>
      {icon}<span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function LogsView() {
  const [entries, setEntries] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const load = () => api<any>('/api/audit?limit=30').then(d => { setEntries(d.entries || []); setErr(''); }).catch(e => setErr(e.message));
  useEffect(() => { load(); const id = setInterval(load, 6000); return () => clearInterval(id); }, []);
  return (
    <div className="h-full overflow-auto p-2 font-mono text-[11px]">
      {err && <div className="text-rose">Erro: {err}</div>}
      {entries.length === 0 && !err && <div className="text-text-dim">Sem eventos de auditoria.</div>}
      {entries.map((e, i) => (
        <div key={i} className="flex gap-2 py-0.5 border-b border-border/30">
          <span className="text-text-dim shrink-0">{(e.timestamp || e.ts || '').slice(11, 19)}</span>
          <span className="text-purple shrink-0">[{e.type || e.event || e.action || 'log'}]</span>
          <span className="text-text-muted break-all">{e.message || e.summary || [e.agent, e.result].filter(Boolean).join(' · ') || JSON.stringify(e)}</span>
        </div>
      ))}
    </div>
  );
}

function ProblemsView() {
  const [problems, setProblems] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const check = () => {
    setLoading(true);
    // Problemas = arquivos modificados não commitados (proxy simples e real)
    api<any>('/api/git/status').then(d => {
      setProblems((d.files || []).map((f: any) => `${f.code} ${f.file}`));
      setLoading(false);
    }).catch(() => setLoading(false));
  };
  useEffect(() => { check(); }, []);
  return (
    <div className="h-full overflow-auto p-2 text-[11px]">
      <button onClick={check} className="flex items-center gap-1 text-purple mb-2"><RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Verificar</button>
      {problems.length === 0 ? <div className="text-text-dim">Nenhum problema detectado.</div> :
        problems.map((p, i) => <div key={i} className="flex items-center gap-2 py-0.5"><AlertCircle size={12} className="text-amber" /><span className="text-text-muted font-mono">{p}</span></div>)}
    </div>
  );
}

function GitView() {
  const [data, setData] = useState<any>(null);
  const load = () => api<any>('/api/git/status').then(setData).catch(e => setData({ error: e.message }));
  useEffect(() => { load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, []);
  return (
    <div className="h-full overflow-auto p-2 text-[11px] font-mono">
      <button onClick={load} className="flex items-center gap-1 text-purple mb-2"><RefreshCw size={12} /> Atualizar</button>
      {data?.error && <div className="text-rose">{data.error}</div>}
      {data && !data.error && (
        <>
          <div className="flex items-center gap-2 mb-1"><GitBranch size={12} className="text-purple" /><span className="text-text">{data.branch}</span><span className="text-text-dim">@{data.short}</span>{data.clean && <span className="text-emerald">limpo</span>}</div>
          {(data.files || []).map((f: any, i: number) => (
            <div key={i} className="flex gap-2 py-0.5"><span className="text-amber shrink-0 w-6">{f.code}</span><span className="text-text-muted break-all">{f.file}</span></div>
          ))}
        </>
      )}
    </div>
  );
}