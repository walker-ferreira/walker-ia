import { useEffect, useRef, useState } from 'react';
import {
  Cpu, MemoryStick, CircuitBoard, Zap, Brain, Play, Pause, Square,
  Settings, GitBranch, ChevronDown, Layout, MessageSquare, Code, Users,
  BarChart3, Sparkles, Zap as ZapIcon, FolderTree, Monitor, Shield,
  Terminal, PanelLeft, Plus, RotateCcw
} from 'lucide-react';
import { api } from '../api';
import type { ResourcesData } from '../types';

type LayoutMode = 'chat' | 'dev' | 'multiagent' | 'dashboard' | 'creative' | 'execution';
type MenuId = 'project' | 'layout' | 'mode' | 'model' | 'autonomy' | null;

interface Props {
  version?: string;
  branch?: string;
  mode: string;
  model: string;
  onMode: (m: string) => void;
  onModel: (m: string) => void;
  onPause: () => void;
  onStop: () => void;
  onRun: () => void;
  onSettings: () => void;
  onView?: (v: any) => void;
  onResetLayout?: () => void;
  running: boolean;
  autonomy: string;
  project?: string;
  onProjectChange?: (p: string) => void;
  connected?: boolean | null;
  paused?: boolean;
  onResume?: () => void;
  onAutonomy?: (level: string) => void;
  layout: LayoutMode;
  onLayoutChange: (l: LayoutMode) => void;
  layoutMenuOpen: boolean;
  setLayoutMenuOpen: (v: boolean) => void;
  showExplorer: boolean;
  setShowExplorer: (v: boolean | ((prev: boolean) => boolean)) => void;
  showAgents: boolean;
  setShowAgents: (v: boolean | ((prev: boolean) => boolean)) => void;
  showBottom: boolean;
  setShowBottom: (v: boolean | ((prev: boolean) => boolean)) => void;
  collapsed: boolean;
  setCollapsed: (v: boolean | ((prev: boolean) => boolean)) => void;
}

const MODES = ['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'];

const LAYOUTS = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, desc: 'Conversa focada', shortcut: '1' },
  { id: 'dev', label: 'Desenvolvimento', icon: Code, desc: 'IDE + Terminal', shortcut: '2' },
  { id: 'multiagent', label: 'Multi-Agente', icon: Users, desc: 'Orquestração', shortcut: '3' },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3, desc: 'Métricas', shortcut: '4' },
  { id: 'creative', label: 'Criativo', icon: Sparkles, desc: '3D, Design', shortcut: '5' },
  { id: 'execution', label: 'Execução', icon: ZapIcon, desc: 'Plano e monitoramento', shortcut: '6' },
];

export default function Topbar({
  version, branch = 'N/D', mode, model, onMode, onModel, onPause, onStop, onRun, onSettings, onView, onResetLayout,
  running, autonomy, project, onProjectChange, connected, paused, onResume, onAutonomy,
  layout, onLayoutChange, layoutMenuOpen, setLayoutMenuOpen,
  showExplorer, setShowExplorer, showAgents, setShowAgents, showBottom, setShowBottom,
  collapsed, setCollapsed
}: Props) {
  const [snapshot, setSnapshot] = useState<ResourcesData['snapshot']>();
  const [models, setModels] = useState<{ id: string; label?: string; free?: boolean; available?: boolean }[]>([]);
  const [metricsError, setMetricsError] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuId>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setLayoutMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setLayoutMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [setLayoutMenuOpen]);

  useEffect(() => {
    let live = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const d = await api<ResourcesData>('/api/resources');
        if (live) { setSnapshot(d.snapshot); setMetricsError(false); }
      } catch {
        if (live) { setSnapshot(undefined); setMetricsError(true); }
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const timer = setInterval(tick, 5000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    let live = true;
    api<{ models: typeof models }>('/api/models')
      .then(d => { if (live) setModels(Array.isArray(d.models) ? d.models : []); })
      .catch(() => {});
    return () => { live = false; };
  }, [mode]);

  const pct = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? `${Math.round(n)}%` : 'N/D';
  const mb = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0 ? `${(n / 1024).toFixed(1)} GB` : 'N/D';
  const gpuLabel = snapshot?.gpu?.name && snapshot.gpu.name !== 'Unknown' ? snapshot.gpu.name : 'N/D';

  const visibleModels = models.filter(m => m.id && m.id !== 'auto' && (mode !== 'AUTOFREE' || m.free === true) && m.available !== false);

  const toggleMenu = (id: MenuId) => {
    setLayoutMenuOpen(false);
    setOpenMenu(prev => (prev === id ? null : id));
  };

  return (
    <header
      ref={headerRef}
      className="h-[var(--topbar-height)] min-h-[var(--topbar-height)] flex items-center gap-2.5 px-3 bg-bg-base/95 backdrop-blur-sm border-b border-border-default flex-shrink-0 z-30"
    >
      {/* Brand + Official Version */}
      <div className="flex items-center gap-2.5 flex-shrink-0">
        <div className="logo-tech flex-shrink-0" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
          </svg>
        </div>
        <div className="hidden sm:block leading-tight">
          <div className="flex items-center gap-1.5">
            <strong className="wordmark-walker">WALKER IA</strong>
            <span className="badge badge-purple text-[10px]">{version || 'V10.2'}</span>
          </div>
          <small className="text-[9px] text-text-muted tracking-wider uppercase block">
            Autonomous Intelligence Studio
          </small>
        </div>
      </div>

      {/* Project & Branch */}
      <div className="relative flex items-center gap-1.5 flex-shrink-0">
        <button
          onClick={() => toggleMenu('project')}
          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-surface border border-border-default rounded-lg text-xs text-text-secondary hover:border-purple-500/50 hover:text-white transition-all max-w-[200px]"
          title="Selecionar projeto / workspace"
        >
          <GitBranch size={13} className="text-purple-400 flex-shrink-0" />
          <span className="truncate font-medium">
            {project === 'walker-ferreira/SKY-HATCH-LEGENDS' ? 'SKY-HATCH-LEGENDS' : project || 'Projeto Padrão'}
          </span>
          <span className="text-[10px] text-text-dim font-mono hidden md:inline">({branch})</span>
          <ChevronDown size={12} className="text-text-dim flex-shrink-0" />
        </button>

        {openMenu === 'project' && (
          <div className="dropdown" style={{ minWidth: '230px' }}>
            <button className="dropdown-item" onClick={() => { onProjectChange?.('walker-ferreira/SKY-HATCH-LEGENDS'); setOpenMenu(null); }}>
              <Monitor size={13} className="text-purple-400" /> SKY-HATCH-LEGENDS
            </button>
            <button className="dropdown-item" onClick={() => { onProjectChange?.('default'); setOpenMenu(null); }}>
              <FolderTree size={13} className="text-text-muted" /> Projeto Padrão
            </button>
            <div className="dropdown-divider" />
            <button className="dropdown-item" onClick={() => { onView?.('projects'); setOpenMenu(null); }}>
              <Plus size={13} /> Gerenciar Projetos
            </button>
          </div>
        )}
      </div>

      {/* Real Hardware Metrics (N/D when unavailable) */}
      <div
        className="hidden xl:flex items-center gap-3 px-2.5 py-1 bg-bg-surface/70 border border-border-default rounded-lg flex-shrink-0 text-[11px]"
        title={metricsError ? 'Métricas indisponíveis no momento' : `GPU: ${gpuLabel}`}
      >
        <span className="flex items-center gap-1">
          <Cpu size={11} className="text-info" /> <span className="text-text-muted">CPU</span> <b className="text-text-primary font-mono">{pct(snapshot?.cpu?.loadPct)}</b>
        </span>
        <span className="text-border-strong">|</span>
        <span className="flex items-center gap-1">
          <MemoryStick size={11} className="text-warning" /> <span className="text-text-muted">RAM</span> <b className="text-text-primary font-mono">{pct(snapshot?.ram?.usedPct)}</b>
        </span>
        <span className="text-border-strong">|</span>
        <span className="flex items-center gap-1" title={gpuLabel}>
          <CircuitBoard size={11} className="text-purple-400" /> <span className="text-text-muted">VRAM</span> <b className="text-text-primary font-mono">{mb(snapshot?.vram?.vramMB ?? snapshot?.gpu?.vramMB)}</b>
        </span>
      </div>

      <div className="flex-1 min-w-0" />

      {/* Layout & Panel Toggles */}
      <div className="relative flex items-center gap-1 flex-shrink-0">
        <button
          onClick={() => { setOpenMenu(null); setLayoutMenuOpen(!layoutMenuOpen); }}
          className={`toolbar-btn relative ${layoutMenuOpen ? 'active' : ''}`}
          title={`Layout: ${LAYOUTS.find(l => l.id === layout)?.label || layout}`}
        >
          <Layout size={15} />
        </button>

        {layoutMenuOpen && (
          <div className="dropdown" style={{ minWidth: '270px', right: 0, left: 'auto' }}>
            {LAYOUTS.map(l => (
              <button
                key={l.id}
                className={`dropdown-item flex items-center gap-2 ${layout === l.id ? 'bg-purple-600/20' : ''}`}
                onClick={() => { onLayoutChange(l.id as LayoutMode); setLayoutMenuOpen(false); }}
              >
                <div className={`w-7 h-7 rounded-md flex items-center justify-center ${layout === l.id ? 'bg-purple-600/30 text-purple-300' : 'bg-bg-surface text-text-secondary'}`}>
                  <l.icon size={14} />
                </div>
                <div className="flex-1 text-left">
                  <div className="font-medium text-xs text-text-primary">{l.label}</div>
                  <div className="text-[10px] text-text-dim">{l.desc}</div>
                </div>
                <kbd className="px-1.5 py-0.5 bg-bg-base border border-border-default rounded text-[10px] text-text-dim font-mono">{l.shortcut}</kbd>
              </button>
            ))}
            {onResetLayout && (
              <>
                <div className="dropdown-divider" />
                <button className="dropdown-item text-xs" onClick={() => { onResetLayout(); setLayoutMenuOpen(false); }}>
                  <RotateCcw size={13} /> Restaurar Layout Padrão
                </button>
              </>
            )}
          </div>
        )}

        <button onClick={() => setShowExplorer(v => !v)} className={`toolbar-btn ${showExplorer ? 'active' : ''}`} title="Alternar explorador (E)" aria-pressed={showExplorer}><FolderTree size={14} /></button>
        <button onClick={() => setShowAgents(v => !v)} className={`toolbar-btn ${showAgents ? 'active' : ''}`} title="Alternar agentes (A)" aria-pressed={showAgents}><Users size={14} /></button>
        <button onClick={() => setShowBottom(v => !v)} className={`toolbar-btn ${showBottom ? 'active' : ''}`} title="Alternar terminal (T)" aria-pressed={showBottom}><Terminal size={14} /></button>
        <button onClick={() => setCollapsed(v => !v)} className={`toolbar-btn ${collapsed ? 'active' : ''}`} title="Recolher/Expandir sidebar (B)" aria-pressed={collapsed}><PanelLeft size={14} /></button>
      </div>

      {/* Mode, Model, Autonomy */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <div className="relative">
          <button
            onClick={() => toggleMenu('mode')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-surface border border-border-default rounded-lg text-xs text-text-secondary hover:border-purple-500/50 hover:text-white transition-all"
            style={{ borderRadius: 'var(--radius-md)' }}
          >
            <Zap size={13} className="text-amber-400 flex-shrink-0" />
            <span className="truncate font-medium">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
            <ChevronDown size={11} className="text-text-dim flex-shrink-0" />
          </button>
          {openMenu === 'mode' && (
            <div className="dropdown" style={{ minWidth: '175px', right: 0, left: 'auto' }}>
              {MODES.map(m => (
                <button key={m} className={`dropdown-item ${mode === m ? 'bg-purple-600/20' : ''}`} onClick={() => { onMode(m); setOpenMenu(null); }}>
                  <span className="flex-1 text-left text-xs">{m === 'AUTOFREE' ? 'AUTO FREE' : m}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative hidden md:block">
          <button
            onClick={() => toggleMenu('model')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-surface border border-border-default rounded-lg text-xs text-text-secondary hover:border-purple-500/50 hover:text-white transition-all max-w-[170px]"
            style={{ borderRadius: 'var(--radius-md)' }}
          >
            <Brain size={13} className="text-purple-400 flex-shrink-0" />
            <span className="truncate flex-1">{model === 'auto' ? 'Automático' : model}</span>
            <ChevronDown size={11} className="text-text-dim flex-shrink-0" />
          </button>
          {openMenu === 'model' && (
            <div className="dropdown" style={{ minWidth: '220px', right: 0, left: 'auto' }}>
              <button className="dropdown-item" onClick={() => { onModel('auto'); setOpenMenu(null); }}>
                <Brain size={13} className="text-purple-400" /> Automático
              </button>
              <div className="dropdown-divider" />
              {visibleModels.map(m => (
                <button key={m.id} className="dropdown-item" onClick={() => { onModel(m.id); setOpenMenu(null); }}>
                  <span className={`badge ${m.free ? 'badge-success' : 'badge-info'}`}>{m.free ? 'Free' : 'Paid'}</span>
                  <span className="flex-1 text-left ml-2 truncate">{m.label || m.id}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative hidden lg:block">
          <button
            onClick={() => toggleMenu('autonomy')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-surface border border-border-default rounded-lg text-xs text-text-secondary hover:border-purple-500/50 hover:text-white transition-all"
            style={{ borderRadius: 'var(--radius-md)' }}
          >
            <Shield size={13} className="text-info flex-shrink-0" />
            <span className="truncate font-medium capitalize">{autonomy || 'balanced'}</span>
            <ChevronDown size={11} className="text-text-dim flex-shrink-0" />
          </button>
          {openMenu === 'autonomy' && (
            <div className="dropdown" style={{ minWidth: '150px', right: 0, left: 'auto' }}>
              {['restricted', 'balanced', 'high'].map(a => (
                <button key={a} className={`dropdown-item ${autonomy === a ? 'bg-purple-600/20' : ''}`} onClick={() => { onAutonomy?.(a); setOpenMenu(null); }}>
                  <span className="flex-1 text-left capitalize text-xs">{a}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Run / Pause / Stop */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {running ? (
          <>
            <button onClick={paused ? onResume : onPause} className="btn-secondary btn-sm" title={paused ? 'Retomar' : 'Pausar'}>
              {paused ? <Play size={13} /> : <Pause size={13} />}
              <span className="hidden sm:inline">{paused ? 'Retomar' : 'Pausar'}</span>
            </button>
            <button onClick={onStop} className="btn-danger btn-sm" title="Cancelar execução">
              <Square size={13} />
              <span className="hidden sm:inline">Parar</span>
            </button>
          </>
        ) : (
          <button onClick={onRun} className="btn-primary btn-sm px-3 py-1.5 text-xs">
            <Play size={13} /> <span>Executar</span>
          </button>
        )}
      </div>

      <button onClick={onSettings} className="toolbar-btn" title="Configurações"><Settings size={15} /></button>

      <span
        className={`connection-dot ${connected === true ? 'connected' : connected === false ? 'disconnected' : 'idle'}`}
        title={connected === true ? 'Backend conectado' : connected === false ? 'Backend desconectado' : 'Conectando...'}
      />
    </header>
  );
}