import { useEffect, useState, Suspense, lazy, useRef, useCallback } from 'react';
import {
  Terminal as TermIcon, ScrollText, AlertCircle, GitBranch, RefreshCw,
  Trash2, Search, PanelBottomClose, FlaskConical, Activity, CheckCircle2, XCircle
} from 'lucide-react';
import { api } from '../api';

const TerminalView = lazy(() => import('./TerminalView'));

type Tab = 'terminal' | 'logs' | 'problems' | 'git' | 'tests' | 'diagnostics';

interface BottomPanelProps {
  onClose?: () => void;
  project?: string;
}

export default function BottomPanel({ onClose, project = 'default' }: BottomPanelProps) {
  const [tab, setTab] = useState<Tab>('terminal');
  const [logsAutoScroll, setLogsAutoScroll] = useState(true);
  const [termNonce, setTermNonce] = useState(0);
  const [gitNonce, setGitNonce] = useState(0);
  const [diagNonce, setDiagNonce] = useState(0);

  const Loading = () => <div className="h-full flex items-center justify-center text-text-dim">Carregando...</div>;

  return (
    <div className="flex flex-col h-full w-full bg-bg-elevated">
      {/* Tab Bar */}
      <div className="flex items-center gap-1 px-3 h-9 border-b border-border-default bg-bg-surface shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin">
          <button onClick={() => setTab('terminal')} className={`tab ${tab === 'terminal' ? 'active' : ''}`}><TermIcon size={13} /> Terminal</button>
          <button onClick={() => setTab('logs')} className={`tab ${tab === 'logs' ? 'active' : ''}`}><ScrollText size={13} /> Logs</button>
          <button onClick={() => setTab('problems')} className={`tab ${tab === 'problems' ? 'active' : ''}`}><AlertCircle size={13} /> Problemas</button>
          <button onClick={() => setTab('git')} className={`tab ${tab === 'git' ? 'active' : ''}`}><GitBranch size={13} /> Git</button>
          <button onClick={() => setTab('tests')} className={`tab ${tab === 'tests' ? 'active' : ''}`}><FlaskConical size={13} /> Testes</button>
          <button onClick={() => setTab('diagnostics')} className={`tab ${tab === 'diagnostics' ? 'active' : ''}`}><Activity size={13} /> Diagnósticos</button>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1 shrink-0">
          {tab === 'logs' && (
            <label className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer mr-1">
              <input type="checkbox" checked={logsAutoScroll} onChange={e => setLogsAutoScroll(e.target.checked)} className="w-3 h-3 accent-purple-500" />
              Auto-scroll
            </label>
          )}
          {tab === 'terminal' && (
            <button onClick={() => setTermNonce(n => n + 1)} className="toolbar-btn" title="Reiniciar / limpar terminal"><Trash2 size={12} /></button>
          )}
          {tab === 'git' && (
            <button onClick={() => setGitNonce(n => n + 1)} className="toolbar-btn" title="Atualizar Git"><RefreshCw size={12} /></button>
          )}
          {tab === 'diagnostics' && (
            <button onClick={() => setDiagNonce(n => n + 1)} className="toolbar-btn" title="Atualizar diagnósticos"><RefreshCw size={12} /></button>
          )}
          {onClose && (
            <button onClick={onClose} className="toolbar-btn" title="Fechar painel inferior"><PanelBottomClose size={12} /></button>
          )}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {tab === 'terminal' && <Suspense fallback={<Loading />}><TerminalView key={termNonce} /></Suspense>}
        {tab === 'logs' && <LogsView autoScroll={logsAutoScroll} />}
        {tab === 'problems' && <ProblemsView />}
        {tab === 'git' && <GitView refreshNonce={gitNonce} />}
        {tab === 'tests' && <TestsView project={project} />}
        {tab === 'diagnostics' && <DiagnosticsTabView refreshNonce={diagNonce} />}
      </div>
    </div>
  );
}

function LogsView({ autoScroll }: { autoScroll: boolean }) {
  const [entries, setEntries] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      try {
        const d = await api<any>('/api/audit?limit=100');
        if (alive) { setEntries(d.entries || []); setErr(''); }
      } catch (e: any) {
        if (alive) setErr(e.message || 'Falha ao carregar logs');
      } finally {
        pending = false;
      }
    };
    void load();
    const id = setInterval(load, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  useEffect(() => {
    if (autoScroll) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries, autoScroll]);

  const filtered = entries.filter(e =>
    !filter || JSON.stringify(e).toLowerCase().includes(filter.toLowerCase())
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

  const check = useCallback(() => {
    setLoading(true);
    api<any>('/api/git/status').then(d => {
      setProblems((d.files || []).map((f: any) => `${f.code} ${f.file}`));
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  useEffect(() => { check(); }, [check]);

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
          placeholder="Filtrar arquivos alterados..."
          className="input-sm max-w-xs"
        />
        <span className="text-[10px] text-text-muted">{filtered.length} itens</span>
      </div>
      <div className="flex-1 overflow-auto p-2 text-[11px]">
        {filtered.length === 0 ? (
          <div className="text-text-dim h-full flex-center">Nenhuma pendência detectada.</div>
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

function GitView({ refreshNonce }: { refreshNonce: number }) {
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<any>('/api/git/status');
      setData(res);
    } catch (e: any) {
      setData({ error: e.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load, refreshNonce]);

  const files = data?.files || [];
  const filtered = files.filter((f: any) => f.file.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border-default bg-bg-surface shrink-0">
        <button onClick={() => void load()} disabled={loading} className="btn-secondary btn-sm flex-gap-1">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Atualizar
        </button>
        <div className="flex-1" />
        {data && !data.error && (
          <div className="flex items-center gap-2 text-xs">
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
          filtered.length === 0 ? (
            <div className="text-text-dim h-full flex-center">Nenhuma alteração pendente.</div>
          ) : (
            filtered.map((f: any, i: number) => (
              <div key={i} className="flex gap-2 py-1 px-2 border-b border-border-default/30 hover:bg-bg-hover rounded-xs transition-colors">
                <span className="text-amber-400 shrink-0 w-6 font-mono text-[10px]">{f.code}</span>
                <span className="text-text-muted break-all flex-1">{f.file}</span>
              </div>
            ))
          )
        )}
      </div>
    </div>
  );
}

function TestsView({ project }: { project: string }) {
  const [providers, setProviders] = useState<any[]>([]);
  const [testing, setTesting] = useState(false);
  const [gameValidation, setGameValidation] = useState<any>(null);

  const runProviderTest = async () => {
    setTesting(true);
    try {
      const res = await api<any>('/api/providers/test', { method: 'POST', body: JSON.stringify({}) });
      setProviders(Array.isArray(res?.results) ? res.results : res?.providers ? Object.entries(res.providers) : []);
    } catch (e: any) {
      setProviders([{ name: 'Erro', ok: false, error: e.message }]);
    } finally {
      setTesting(false);
    }
  };

  const runGameValidate = async () => {
    setTesting(true);
    try {
      const res = await api<any>('/api/game/validate', { method: 'POST', body: JSON.stringify({ project }) });
      setGameValidation(res);
    } catch (e: any) {
      setGameValidation({ ok: false, error: e.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border-default bg-bg-surface shrink-0">
        <button onClick={() => void runProviderTest()} disabled={testing} className="btn-secondary btn-sm flex-gap-1">
          <FlaskConical size={12} /> Testar Provedores IA
        </button>
        <button onClick={() => void runGameValidate()} disabled={testing} className="btn-secondary btn-sm flex-gap-1">
          <CheckCircle2 size={12} /> Validar Projeto
        </button>
        {testing && <span className="text-[11px] text-purple-300">Executando verificação...</span>}
      </div>
      <div className="flex-1 overflow-auto p-3 text-xs space-y-2">
        {providers.length === 0 && !gameValidation && (
          <div className="text-text-dim h-full flex-center">
            Clique em um dos botões acima para executar verificações reais no backend.
          </div>
        )}
        {gameValidation && (
          <div className="p-2.5 rounded-lg bg-bg-surface border border-border-default">
            <div className="font-semibold text-text-primary mb-1">Validação do Projeto ({project})</div>
            <pre className="text-[11px] text-text-muted whitespace-pre-wrap font-mono">{JSON.stringify(gameValidation, null, 2)}</pre>
          </div>
        )}
        {providers.map((p: any, i: number) => (
          <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-bg-surface border border-border-default">
            {p.ok || p.available ? <CheckCircle2 size={14} className="text-success" /> : <XCircle size={14} className="text-error" />}
            <span className="font-medium text-text-primary">{p.name || p.id || `Provedor ${i + 1}`}</span>
            <span className="text-text-muted text-[11px] ml-auto truncate max-w-md">{p.error || p.status || (p.ok ? 'OK' : 'Indisponível')}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DiagnosticsTabView({ refreshNonce }: { refreshNonce: number }) {
  const [report, setReport] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const targets = {
      status: '/api/status',
      hardware: '/api/hardware',
      multimodal: '/api/multimodal/status',
      studio: '/api/studio/capabilities',
    };
    const results = await Promise.allSettled(
      Object.entries(targets).map(async ([k, url]) => [k, await api<any>(url)] as const)
    );
    const next: Record<string, any> = {};
    results.forEach((r, idx) => {
      const key = Object.keys(targets)[idx];
      next[key] = r.status === 'fulfilled' ? { ok: true, data: r.value[1] } : { ok: false, error: r.reason?.message || 'Indisponível' };
    });
    setReport(next);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load, refreshNonce]);

  return (
    <div className="h-full w-full overflow-auto p-3 space-y-2 text-xs">
      {loading && <div className="text-text-dim">Coletando diagnóstico do sistema...</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {Object.entries(report).map(([k, v]) => (
          <div key={k} className="p-2.5 rounded-lg bg-bg-surface border border-border-default">
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold uppercase text-[11px] text-purple-300">{k}</span>
              <span className={`badge ${v.ok ? 'badge-success' : 'badge-error'}`}>{v.ok ? 'OK' : 'Falha'}</span>
            </div>
            <pre className="text-[10px] text-text-muted font-mono whitespace-pre-wrap max-h-28 overflow-auto">
              {v.ok ? JSON.stringify(v.data, null, 2).slice(0, 600) : v.error}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}