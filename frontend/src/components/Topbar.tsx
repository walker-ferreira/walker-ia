import { useEffect, useState } from 'react';
import { 
  Cpu, MemoryStick, CircuitBoard, Zap, Brain, Play, Pause, Square, 
  Settings, RotateCcw, GitBranch, ChevronDown, Menu, Layout, 
  MessageSquare, Code, Users, BarChart3, Sparkles, Zap as ZapIcon,
  FolderTree, Monitor, Globe, Layers, Shield, Bug, FlaskConical as TestTube, Wrench,
  Network, Server, Terminal, PanelLeft, Plus
} from 'lucide-react';
import { api } from '../api';
import type { ResourcesData } from '../types';

type LayoutMode = 'chat' | 'dev' | 'multiagent' | 'dashboard' | 'creative' | 'execution';

interface Props {
  mode: string;
  model: string;
  onMode: (m: string) => void;
  onModel: (m: string) => void;
  onPause: () => void;
  onStop: () => void;
  onRun: () => void;
  onSettings: () => void;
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
  mode, model, onMode, onModel, onPause, onStop, onRun, onSettings,
  running, autonomy, project, onProjectChange, connected, paused, onResume, onAutonomy,
  layout, onLayoutChange, layoutMenuOpen, setLayoutMenuOpen,
  showExplorer, setShowExplorer, showAgents, setShowAgents, showBottom, setShowBottom,
  collapsed, setCollapsed
}: Props) {
  const [snapshot, setSnapshot] = useState<ResourcesData['snapshot']>();
  const [models, setModels] = useState<{id: string; label?: string; free?: boolean; available?: boolean}[]>([]);
  const [metricsError, setMetricsError] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [autonomyMenuOpen, setAutonomyMenuOpen] = useState(false);

  useEffect(() => {
    let live = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const d = await api<ResourcesData>('/api/resources');
        if (live) { setSnapshot(d.snapshot); setMetricsError(false); }
      } catch { if (live) { setSnapshot(undefined); setMetricsError(true); } }
      finally { inFlight = false; }
    };
    void tick();
    const timer = setInterval(tick, 5000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    let live = true;
    api<{models: typeof models}>('/api/models').then(d => { if (live) setModels(Array.isArray(d.models) ? d.models : []); }).catch(() => {});
    return () => { live = false; };
  }, [mode]);

  const pct = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? Math.round(n) + '%' : '—';
  const mb = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? (n / 1024).toFixed(1) + ' GB' : '—';

  const visibleModels = models.filter(m => m.id && m.id !== 'auto' && (mode !== 'AUTOFREE' || m.free === true) && m.available !== false);

  const handleModeSelect = (m: string) => {
    onMode(m);
    setModeMenuOpen(false);
  };

  const handleModelSelect = (m: string) => {
    onModel(m);
    setModelMenuOpen(false);
  };

  const handleAutonomySelect = (a: string) => {
    onAutonomy?.(a);
    setAutonomyMenuOpen(false);
  };

  const handleLayoutSelect = (l: LayoutMode) => {
    onLayoutChange(l);
    setLayoutMenuOpen(false);
  };

  const handleProjectSelect = (p: string) => {
    onProjectChange?.(p);
    setProjectMenuOpen(false);
  };

  return (
    <header className="h-[48px] min-h-[48px] flex items-center gap-3 px-4 bg-bg-elevated/80 backdrop-blur-sm border-b border-border-default flex-shrink-0 z-20" style={{ background: 'linear-gradient(180deg, var(--bg-elevated), var(--bg-surface))' }}>
      {/* Brand */}
      <div className="flex items-center gap-3 flex-shrink-0" style={{ minWidth: '200px' }}>
        <div className="w-9 h-9 rounded-xl flex-center text-white font-black text-lg" style={{ 
          background: 'linear-gradient(155deg, #b56cff, #6c21d8 70%, #45139e)', 
          border: '1px solid #a778ee',
          boxShadow: '0 0 16px rgba(141, 63, 240, 0.25)'
        }}>W</div>
        <div className="hidden sm:block">
          <strong className="wordmark-walker block">WALKER IA</strong>
          <small className="text-[9px] text-text-muted tracking-wider uppercase block">Autonomous Intelligence Studio</small>
        </div>
      </div>

      {/* Project Selector */}
      <div className="flex items-center gap-2 flex-shrink-0" style={{ minWidth: '180px' }}>
        <button
          onClick={() => setProjectMenuOpen(!projectMenuOpen)}
          className="flex items-center gap-2 px-3 py-1.5 bg-bg-surface border border-border-default rounded-lg text-sm text-text-secondary hover:border-purple-500/50 hover:text-white transition-all min-w-0 flex-1"
          style={{ maxWidth: '220px' }}
        >
          <GitBranch size={13} className="text-purple-400 flex-shrink-0" />
          <span className="truncate flex-1">{project === 'walker-ferreira/SKY-HATCH-LEGENDS' ? 'SKY-HATCH-LEGENDS' : 'Projeto Padrão'}</span>
          <ChevronDown size={12} className="text-text-dim flex-shrink-0" />
        </button>
        
        {projectMenuOpen && (
          <div className="dropdown" style={{ minWidth: '220px' }}>
            <button className="dropdown-item" onClick={() => handleProjectSelect('walker-ferreira/SKY-HATCH-LEGENDS')}>
              <Monitor size={13} className="text-purple-400" /> SKY-HATCH-LEGENDS
            </button>
            <button className="dropdown-item" onClick={() => handleProjectSelect('default')}>
              <FolderTree size={13} className="text-text-muted" /> Projeto Padrão
            </button>
            <div className="dropdown-divider" />
            <button className="dropdown-item" onClick={() => setView('projects')}>
              <Plus size={13} /> Gerenciar Projetos
            </button>
          </div>
        )}
      </div>

      {/* System Metrics */}
      <div className="hidden lg:flex items-center gap-4 px-3 py-1.5 bg-bg-surface/50 border border-border-default rounded-lg flex-shrink-0" title={metricsError ? 'Métricas temporariamente indisponíveis' : 'Recursos do sistema'}>
        <span className="flex-gap-2 text-xs">
          <Cpu size={11} className="text-info" /> <span className="text-text-muted">CPU</span> <b className="text-text-primary">{pct(snapshot?.cpu?.loadPct)}</b>
        </span>
        <div className="divider-v h-4" />
        <span className="flex-gap-2 text-xs">
          <MemoryStick size={11} className="text-warning" /> <span className="text-text-muted">RAM</span> <b className="text-text-primary">{pct(snapshot?.ram?.usedPct)}</b>
        </span>
        <div className="divider-v h-4" />
        <span className="flex-gap-2 text-xs">
          <CircuitBoard size={11} className="text-purple-400" /> <span className="text-text-muted">VRAM</span> <b className="text-text-primary">{mb(snapshot?.vram?.vramMB ?? snapshot?.gpu?.vramMB)}</b>
        </span>
      </div>

      <div className="flex-1 min-w-0" />

      {/* Layout Switcher */}
      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          onClick={() => setLayoutMenuOpen(!layoutMenuOpen)}
          className="toolbar-btn relative"
          title={`Layout: ${LAYOUTS.find(l => l.id === layout)?.label || layout}`}
        >
          <Layout size={16} />
          {layoutMenuOpen && <span className="absolute -top-2 -right-2 w-2 h-2 bg-purple-500 rounded-full" />}
        </button>
        
        {layoutMenuOpen && (
          <div className="dropdown" style={{ minWidth: '280px', right: 0, left: 'auto' }}>
            {LAYOUTS.map(l => (
              <button key={l.id} className={`dropdown-item flex-gap-2 ${layout === l.id ? 'bg-purple-600/15' : ''}`} onClick={() => handleLayoutSelect(l.id as LayoutMode)}>
                <div className={`w-8 h-8 rounded-lg flex-center ${layout === l.id ? 'bg-purple-600/30' : 'bg-bg-surface'} text-white`}>
                  <l.icon size={14} />
                </div>
                <div className="flex-1 text-left">
                  <div className="font-medium text-sm">{l.label}</div>
                  <div className="text-[10px] text-text-dim">{l.desc}</div>
                </div>
                <kbd className="px-1.5 py-0.5 bg-bg-base border border-border-default rounded text-[10px] text-text-dim font-mono">{l.shortcut}</kbd>
              </button>
            ))}
          </div>
        )}

        {/* Panel Toggles */}
        <button onClick={() => setShowExplorer((v: boolean) => !v)} className={`toolbar-btn ${showExplorer ? 'active' : ''}`} title="Alternar explorador (E)" aria-pressed={showExplorer}><FolderTree size={14} /></button>
        <button onClick={() => setShowAgents((v: boolean) => !v)} className={`toolbar-btn ${showAgents ? 'active' : ''}`} title="Alternar agentes (A)" aria-pressed={showAgents}><Users size={14} /></button>
        <button onClick={() => setShowBottom((v: boolean) => !v)} className={`toolbar-btn ${showBottom ? 'active' : ''}`} title="Alternar terminal (T)" aria-pressed={showBottom}><Terminal size={14} /></button>
        <button onClick={() => setCollapsed((v: boolean) => !v)} className={`toolbar-btn ${collapsed ? 'active' : ''}`} title="Recolher/Expandir sidebar (B)" aria-pressed={collapsed}><PanelLeft size={14} /></button>
      </div>

      {/* Mode, Model, Autonomy */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Mode */}
        <div className="relative">
          <button
            onClick={() => setModeMenuOpen(!modeMenuOpen)}
            className="flex items-center gap-2 px-3 py-1.5 bg-bg-surface border border-border-default rounded-lg text-sm text-text-secondary hover:border-purple-500/50 hover:text-white transition-all min-w-0"
            style={{ minWidth: '120px' }}
          >
            <Zap size={13} className="text-amber-400 flex-shrink-0" />
            <span className="truncate font-medium">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
            <ChevronDown size={12} className="text-text-dim flex-shrink-0" />
          </button>
          {modeMenuOpen && (
            <div className="dropdown" style={{ minWidth: '180px' }}>
              {MODES.map(m => (
                <button key={m} className={`dropdown-item ${mode === m ? 'bg-purple-600/15' : ''}`} onClick={() => handleModeSelect(m)}>
                  <span className={`badge ${mode === m ? 'badge-purple' : 'badge-neutral'}`}>{m === 'AUTOFREE' ? 'AUTO FREE' : m}</span>
                  <span className="flex-1 text-left ml-2">{m}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Model */}
        <div className="relative hidden md:block">
          <button
            onClick={() => setModelMenuOpen(!modelMenuOpen)}
            className="flex items-center gap-2 px-3 py-1.5 bg-bg-surface border border-border-default rounded-lg text-sm text-text-secondary hover:border-purple-500/50 hover:text-white transition-all min-w-0"
            style={{ minWidth: '140px', maxWidth: '200px' }}
          >
            <Brain size={13} className="text-purple-400 flex-shrink-0" />
            <span className="truncate flex-1">{model === 'auto' ? 'Automático' : model}</span>
            <ChevronDown size={12} className="text-text-dim flex-shrink-0" />
          </button>
          {modelMenuOpen && (
            <div className="dropdown" style={{ minWidth: '220px', right: 0, left: 'auto' }}>
              <button className="dropdown-item" onClick={() => handleModelSelect('auto')}>
                <Brain size={13} className="text-purple-400" /> Automático
              </button>
              <div className="dropdown-divider" />
              {visibleModels.map(m => (
                <button key={m.id} className="dropdown-item" onClick={() => handleModelSelect(m.id)}>
                  <span className={`badge ${m.free ? 'badge-success' : 'badge-info'}`}>{m.free ? 'Free' : 'Paid'}</span>
                  <span className="flex-1 text-left ml-2">{m.label || m.id}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Autonomy */}
        <div className="relative hidden lg:block">
          <button
            onClick={() => setAutonomyMenuOpen(!autonomyMenuOpen)}
            className="flex items-center gap-2 px-3 py-1.5 bg-bg-surface border border-border-default rounded-lg text-sm text-text-secondary hover:border-purple-500/50 hover:text-white transition-all min-w-0"
            style={{ minWidth: '110px' }}
          >
            <Shield size={13} className="text-info flex-shrink-0" />
            <span className="truncate font-medium capitalize">{autonomy || 'Equilibrada'}</span>
            <ChevronDown size={12} className="text-text-dim flex-shrink-0" />
          </button>
          {autonomyMenuOpen && (
            <div className="dropdown" style={{ minWidth: '160px', right: 0, left: 'auto' }}>
              {['restricted', 'balanced', 'high'].map(a => (
                <button key={a} className={`dropdown-item ${autonomy === a ? 'bg-purple-600/15' : ''}`} onClick={() => handleAutonomySelect(a)}>
                  <span className={`badge ${autonomy === a ? 'badge-purple' : 'badge-neutral'}`}>{a}</span>
                  <span className="flex-1 text-left ml-2 capitalize">{a}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Run/Pause/Stop Controls */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {running ? (
          <>
            <button onClick={paused ? onResume : onPause} className="btn-secondary btn-sm" title={paused ? 'Retomar' : 'Pausar'}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
              <span className="hidden sm:inline">{paused ? 'Retomar' : 'Pausar'}</span>
            </button>
            <button onClick={onStop} className="btn-danger btn-sm" title="Parar execução">
              <Square size={14} />
              <span className="hidden sm:inline">Parar</span>
            </button>
          </>
        ) : (
          <button onClick={onRun} className="btn-primary btn-lg" style={{ padding: '0.625rem 1.25rem' }}>
            <Play size={14} /> <span>Executar</span>
          </button>
        )}
      </div>

      {/* Settings */}
      <button onClick={onSettings} className="toolbar-btn" title="Configurações"><Settings size={16} /></button>

      {/* Connection Status */}
      <span className={`connection-dot ${connected === true ? 'connected' : connected === false ? 'disconnected' : 'idle'}`} title={connected === true ? 'Servidor conectado' : connected === false ? 'Servidor indisponível' : 'Conectando'} />
    </header>
  );
}

function setView(v: string) {
  // This would need to be passed from parent or use a context
  // For now, we'll handle it via the parent component
}