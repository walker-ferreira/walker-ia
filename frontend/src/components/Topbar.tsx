import { useEffect, useRef, useState } from 'react';
import {
  Cpu, MemoryStick, CircuitBoard, Plug, Coins, Pause, Square, Settings,
  Play, RotateCcw, Bell, ChevronDown, Zap, Brain, Server, Network,
  Activity, Database, GitBranch, Monitor, Thermometer, ChevronLeft,
  Maximize2, Minimize2, Wifi, WifiOff, AlertTriangle, CheckCircle, X
} from 'lucide-react';
import { api } from '../api';
import type { ResourcesData, StatusData } from '../types';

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
}

const MODES = ['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'];
const AUTONOMY_LEVELS = ['low', 'medium', 'high', 'full'];

const PROJECTS = [
  { id: 'walker-ferreira/SKY-HATCH-LEGENDS', name: 'SKY-HATCH-LEGENDS', icon: <Monitor size={13} /> },
  { id: 'default', name: 'Projeto Padrão', icon: <FolderTree size={13} /> },
];

export default function Topbar({
  mode, model, onMode, onModel, onPause, onStop, onRun, onSettings,
  running, autonomy, project = 'walker-ferreira/SKY-HATCH-LEGENDS', onProjectChange
}: Props) {
  const [metrics, setMetrics] = useState({
    cpu: '0%', ram: '0%', vram: '0MB', temp: 'N/D',
    providers: '0/0', tokens: '0', latency: '0ms'
  });
  const [models, setModels] = useState<{ id: string; label?: string }[]>([]);
  const [providerHealth, setProviderHealth] = useState<Record<string, { configured: boolean; healthy: boolean }>>({});
  const [modeOpen, setModeOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [autonomyOpen, setAutonomyOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [showHardwarePanel, setShowHardwarePanel] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hardwarePanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setModeOpen(false); setModelOpen(false); setAutonomyOpen(false); setProjectOpen(false);
      }
      if (hardwarePanelRef.current && !hardwarePanelRef.current.contains(e.target as Node)) {
        setShowHardwarePanel(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const [res, prov] = await Promise.all([
          api<ResourcesData>('/api/resources'),
          api<any>('/api/providers/optimized').catch(() => ({ providers: {} }))
        ]);
        const s = res.snapshot || {};
        const cpu = s.cpu?.loadPct ?? (s.cpu ? Math.min(100, Math.round((s.cpu.loadAvg || 0) / (s.cpu.cores || 1) * 100)) : 0);
        const ram = s.ram?.usedPct ?? 0;
        const vram = s.vram?.usableMB ?? s.gpu?.vramMB ?? 0;
        const temp = s.gpu?.temperature ?? 'N/D';
        const ks = Object.keys(prov.providers || {});
        const configured = ks.filter(k => prov.providers[k].configured).length;
        const healthy = ks.filter(k => prov.providers[k].available === true).length;
        const health: Record<string, { configured: boolean; healthy: boolean }> = {};
        ks.forEach(k => { health[k] = { configured: prov.providers[k].configured, healthy: prov.providers[k].available === true }; });
        const tok = String((await api<any>('/api/status')).aiUsage?.totalTokens ?? 0);
        if (alive) {
          setMetrics({ cpu: cpu + '%', ram: Math.round(ram) + '%', vram: Math.round(vram) + 'MB', temp: temp === 'N/D' ? 'N/D' : temp + '°C',
            providers: `${configured}/${ks.length}`, tokens: tok, latency: '0ms' });
          setProviderHealth(health);
        }
      } catch {}
    };
    tick();
    api<any>('/api/models').then(d => { if (alive) setModels(d.models || []); }).catch(() => {});
    const id = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const Metric = ({ icon, value, label, color, trend }: { icon: React.ReactNode; value: string; label: string; color?: string; trend?: string }) => (
    <div className="flex items-center gap-2 px-3 py-2 bg-panel/50 border border-border/50 rounded-lg hover:bg-panel/80 transition-colors group"
         title={label}>
      <span className={`text-[13px] ${color || 'text-purple-400'}`}>{icon}</span>
      <div className="flex flex-col">
        <span className="font-mono text-sm font-semibold text-text tabular-nums">{value}</span>
        <span className="text-[10px] text-text-muted">{label}</span>
      </div>
      {trend && <span className="text-[10px] text-success ml-auto">{trend}</span>}
    </div>
  );

  const DropdownTrigger = ({ children, open, onClick }: { children: React.ReactNode; open: boolean; onClick: () => void }) => (
    <button onClick={onClick} className={`flex items-center gap-1.5 px-3 py-2 bg-panel border border-border rounded-lg text-sm text-text transition-all hover:border-purple-500/50 ${open && 'border-purple-500/50 bg-purple-500/10'}`}>
      {children}
      <ChevronDown size={12} className={`${open ? 'rotate-180' : ''} transition-transform text-text-dim`} />
    </button>
  );

  const DropdownMenu = ({ open, children, align = 'right' }: { open: boolean; children: React.ReactNode; align?: 'left' | 'right' }) => (
    <div className={`absolute top-full ${align === 'right' ? 'right-0' : 'left-0'} mt-2 w-[220px] dropdown animate-slide-down`} style={{ display: open ? 'block' : 'none' }}>
      {children}
    </div>
  );

  const DropdownItem = ({ onClick, children, icon, active, danger }: { onClick: () => void; children: React.ReactNode; icon?: React.ReactNode; active?: boolean; danger?: boolean }) => (
    <button onClick={onClick} className={`dropdown-item flex items-center gap-2 ${active ? 'bg-purple-500/10 text-purple-300' : ''} ${danger ? 'text-red-400' : ''}`}>
      {icon && <span className="w-4 h-4">{icon}</span>}
      {children}
    </button>
  );

  const HardwareMetric = ({ icon, value, label, color }: { icon: React.ReactNode; value: string; label: string; color: string }) => (
    <div className="flex items-center gap-2 px-3 py-2 bg-panel/50 border border-border/50 rounded-lg">
      <span className={`text-[13px] ${color}`}>{icon}</span>
      <div className="flex flex-col">
        <span className="font-mono text-sm font-semibold text-text tabular-nums">{value}</span>
        <span className="text-[10px] text-text-muted">{label}</span>
      </div>
    </div>
  );

  const currentProject = PROJECTS.find(p => p.id === project) || PROJECTS[0];

  return (
    <header className="relative h-14 px-4 bg-bg-elev/80 backdrop-blur-sm border-b border-border shrink-0 flex items-center justify-between gap-4" ref={dropdownRef}>
      {/* Left: Logo + Project */}
      <div className="flex items-center gap-3">
        <div className="relative flex-shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center font-extrabold text-white text-lg shadow-[0_0_20px_rgba(124,58,237,0.3)]">
            W
          </div>
          <span className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-success border-2 border-bg-elev" title="Online" />
        </div>
        <div className="hidden sm:block">
          <div className="font-extrabold text-base tracking-tight bg-gradient-to-r from-white to-purple-300 bg-clip-text text-transparent">
            WALKER <span className="text-purple-400">IA</span>
          </div>
          <div className="text-[10px] text-text-dim">Autonomous Intelligence Studio · <span className="text-purple-400 font-medium">8.1</span></div>
        </div>

        <div className="divider-v hidden sm:block h-7 mx-2" />

        {/* Project Selector */}
        <div className="relative">
          <DropdownTrigger open={projectOpen} onClick={() => setProjectOpen(!projectOpen)}>
            {currentProject.icon}
            <span className="hidden md:inline font-medium text-text truncate max-w-[160px]" title={currentProject.name}>{currentProject.name}</span>
          </DropdownTrigger>
          <DropdownMenu open={projectOpen} align="left">
            {PROJECTS.map(p => (
              <DropdownItem key={p.id} icon={p.icon} active={project === p.id} onClick={() => { onProjectChange?.(p.id); setProjectOpen(false); }}>
                {p.name}
              </DropdownItem>
            ))}
            <DropdownItem onClick={() => { setProjectOpen(false); }}>Novo Projeto...</DropdownItem>
          </DropdownMenu>
        </div>
      </div>

      {/* Center: Metrics - Hidden on small screens, expandable on hover/click */}
      <div className="flex-1 flex items-center justify-center gap-1.5 hidden lg:flex">
        <Metric icon={<Cpu size={12} />} value={metrics.cpu} label="CPU" color="text-purple-400" />
        <Metric icon={<MemoryStick size={12} />} value={metrics.ram} label="RAM" color="text-blue-400" />
        <Metric icon={<CircuitBoard size={12} />} value={metrics.vram} label="VRAM" color="text-green-400" />
        <Metric icon={<Thermometer size={12} />} value={metrics.temp} label="TEMP" color="text-amber-400" />
        <Metric icon={<Plug size={12} />} value={metrics.providers} label="APIs" color="text-cyan-400" />
        <Metric icon={<Coins size={12} />} value={metrics.tokens} label="Tokens" color="text-purple-300" />
      </div>

      {/* Hardware Panel Trigger */}
      <button
        onClick={() => setShowHardwarePanel(!showHardwarePanel)}
        className="hidden lg:flex items-center gap-1.5 px-3 py-2 bg-panel border border-border rounded-lg text-sm text-text-muted hover:border-purple-500/50 hover:text-white transition-colors"
        title="Detalhes de Hardware"
      >
        <Activity size={13} className="text-purple-400" />
        <span className="font-medium">Hardware</span>
        <ChevronDown size={12} className={`${showHardwarePanel ? 'rotate-180' : ''} transition-transform text-text-dim`} />
      </button>

      {/* Hardware Panel Dropdown */}
      {showHardwarePanel && (
        <div ref={hardwarePanelRef} className="absolute top-full right-0 mt-2 w-[320px] dropdown animate-slide-down z-50">
          <div className="bg-panel border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-text">Recursos do Sistema</h4>
              <button onClick={() => setShowHardwarePanel(false)} className="text-text-dim hover:text-white"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-4">
              <HardwareMetric icon={<Cpu size={14} />} value={metrics.cpu} label="CPU" color="text-blue-400" />
              <HardwareMetric icon={<MemoryStick size={14} />} value={metrics.ram} label="RAM" color="text-green-400" />
              <HardwareMetric icon={<CircuitBoard size={14} />} value={metrics.vram} label="VRAM" color="text-purple-400" />
              <HardwareMetric icon={<Thermometer size={14} />} value={metrics.temp} label="Temp GPU" color="text-amber-400" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-muted">Provedores</span>
                <span className="font-mono text-text">{metrics.providers}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-muted">Tokens Sessão</span>
                <span className="font-mono text-text">{metrics.tokens}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-muted">Latência</span>
                <span className="font-mono text-text">{metrics.latency}</span>
              </div>
            </div>
            <button className="btn-secondary w-full mt-3 text-xs" onClick={() => setShowHardwarePanel(false)}>Fechar</button>
          </div>
        </div>
      )}

      {/* Right: Mode, Model, Autonomy, Providers, Controls */}
      <div className="flex items-center gap-2">
        {/* Mode */}
        <div className="relative">
          <DropdownTrigger open={modeOpen} onClick={() => { setModeOpen(!modeOpen); setModelOpen(false); setAutonomyOpen(false); }}>
            <Zap size={13} className="text-amber-400" />
            <span className="hidden md:inline font-medium max-w-[100px] truncate">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
          </DropdownTrigger>
          <DropdownMenu open={modeOpen}>
            {MODES.map(m => (
              <DropdownItem key={m} active={mode === m} onClick={() => { onMode(m); setModeOpen(false); }}>
                {m === 'AUTOFREE' ? 'AUTO FREE' : m}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </div>

        {/* Model */}
        <div className="relative hidden xl:block">
          <DropdownTrigger open={modelOpen} onClick={() => { setModelOpen(!modelOpen); setModeOpen(false); setAutonomyOpen(false); }}>
            <Brain size={13} className="text-purple-400" />
            <span className="font-medium max-w-[140px] truncate">{model === 'auto' ? 'Automático' : model}</span>
          </DropdownTrigger>
          <DropdownMenu open={modelOpen} align="right">
            <DropdownItem active={model === 'auto'} onClick={() => { onModel('auto'); setModelOpen(false); }}>Automático</DropdownItem>
            {models.map(mm => (
              <DropdownItem key={mm.id} active={model === mm.id} onClick={() => { onModel(mm.id); setModelOpen(false); }}>
                {mm.label || mm.id}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </div>

        {/* Autonomy */}
        <div className="relative hidden lg:block">
          <DropdownTrigger open={autonomyOpen} onClick={() => { setAutonomyOpen(!autonomyOpen); setModeOpen(false); setModelOpen(false); }}>
            <Server size={13} className="text-cyan-400" />
            <span className="hidden md:inline font-medium capitalize">{autonomy}</span>
          </DropdownTrigger>
          <DropdownMenu open={autonomyOpen} align="right">
            {AUTONOMY_LEVELS.map(a => (
              <DropdownItem key={a} active={autonomy === a} onClick={() => { setAutonomyOpen(false); }}>
                {a.charAt(0).toUpperCase() + a.slice(1)}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </div>

        {/* Provider Health Indicator */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-2 bg-panel/50 border border-border/50 rounded-lg">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${Object.values(providerHealth).filter(h => h.configured && h.healthy).length > 0 ? 'bg-success' : 'bg-text-dim'}`} />
            <span className="text-[11px] text-text-muted">Provedores</span>
            <span className="font-mono text-xs text-success">
              {Object.values(providerHealth).filter(h => h.configured && h.healthy).length}/
              {Object.values(providerHealth).filter(h => h.configured).length}
            </span>
          </div>
        </div>

        {/* Notifications */}
        <button className="w-9 h-9 rounded-lg bg-panel border border-border text-text-muted hover:border-purple-500/50 hover:text-white flex items-center justify-center transition-colors relative" title="Notificações">
          <Bell size={18} />
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-[9px] font-bold flex items-center justify-center">3</span>
        </button>

        {/* Run / Pause / Stop */}
        <div className="flex items-center gap-1.5 ml-2">
          {!running ? (
            <button onClick={onRun} className="btn-primary px-5 gap-2" title="Executar (Ctrl+Enter)">
              <Play size={15} /> <span className="hidden sm:inline">Executar</span>
            </button>
          ) : (
            <>
              <button onClick={onPause} className="btn-secondary" title="Pausar (Ctrl+P)">
                <Pause size={15} />
              </button>
              <button onClick={onStop} className="btn-danger" title="Cancelar (Ctrl+C)">
                <Square size={14} />
              </button>
            </>
          )}
          <button className="btn-ghost" title="Retomar" disabled={!running}>
            <RotateCcw size={15} className="text-text-dim" />
          </button>
        </div>

        {/* Settings */}
        <button onClick={onSettings} className="w-9 h-9 rounded-lg bg-panel border border-border text-text-muted hover:border-purple-500/50 hover:text-white flex items-center justify-center transition-colors" title="Configurações">
          <Settings size={18} />
        </button>
      </div>
    </header>
  );
}

import { FolderTree } from 'lucide-react';