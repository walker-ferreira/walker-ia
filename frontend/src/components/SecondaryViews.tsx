import { useEffect, useState, useRef } from 'react';
import { Plus, Image, Box, Video, Music, FileText, Download, Trash2, RefreshCw, ChevronLeft, Settings, Zap, Sparkles, Layers, Palette, Circle, Triangle, Gem, Monitor, Cpu, Globe, Check, GitBranch, Activity, MemoryStick, CircuitBoard, Thermometer, Server, BarChart3, TrendingUp, TrendingDown, Eye, Maximize2, RotateCcw, Share2, FolderTree, Code, Terminal, Bot, Network, Database, AlertCircle, CheckCircle, XCircle, Pause, Play, Square, RotateCw, Zap as ZapIcon, Wrench, HardDrive, Cloud, Layers as LayersIcon, Laptop, Smartphone, Tablet, MonitorSmartphone, ExternalLink, Target, MousePointer, Shield, Users, ListChecks, Brain, Loader2, Slash, FileCode, Scale, X, History } from 'lucide-react';
import { api } from '../api';

export function BrowserView() {
  const [url, setUrl] = useState('');
  const [src, setSrc] = useState('');
  const go = () => { if (/^https?:\/\//i.test(url)) setSrc(url); };
  return (
    <div className="flex flex-col h-full">
      <div className="flex gap-2 p-2 bg-bg-elev border-b border-border">
        <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} placeholder="URL (http/https)" className="flex-1 bg-panel border border-border text-text rounded-sm px-3 py-1.5 text-xs outline-none" />
        <button onClick={go} className="px-3 py-1.5 rounded-sm bg-purple text-white text-xs font-semibold">Ir</button>
      </div>
    </div>
  );
}

export function DashboardView() {
  const [metrics, setMetrics] = useState<any>({});
  const [providerHealth, setProviderHealth] = useState<any>({});
  const [history, setHistory] = useState<Array<{cpu: number, ram: number, vram: number, gpuTemp: number, time: string}>>([]);
  const [gitStatus, setGitStatus] = useState<any>(null);
  const [aiUsage, setAiUsage] = useState<any>({});
  const [tasks, setTasks] = useState<any[]>([]);
  const [agentPool, setAgentPool] = useState<any[]>([]);

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 5000);
    return () => clearInterval(id);
  }, []);

  const loadAll = async () => {
    try {
      const [res, prov, git, status, t, agents] = await Promise.all([
        api<any>('/api/resources').catch(() => ({})),
        api<any>('/api/providers/optimized').catch(() => ({})),
        api<any>('/api/git/status').catch(() => ({})),
        api<any>('/api/status').catch(() => ({})),
        api<any>('/api/tasks').catch(() => ({ tasks: [] })),
        api<any>('/api/agents/pool').catch(() => ({ agents: [] }))
      ]);
      const snap = res.snapshot || {};
      const cpu = snap.cpu?.loadPct ?? (snap.cpu ? Math.min(100, Math.round((snap.cpu.loadAvg || 0) / (snap.cpu.cores || 1) * 100)) : 0);
      const ram = snap.ram?.usedPct ?? 0;
      const vram = snap.vram?.usableMB ?? snap.gpu?.vramMB ?? 0;
      const gpuTemp = snap.gpu?.temperature ?? 0;
      const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setHistory(prev => [...prev.slice(-59), { cpu, ram, vram: Math.round(vram), gpuTemp, time: now }]);
      setMetrics({ cpu: cpu + '%', ram: Math.round(ram) + '%', vram: Math.round(vram) + 'MB', temp: gpuTemp ? gpuTemp + '°C' : 'N/D' });
      // Transform provider data: add healthy field based on available === true
      const providersWithHealth: Record<string, any> = {};
      for (const [key, p] of Object.entries(prov.providers || {})) {
        const provider = p as Record<string, any>;
        providersWithHealth[key] = { ...provider, healthy: provider.available === true };
      }
      setProviderHealth(providersWithHealth);
      setGitStatus(git);
      setAiUsage(status.aiUsage || {});
      setTasks(t.tasks || []);
      setAgentPool(agents.agents || []);
    } catch {}
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const areaChart = (data: number[], color: string, max: number, fillColor: string) => {
    if (data.length < 2) return <svg width="100%" height="80" />;
    const w = 100 / (data.length - 1);
    const points = data.map((v, i) => `${i * w}%,${80 - (v / max) * 70}%`).join(' ');
    const fillPoints = `0,80 ${points} 100,80`;
    return (
      <svg width="100%" height="80" viewBox="0 0 100 80" className="text-text-dim">
        <defs>
          <linearGradient id={`grad-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fillColor} stopOpacity="0.3" />
            <stop offset="100%" stopColor={fillColor} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path fill={`url(#grad-${color})`} stroke="none" d={fillPoints} />
        <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
      </svg>
    );
  };

  const cpuHistory = history.map(h => h.cpu);
  const ramHistory = history.map(h => h.ram);
  const vramHistory = history.map(h => h.vram);
  const gpuTempHistory = history.map(h => h.gpuTemp);

  const providers = Object.entries(providerHealth);
  const configuredCount = providers.filter(([_, p]: [string, any]) => p.configured).length;
  const healthyCount = providers.filter(([_, p]: [string, any]) => p.healthy !== false).length;
  const runningTasks = tasks.filter(t => t.status === 'running').length;
  const pendingTasks = tasks.filter(t => t.status === 'pending').length;
  const idleAgents = agentPool.filter(a => a.status === 'idle').length;
  const busyAgents = agentPool.filter(a => a.status !== 'idle').length;

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elev border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center text-white font-bold">
            <Activity size={20} />
          </div>
          <div>
            <h2 className="font-bold text-text">Dashboard</h2>
            <p className="text-[11px] text-text-muted">Métricas em tempo real, saúde do sistema, provedores e agentes</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="px-2 py-0.5 rounded-full bg-emerald/15 text-emerald font-mono">
            {metrics.cpu || '0%'} CPU
          </span>
          <span className="px-2 py-0.5 rounded-full bg-blue/15 text-blue font-mono">
            {metrics.ram || '0%'} RAM
          </span>
          <span className="px-2 py-0.5 rounded-full bg-purple/15 text-purple font-mono">
            {metrics.vram || '0MB'} VRAM
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber/15 text-amber font-mono">
            {metrics.temp || 'N/D'}
          </span>
        </div>
      </div>

      {/* Main Grid */}
      <div className="flex-1 overflow-auto p-4 grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-6 gap-4 min-w-0">
        
        {/* System Overview Card - Wide */}
        <div className="xl:col-span-4 lg:col-span-2 bg-panel border border-border rounded-xl p-4 min-w-[400px]">
          <h3 className="font-bold text-text mb-4 flex items-center gap-2"><Activity size={18} className="text-purple" /> Visão Geral do Sistema</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            <MetricCard label="CPU" value={metrics.cpu || '0%'} icon={<Cpu size={24} className="text-blue" />} trend={cpuHistory.length > 1 ? cpuHistory[cpuHistory.length - 1] - cpuHistory[cpuHistory.length - 2] : 0} sparkline={areaChart(cpuHistory, '#3B82F6', 100, '#3B82F6')} />
            <MetricCard label="RAM" value={metrics.ram || '0%'} icon={<MemoryStick size={24} className="text-green" />} trend={ramHistory.length > 1 ? ramHistory[ramHistory.length - 1] - ramHistory[ramHistory.length - 2] : 0} sparkline={areaChart(ramHistory, '#22C55E', 100, '#22C55E')} />
            <MetricCard label="VRAM" value={metrics.vram || '0MB'} icon={<CircuitBoard size={24} className="text-purple" />} trend={vramHistory.length > 1 ? vramHistory[vramHistory.length - 1] - vramHistory[vramHistory.length - 2] : 0} sparkline={areaChart(vramHistory, '#7C3AED', 8192, '#7C3AED')} />
            <MetricCard label="GPU Temp" value={metrics.temp || 'N/D'} icon={<Thermometer size={24} className="text-amber" />} trend={gpuTempHistory.length > 1 ? gpuTempHistory[gpuTempHistory.length - 1] - gpuTempHistory[gpuTempHistory.length - 2] : 0} sparkline={areaChart(gpuTempHistory, '#F59E0B', 100, '#F59E0B')} />
          </div>
          
          {/* History Charts - Full Width */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <AreaChartCard title="CPU History (last 60s)" color="#3B82F6" fillColor="#3B82F6" data={cpuHistory} max={100} unit="%" />
            <AreaChartCard title="RAM History (last 60s)" color="#22C55E" fillColor="#22C55E" data={ramHistory} max={100} unit="%" />
            <AreaChartCard title="VRAM History (last 60s)" color="#7C3AED" fillColor="#7C3AED" data={vramHistory} max={8192} unit="MB" />
            <AreaChartCard title="GPU Temp (last 60s)" color="#F59E0B" fillColor="#F59E0B" data={gpuTempHistory} max={100} unit="°C" />
          </div>
        </div>

        {/* Providers Card */}
        <div className="xl:col-span-1 bg-panel border border-border rounded-xl p-4 min-w-[280px]">
          <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Server size={18} className="text-purple" /> Provedores de IA</h3>
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-emerald">{configuredCount}</div>
              <div className="text-[10px] text-text-muted">Configurados</div>
            </div>
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-green">{healthyCount}</div>
              <div className="text-[10px] text-text-muted">Saudáveis</div>
            </div>
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-purple">{providers.length}</div>
              <div className="text-[10px] text-text-muted">Total</div>
            </div>
          </div>
          <div className="max-h-60 overflow-auto">
            {providers.length === 0 ? (
              <p className="text-text-dim text-sm">Carregando...</p>
            ) : (
              <div className="space-y-2">
                {providers.map(([key, p]: [string, any]) => (
                  <div key={key} className="flex items-center justify-between p-2 bg-bg border border-border rounded-lg">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${p.configured ? (p.healthy !== false ? 'bg-emerald' : 'bg-amber') : 'bg-text-dim'}`} />
                      <span className="font-medium text-sm">{p.label || key}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-text-muted">
                      <span className={`px-1.5 py-0.5 rounded ${p.free ? 'bg-green/15 text-green' : 'bg-amber/15 text-amber'}`}>
                        {p.free ? 'Free' : 'Paid'}
                      </span>
                      {p.defaultModel && <span className="font-mono">{p.defaultModel}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Agents & Tasks Card */}
        <div className="xl:col-span-1 bg-panel border border-border rounded-xl p-4 min-w-[280px]">
          <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Bot size={18} className="text-purple" /> Agentes & Tarefas</h3>
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-emerald">{idleAgents}</div>
              <div className="text-[10px] text-text-muted">Ociosos</div>
            </div>
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-amber">{busyAgents}</div>
              <div className="text-[10px] text-text-muted">Ocupados</div>
            </div>
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-blue">{runningTasks}</div>
              <div className="text-[10px] text-text-muted">Executando</div>
            </div>
            <div className="bg-bg border border-border rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-text-dim">{pendingTasks}</div>
              <div className="text-[10px] text-text-muted">Pendentes</div>
            </div>
          </div>
          <div className="max-h-60 overflow-auto space-y-2">
            {agentPool.length > 0 ? (
              agentPool.map((a: any) => (
                <div key={a.id || a.name} className="flex items-center justify-between p-2 bg-bg border border-border rounded-lg">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-purple/10 flex items-center justify-center text-purple"><Bot size={16} /></div>
                    <div>
                      <span className="font-medium text-text text-sm">{a.name}</span>
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald/15 text-emerald">{a.status || 'idle'}</span>
                    </div>
                  </div>
                  <span className="text-[11px] text-text-dim font-mono">Tarefas: {a.tasksCompleted || 0}</span>
                </div>
              ))
            ) : (
              <p className="text-text-dim text-sm py-4 text-center">Nenhum agente no pool</p>
            )}
          </div>
        </div>

        {/* Git & AI Usage Card */}
        <div className="xl:col-span-4 lg:col-span-2 bg-panel border border-border rounded-xl p-4 min-w-[400px]">
          <h3 className="font-bold text-text mb-3 flex items-center gap-2"><GitBranch size={18} className="text-purple" /> Git & Uso de IA</h3>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Git Status */}
            <div className="space-y-3">
              {gitStatus && !gitStatus.error ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 mb-3">
                    <GitBranch size={16} className="text-purple" />
                    <span className="font-medium text-text">{gitStatus.branch}</span>
                    <span className="text-text-dim font-mono">@{gitStatus.short}</span>
                    {gitStatus.clean && <span className="px-2 py-0.5 rounded text-xs bg-emerald/15 text-emerald">limpo</span>}
                  </div>
                  {gitStatus.files && gitStatus.files.length > 0 ? (
                    <div className="max-h-40 overflow-auto space-y-1">
                      {gitStatus.files.slice(0, 10).map((f: any, i: number) => (
                        <div key={i} className="flex gap-2 text-[11px] px-2 py-1 bg-bg border border-border rounded">
                          <span className="text-amber shrink-0 w-6 font-mono">{f.code}</span>
                          <span className="text-text-muted truncate font-mono">{f.file}</span>
                        </div>
                      ))}
                      {gitStatus.files.length > 10 && (
                        <div className="text-[11px] text-text-dim text-center py-1">+{gitStatus.files.length - 10} mais...</div>
                      )}
                    </div>
                  ) : (
                    <p className="text-text-dim text-sm py-4 text-center">Working tree limpo</p>
                  )}
                </div>
              ) : (
                <p className="text-text-dim text-sm py-4 text-center">Carregando status do Git...</p>
              )}
            </div>

            {/* AI Usage */}
            <div className="space-y-3">
              <h4 className="font-medium text-text mb-2 flex items-center gap-2"><Zap size={16} className="text-purple" /> Uso de IA (Sessão)</h4>
              <div className="bg-bg border border-border rounded-lg p-4 space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-3xl font-bold text-purple font-mono">{aiUsage.totalTokens ? aiUsage.totalTokens.toLocaleString() : '0'}</div>
                    <div className="text-[10px] text-text-muted">Total Tokens</div>
                  </div>
                  <div>
                    <div className="text-3xl font-bold text-blue font-mono">{aiUsage.total || 0}</div>
                    <div className="text-[10px] text-text-muted">Requisições</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 border-t border-border pt-3">
                  <div>
                    <div className="font-bold text-text">{aiUsage.lastModel || '—'}</div>
                    <div className="text-[10px] text-text-muted">Modelo Ativo</div>
                  </div>
                  <div>
                    <div className="font-bold text-text">{aiUsage.lastProvider || '—'}</div>
                    <div className="text-[10px] text-text-muted">Provedor</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Tasks Card */}
        <div className="xl:col-span-1 bg-panel border border-border rounded-xl p-4 min-w-[280px]">
          <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Activity size={18} className="text-purple" /> Tarefas Recentes</h3>
          <div className="max-h-80 overflow-auto space-y-2">
            {tasks.length > 0 ? (
              tasks.slice(0, 10).map(t => (
                <div key={t.id} className="flex items-center justify-between p-2 bg-bg border border-border rounded-lg">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full ${t.status === 'running' ? 'bg-amber animate-pulse' : t.status === 'completed' ? 'bg-emerald' : t.status === 'failed' ? 'bg-rose' : t.status === 'interrupted' ? 'bg-amber' : 'bg-text-dim'}`} />
                    <div>
                      <span className="font-medium text-text text-sm truncate block max-w-xs">{t.title}</span>
                      <span className="text-[10px] text-text-muted font-mono">{t.agent} • P{t.priority}</span>
                    </div>
                  </div>
                  <span className={`text-[10px] font-mono ${t.status === 'running' ? 'text-amber' : t.status === 'completed' ? 'text-emerald' : t.status === 'failed' ? 'text-rose' : 'text-text-dim'}`}>
                    {t.status}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-text-dim text-sm py-4 text-center">Nenhuma tarefa na fila</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon, trend, sparkline }: { label: string; value: string; icon: React.ReactNode; trend?: number; sparkline?: React.ReactNode }) {
  const t = trend ?? 0;
  const trendColor = t > 0 ? 'text-rose' : t < 0 ? 'text-emerald' : 'text-text-dim';
  const trendIcon = t > 0 ? '↑' : t < 0 ? '↓' : '→';
  return (
    <div className="bg-bg border border-border rounded-lg p-4 min-w-0">
      <div className="flex items-start justify-between mb-2">
        <div className="w-10 h-10 rounded-lg bg-purple/10 flex items-center justify-center flex-shrink-0">{icon}</div>
        {sparkline && <div className="w-full max-w-32 h-14 flex-shrink-0">{sparkline}</div>}
      </div>
      <div className="font-bold text-lg text-text truncate">{value}</div>
      <div className="flex items-center gap-1 text-[11px] text-text-muted mt-1">
        <span className="truncate">{label}</span>
        <span className={trendColor}>{trendIcon} {Math.abs(t)}</span>
      </div>
    </div>
  );
}

function AreaChartCard({ title, color, fillColor, data, max, unit }: { title: string; color: string; fillColor: string; data: number[]; max: number; unit: string }) {
  if (data.length < 2) {
    return (
      <div className="bg-bg border border-border rounded-lg p-4 h-40">
        <h4 className="font-medium text-text mb-3">{title}</h4>
        <div className="h-full flex items-center justify-center text-text-dim">Aguardando dados...</div>
      </div>
    );
  }
  const w = 100 / (data.length - 1);
  const points = data.map((v, i) => `${i * w}%,${80 - (v / max) * 70}%`).join(' ');
  const fillPoints = `0,80 ${points} 100,80`;
  const current = data[data.length - 1];
  const avg = data.reduce((a, b) => a + b, 0) / data.length;
  const min = Math.min(...data);
  const maxVal = Math.max(...data);

  return (
    <div className="bg-bg border border-border rounded-lg p-4">
      <h4 className="font-medium text-text mb-3">{title}</h4>
      <div className="h-32 relative mb-2">
        <svg width="100%" height="100%" viewBox="0 0 100 80" className="text-text-dim">
          <defs>
            <linearGradient id={`grad-${title.replace(/\s+/g, '-')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillColor} stopOpacity="0.3" />
              <stop offset="100%" stopColor={fillColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path fill={`url(#grad-${title.replace(/\s+/g, '-')})`} stroke="none" d={fillPoints} />
          <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
        </svg>
      </div>
      <div className="grid grid-cols-4 gap-2 text-[10px]">
        <div><span className="text-text-dim">Atual</span><div className="font-mono text-text">{current.toFixed(1)}{unit}</div></div>
        <div><span className="text-text-dim">Média</span><div className="font-mono text-text">{avg.toFixed(1)}{unit}</div></div>
        <div><span className="text-text-dim">Mín</span><div className="font-mono text-emerald">{min.toFixed(1)}{unit}</div></div>
        <div><span className="text-text-dim">Máx</span><div className="font-mono text-rose">{maxVal.toFixed(1)}{unit}</div></div>
      </div>
    </div>
  );
}

export function View3DView() {
  const [modelUrl, setModelUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<{ dispose: () => void } | null>(null);

  const loadModel = async () => {
    if (!modelUrl.trim()) return;
    setLoading(true);
    setError('');
    try {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

      if (viewerRef.current) {
        viewerRef.current.dispose();
      }

      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x09090f);
      const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
      camera.position.set(0, 1, 3);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;

      const loader = new GLTFLoader();
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      loader.setDRACOLoader(dracoLoader);

      loader.load(modelUrl, (gltf: any) => {
        scene.add(gltf.scene);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const fov = camera.fov * (Math.PI / 180);
        let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));
        cameraZ *= 1.5;
        camera.position.set(center.x, center.y, center.z + cameraZ);
        controls.target.set(center.x, center.y, center.z);
        controls.update();
      }, undefined, (err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setError('Erro ao carregar modelo: ' + msg);
        setLoading(false);
      });

      const animate = () => {
        if (!viewerRef.current) return;
        requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      viewerRef.current = { dispose: () => { renderer.dispose(); controls.dispose(); } };
      setLoading(false);
    } catch (err: any) {
      setError('Erro ao inicializar Three.js: ' + (err?.message || String(err)));
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => { if (viewerRef.current) viewerRef.current.dispose(); };
  }, []);

  return (
    <div className="flex flex-col h-full bg-bg">
      <div className="flex gap-2 p-2 bg-bg-elev border-b border-border">
        <input value={modelUrl} onChange={e => setModelUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && loadModel()} placeholder="URL do modelo .glb/.gltf" className="flex-1 bg-panel border border-border text-text rounded-sm px-3 py-1.5 text-xs outline-none" />
        <button onClick={loadModel} disabled={loading} className="px-3 py-1.5 rounded-sm bg-purple text-white text-xs font-semibold">{loading ? 'Carregando...' : 'Carregar'}</button>
      </div>
      {error && <div className="px-3 py-2 text-xs text-rose bg-rose/10 border border-rose/20 rounded-sm mx-2">{error}</div>}
      <div ref={containerRef} className="flex-1 w-full" style={{ minHeight: 300 }} />
      <div className="p-2 text-[11px] text-text-dim border-t border-border bg-bg-elev">
        Formatos suportados: .glb, .gltf (com Draco). Use modelos do <a href="https://github.com/khronosgltf/sample-models" target="_blank" className="text-purple underline">glTF Sample Models</a>.
      </div>
    </div>
  );
}

export function StudioView() {
  const [tab, setTab] = useState<'images' | 'textures' | 'models' | 'video' | 'assets'>('images');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [results, setResults] = useState<Array<{id: string, type: string, url: string, prompt: string, thumb?: string, metadata?: any}>>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [tools, setTools] = useState<any>(null);
  const [selectedAsset, setSelectedAsset] = useState<any>(null);
  const [imageSize, setImageSize] = useState('1024x1024');
  const [imageStyle, setImageStyle] = useState('photorealistic');
  const [textureType, setTextureType] = useState('metal');
  const [modelShape, setModelShape] = useState('cube');
  const [videoInput, setVideoInput] = useState('');
  const [videoOp, setVideoOp] = useState('convert');
  const [assetView, setAssetView] = useState<'grid' | 'list'>('grid');
  const [assetFilter, setAssetFilter] = useState('');
  const [assetCategory, setAssetCategory] = useState('all');
  const [previewAsset, setPreviewAsset] = useState<any>(null);

  useEffect(() => {
    loadTools();
    loadAssets();
  }, []);

  const loadTools = async () => {
    try {
      const d = await api<any>('/api/creative/tools');
      setTools(d.tools || d);
    } catch {}
  };

  const loadAssets = async () => {
    try {
      const d = await api<any>('/api/creative/assets');
      setAssets(d.assets || []);
    } catch {}
  };

  const generateImage = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/generate-image', {
        method: 'POST',
        body: JSON.stringify({ prompt, size: imageSize, style: imageStyle })
      });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'image', url: res.out, prompt, thumb: res.out, metadata: { size: imageSize, style: imageStyle } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else {
        alert('Erro: ' + (res.reason || 'Falha na geração'));
      }
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setGenerating(false);
    }
  };

  const generateTexture = async (type: string) => {
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/process-image', {
        method: 'POST',
        body: JSON.stringify({ op: 'pbr_texture', type, size: 512, seed: Math.floor(Math.random() * 1000) })
      });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'texture', url: res.out, prompt: `PBR ${type} texture`, thumb: res.out, metadata: { type } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else {
        alert('Erro: ' + (res.reason || 'Falha na geração'));
      }
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setGenerating(false);
    }
  };

  const generateModel = async (shape: string) => {
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/3d', {
        method: 'POST',
        body: JSON.stringify({ shape })
      });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'model', url: res.out, prompt: `3D ${shape}`, thumb: '', metadata: { shape } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else {
        alert('Erro: ' + (res.reason || 'Falha na geração'));
      }
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setGenerating(false);
    }
  };

  const processVideo = async (op: string) => {
    const input = videoInput || '';
    if (!input.trim()) { alert('Informe o caminho do vídeo de entrada'); return; }
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/video', {
        method: 'POST',
        body: JSON.stringify({ op, input })
      });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'video', url: res.out, prompt: `Video ${op}: ${input}`, thumb: '', metadata: { op, input } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else {
        alert('Erro: ' + (res.reason || 'Falha no processamento'));
      }
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setGenerating(false);
    }
  };

  const deleteAsset = async (id: string) => {
    try {
      await api('/api/creative/assets', { method: 'DELETE', body: JSON.stringify({ id }) });
      setAssets(prev => prev.filter(a => a.id !== id));
      setResults(prev => prev.filter(r => r.url !== id));
    } catch (err: any) {
      alert('Erro ao excluir: ' + (err?.message || String(err)));
    }
  };

  const openAssetPreview = (asset: any) => {
    setPreviewAsset(asset);
  };

  const filteredAssets = assets.filter((a: any) => {
    const matchesFilter = !assetFilter || a.name.toLowerCase().includes(assetFilter.toLowerCase());
    const matchesCat = assetCategory === 'all' || a.category === assetCategory;
    return matchesFilter && matchesCat;
  });

  const tabsConfig: Array<{ id: 'images' | 'textures' | 'models' | 'video' | 'assets'; icon: React.ReactNode; label: string; desc: string }> = [
    { id: 'images', icon: <Image size={16} />, label: 'Imagens IA', desc: 'Geração via DALL-E/Stable Diffusion' },
    { id: 'textures', icon: <Palette size={16} />, label: 'Texturas PBR', desc: 'Materiais procedural (albedo, normal, roughness, metalness)' },
    { id: 'models', icon: <Box size={16} />, label: 'Modelos 3D', desc: 'Formas procedurais (.obj) + visualização Three.js' },
    { id: 'video', icon: <Video size={16} />, label: 'Vídeo', desc: 'Conversão, redimensionamento, extração de áudio (ffmpeg)' },
    { id: 'assets', icon: <Layers size={16} />, label: 'Biblioteca', desc: 'Gerenciar assets gerados com preview 3D' },
  ];

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elev border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center text-white font-bold">◆</div>
          <div>
            <h2 className="font-bold text-text">Creative Studio</h2>
            <p className="text-[11px] text-text-muted">Geração e processamento profissional de assets multimídia</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {tools && (
            <div className="flex gap-1.5 text-[10px]">
              <span className={`px-2 py-0.5 rounded-full ${tools.pillow ? 'bg-emerald/15 text-emerald' : 'bg-rose/15 text-rose'}`}>
                {tools.pillow ? 'Pillow ✓' : 'Pillow ✗'}
              </span>
              <span className={`px-2 py-0.5 rounded-full ${tools.ffmpeg ? 'bg-emerald/15 text-emerald' : 'bg-rose/15 text-rose'}`}>
                {tools.ffmpeg ? 'FFmpeg ✓' : 'FFmpeg ✗'}
              </span>
              <span className={`px-2 py-0.5 rounded-full ${tools.blender ? 'bg-emerald/15 text-emerald' : 'bg-text-dim/15 text-text-dim'}`}>
                {tools.blender ? 'Blender ✓' : 'Blender ✗'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-0.5 px-3 py-2 bg-bg-elev/50 border-b border-border shrink-0 overflow-x-auto">
        {tabsConfig.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === t.id
                ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                : 'text-text-muted hover:text-text hover:bg-panel'
            }`}
            title={t.desc}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {tab === 'images' && (
          <ImageGeneratorPro
            prompt={prompt}
            setPrompt={setPrompt}
            generating={generating}
            onGenerate={generateImage}
            results={results.filter(r => r.type === 'image')}
            imageSize={imageSize}
            setImageSize={setImageSize}
            imageStyle={imageStyle}
            setImageStyle={setImageStyle}
          />
        )}
        {tab === 'textures' && (
          <TextureGeneratorPro
            generating={generating}
            onGenerate={generateTexture}
            results={results.filter(r => r.type === 'texture')}
            textureType={textureType}
            setTextureType={setTextureType}
          />
        )}
        {tab === 'models' && (
          <ModelGeneratorPro
            generating={generating}
            onGenerate={generateModel}
            results={results.filter(r => r.type === 'model')}
            modelShape={modelShape}
            setModelShape={setModelShape}
          />
        )}
        {tab === 'video' && (
          <VideoProcessorPro
            videoInput={videoInput}
            setVideoInput={setVideoInput}
            generating={generating}
            onProcess={processVideo}
            results={results.filter(r => r.type === 'video')}
            videoOp={videoOp}
            setVideoOp={setVideoOp}
          />
        )}
        {tab === 'assets' && (
          <AssetLibraryPro
            assets={filteredAssets}
            allAssets={assets}
            selected={selectedAsset}
            onSelect={setSelectedAsset}
            onDelete={deleteAsset}
            onPreview={openAssetPreview}
            assetView={assetView}
            setAssetView={setAssetView}
            assetFilter={assetFilter}
            setAssetFilter={setAssetFilter}
            assetCategory={assetCategory}
            setAssetCategory={setAssetCategory}
            previewAsset={previewAsset}
            setPreviewAsset={setPreviewAsset}
          />
        )}
      </div>

      {/* Asset Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewAsset(null)}>
          <div className="bg-panel border border-border rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="font-bold text-text">{previewAsset.name}</h3>
              <button onClick={() => setPreviewAsset(null)} className="p-2 bg-bg border border-border rounded-lg hover:bg-bg-elev"><XCircle size={20} /></button>
            </div>
            <div className="p-4 overflow-auto">
              {previewAsset.ext && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(previewAsset.ext) ? (
                <img src={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} alt={previewAsset.name} className="max-w-full max-h-[70vh] object-contain" />
              ) : previewAsset.ext && ['.obj', '.gltf', '.glb'].includes(previewAsset.ext) ? (
                <ModelPreviewInline url={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} />
              ) : previewAsset.ext && ['.mp4', '.webm', '.mov'].includes(previewAsset.ext) ? (
                <video src={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} controls className="max-w-full max-h-[70vh]" />
              ) : (
                <div className="flex flex-col items-center justify-center gap-4 h-64 text-text-muted">
                  <FileText size={64} />
                  <p>Preview não disponível para este tipo de arquivo</p>
                  <a href={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} target="_blank" className="btn-primary">Baixar Arquivo</a>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-border flex gap-2 justify-end">
              <a href={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} target="_blank" className="btn-secondary"><ExternalLink size={14} className="mr-1" /> Abrir Original</a>
              <a href={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} download className="btn-primary"><Download size={14} className="mr-1" /> Baixar</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModelPreviewInline({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<{ dispose: () => void } | null>(null);

  useEffect(() => {
    let mounted = true;
    const initViewer = async () => {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
        const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

        if (viewerRef.current) viewerRef.current.dispose();

        const container = containerRef.current;
        if (!container) return;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x09090f);
        const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
        camera.position.set(0, 1, 3);

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.setPixelRatio(window.devicePixelRatio);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        container.innerHTML = '';
        container.appendChild(renderer.domElement);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;

        const loader = new GLTFLoader();
        const dracoLoader = new DRACOLoader();
        dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
        loader.setDRACOLoader(dracoLoader);

        loader.load(url, (gltf: any) => {
          if (!mounted) return;
          scene.add(gltf.scene);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const fov = camera.fov * (Math.PI / 180);
          let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));
          cameraZ *= 1.5;
          camera.position.set(center.x, center.y, center.z + cameraZ);
          controls.target.set(center.x, center.y, center.z);
          controls.update();
        }, undefined, (err: unknown) => {
          if (!mounted) return;
          console.error('Erro ao carregar modelo:', err);
        });

        const animate = () => {
          if (!mounted || !viewerRef.current) return;
          requestAnimationFrame(animate);
          controls.update();
          renderer.render(scene, camera);
        };
        animate();

        viewerRef.current = { dispose: () => { renderer.dispose(); controls.dispose(); } };
      } catch (err: any) {
        console.error('Erro ao inicializar Three.js:', err);
      }
    };
    initViewer();
    return () => { mounted = false; if (viewerRef.current) viewerRef.current.dispose(); };
  }, [url]);

  return <div ref={containerRef} className="w-full h-96" style={{ minHeight: 300 }} />;
}

function ImageGeneratorPro({ prompt, setPrompt, generating, onGenerate, results, imageSize, setImageSize, imageStyle, setImageStyle }: any) {
  const sizes = ['512x512', '768x768', '1024x1024', '1024x1792', '1792x1024'];
  const styles = [
    { id: 'photorealistic', label: 'Fotorrealista', icon: <Image size={16} /> },
    { id: 'artistic', label: 'Artístico', icon: <Palette size={16} /> },
    { id: 'anime', label: 'Anime', icon: <Sparkles size={16} /> },
    { id: '3d', label: '3D Render', icon: <Box size={16} /> },
    { id: 'sketch', label: 'Sketch', icon: <FileText size={16} /> },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 bg-panel border border-border rounded-xl p-4 flex flex-col">
        <h3 className="font-bold text-text mb-4 flex items-center gap-2"><Sparkles size={18} className="text-purple" /> Gerar Imagem</h3>
        
        <div className="mb-4">
          <label className="block text-xs text-text-muted mb-1">Tamanho</label>
          <select value={imageSize} onChange={e => setImageSize(e.target.value)} className="w-full input-sm bg-bg border border-border rounded text-text">
            {sizes.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        
        <div className="mb-4">
          <label className="block text-xs text-text-muted mb-1">Estilo</label>
          <div className="grid grid-cols-2 gap-2">
            {styles.map(s => (
              <button
                key={s.id}
                onClick={() => setImageStyle(s.id)}
                className={`p-2 rounded-lg text-left transition-colors ${imageStyle === s.id ? 'bg-purple-600/20 border border-purple-500/30' : 'bg-bg border border-border hover:border-purple-500/50'}`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{s.icon}</div>
                  <span className="font-medium text-sm">{s.label}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="Descreva a imagem desejada...&#10;Ex: 'Uma paisagem cyberpunk ao pôr do sol, neon roxo e azul, fotorrealista, 8k'"
          className="flex-1 bg-bg border border-border rounded-lg p-3 text-text text-sm resize-none outline-none focus:border-purple-500 font-mono"
          rows={6}
        />
        <div className="flex gap-2 mt-3">
          <button onClick={onGenerate} disabled={generating || !prompt.trim()} className="flex-1 btn-primary">
            {generating ? <span className="flex items-center justify-center gap-2"><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Gerando...</span> : <span className="flex items-center justify-center gap-2"><Zap size={16} /> Gerar Imagem</span>}
          </button>
        </div>
        <div className="mt-4 p-3 bg-bg-elev rounded-lg text-[11px] text-text-muted">
          <p className="font-medium mb-1">Dicas:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Seja específico: estilo, iluminação, composição</li>
            <li>Use referências: "no estilo de...", "iluminação tipo..."</li>
            <li>Tamanhos: quadrado (1:1), retrato (9:16), paisagem (16:9)</li>
          </ul>
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text">Resultados Recentes</h3>
          {results.length > 0 && (
            <button onClick={() => {}} className="btn-sm btn-secondary">Exportar Todos</button>
          )}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
            <Image size={48} className="opacity-30" />
            <p>Nenhuma imagem gerada ainda</p>
            <p className="text-xs">Configure tamanho, estilo e prompt, depois clique em Gerar</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative bg-panel border border-border rounded-lg overflow-hidden">
                <div className="aspect-square bg-bg-elev relative overflow-hidden">
                  {r.thumb ? (
                    <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                   ) : (
                      <div className="w-full h-full flex items-center justify-center text-text-dim"><Box size={32} /></div>
                    )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Abrir</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-panel text-white rounded text-xs font-medium border border-border"><Download size={12} className="mr-1" /> Baixar</a>
                  </div>
                  <div className="absolute bottom-2 left-2 right-2 flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                    {r.metadata?.style && <span className="px-1.5 py-0.5 bg-black/70 text-white rounded text-[9px]">{r.metadata.style}</span>}
                    {r.metadata?.size && <span className="px-1.5 py-0.5 bg-black/70 text-white rounded text-[9px]">{r.metadata.size}</span>}
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text truncate" title={r.prompt}>{r.prompt}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TextureGeneratorPro({ generating, onGenerate, results, textureType, setTextureType }: any) {
  const textureTypes = [
    { id: 'metal', label: 'Metal', desc: 'Superfícies metálicas', icon: <Gem size={20} /> },
    { id: 'wood', label: 'Madeira', desc: 'Grãos e veios naturais', icon: <Box size={20} /> },
    { id: 'stone', label: 'Pedra', desc: 'Rochas e minerais', icon: <Triangle size={20} /> },
    { id: 'fabric', label: 'Tecido', desc: 'Tecidos e tramas', icon: <LayersIcon size={20} /> },
    { id: 'ground', label: 'Solo', desc: 'Terra, grama, areia', icon: <Circle size={20} /> },
    { id: 'scifi', label: 'Sci-Fi', desc: 'Painéis futuristas', icon: <Cpu size={20} /> },
  ];

  const maps = ['albedo', 'normal', 'roughness', 'metalness', 'ao', 'height'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Palette size={18} className="text-purple" /> Texturas PBR</h3>
        <p className="text-sm text-text-muted mb-4">Gere texturas procedurais tileáveis 512x512 com 6 mapas PBR.</p>
        <div className="grid grid-cols-2 gap-2">
          {textureTypes.map(t => (
            <button
              key={t.id}
              onClick={() => { setTextureType(t.id); onGenerate(t.id); }}
              disabled={generating}
              className={`p-3 rounded-lg text-left transition-colors ${textureType === t.id ? 'bg-purple-600/20 border-purple-500/30' : 'bg-bg border-border hover:border-purple-500/50'}`}
              title={t.desc}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{t.icon}</div>
                <span className="font-medium text-text">{t.label}</span>
              </div>
              <div className="text-[11px] text-text-muted">{t.desc}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 p-3 bg-bg-elev rounded-lg text-[11px] text-text-muted">
          <p className="font-medium mb-1">Mapas gerados:</p>
          <div className="flex flex-wrap gap-1">
            {maps.map(m => <span key={m} className="px-1.5 py-0.5 bg-bg border border-border rounded text-xs">{m}</span>)}
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text">Texturas Geradas</h3>
          {results.length > 0 && (
            <button className="btn-sm btn-secondary">Exportar ZIP</button>
          )}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
            <Palette size={48} className="opacity-30" />
            <p>Nenhuma textura gerada</p>
            <p className="text-xs">Selecione um tipo acima para gerar mapas PBR completos</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative bg-panel border border-border rounded-lg overflow-hidden">
                <div className="aspect-square bg-bg-elev relative overflow-hidden">
                  {r.thumb ? (
                    <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-text-dim"><Layers size={32} /></div>
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Ver</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-panel text-white rounded text-xs font-medium border border-border"><Download size={12} className="mr-1" /> ZIP</a>
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text truncate">{r.prompt}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {maps.map(m => <span key={m} className="px-1 py-0.5 bg-bg-elev text-[9px] text-text-muted rounded">{m}</span>)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ModelGeneratorPro({ generating, onGenerate, results, modelShape, setModelShape }: any) {
  const shapes = [
    { id: 'cube', label: 'Cubo', icon: <Box size={20} />, desc: '6 faces, 8 vértices' },
    { id: 'sphere', label: 'Esfera', icon: <Circle size={20} />, desc: 'Geodésica, subdivisível' },
    { id: 'pyramid', label: 'Pirâmide', icon: <Triangle size={20} />, desc: 'Base quadrada, 4 faces' },
    { id: 'dragon_egg', label: 'Ovo de Dragão', icon: <Gem size={20} />, desc: 'Forma orgânica complexa' },
    { id: 'torus', label: 'Torus', icon: <RotateCcw size={20} />, desc: 'Anel 3D paramétrico' },
    { id: 'capsule', label: 'Cápsula', icon: <Capsule size={20} />, desc: 'Cilindro com extremidades arredondadas' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Box size={18} className="text-purple" /> Modelos 3D Procedurais</h3>
        <p className="text-sm text-text-muted mb-4">Gere modelos .obj/.gltf básicos com preview Three.js integrado.</p>
        <div className="space-y-2">
          {shapes.map(s => (
            <button
              key={s.id}
              onClick={() => { setModelShape(s.id); onGenerate(s.id); }}
              disabled={generating}
              className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${modelShape === s.id ? 'bg-purple-600/20 border-purple-500/30' : 'bg-bg border-border hover:border-purple-500/50'}`}
            >
              <div className="w-10 h-10 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{s.icon}</div>
              <div>
                <div className="font-medium text-text">{s.label}</div>
                <div className="text-[11px] text-text-muted">{s.desc}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="mt-4 p-3 bg-bg-elev rounded-lg text-[11px] text-text-muted">
          <p className="font-medium mb-1">Formatos:</p>
          <div className="flex flex-wrap gap-1">
            <span className="px-1.5 py-0.5 bg-bg border border-border rounded text-xs">.obj</span>
            <span className="px-1.5 py-0.5 bg-bg border border-border rounded text-xs">.gltf</span>
            <span className="px-1.5 py-0.5 bg-bg border border-border rounded text-xs">.glb</span>
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text">Modelos Gerados</h3>
          {results.length > 0 && (
            <button className="btn-sm btn-secondary">Exportar Todos</button>
          )}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
            <Box size={48} className="opacity-30" />
            <p>Nenhum modelo gerado</p>
            <p className="text-xs">Selecione uma forma acima para gerar modelo 3D com preview</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative bg-panel border border-border rounded-lg overflow-hidden">
                <div className="aspect-square bg-bg-elev relative overflow-hidden flex items-center justify-center">
                  {r.thumb ? (
                    <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <Box size={48} className="text-purple-400/50" />
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-4">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Ver 3D</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-panel text-white rounded text-xs font-medium border border-border"><Download size={12} className="mr-1" /> .obj</a>
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text truncate">{r.prompt}</p>
                  <span className="text-[10px] text-text-dim px-1.5 py-0.5 rounded bg-bg-elev">{r.metadata?.shape || 'unknown'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function VideoProcessorPro({ videoInput, setVideoInput, generating, onProcess, results, videoOp, setVideoOp }: any) {
  const operations = [
    { id: 'convert', label: 'Converter', desc: 'Alterar formato/codec (mp4, webm, mov)', icon: <RotateCcw size={18} /> },
    { id: 'resize', label: 'Redimensionar', desc: '1280x720, 1920x1080, 3840x2160', icon: <Maximize2 size={18} /> },
    { id: 'extract_audio', label: 'Extrair Áudio', desc: 'Somente áudio (mp3, wav, ogg)', icon: <Music size={18} /> },
    { id: 'thumbnail', label: 'Thumbnail', desc: 'Extrair frame como imagem', icon: <Image size={18} /> },
    { id: 'gif', label: 'Para GIF', desc: 'Converter para GIF animado', icon: <Video size={18} /> },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Video size={18} className="text-purple" /> Processamento de Vídeo</h3>
        <p className="text-sm text-text-muted mb-4">Requer FFmpeg (via imageio_ffmpeg v9.0.2).</p>
        <div className="mb-4">
          <label className="block text-xs text-text-muted mb-1">Arquivo de entrada (relativo ao workspace)</label>
          <input
            value={videoInput}
            onChange={e => setVideoInput(e.target.value)}
            placeholder="assets/video.mp4"
            className="w-full input-sm bg-bg border border-border rounded text-text"
          />
        </div>
        <div className="space-y-2">
          {operations.map(op => (
            <button
              key={op.id}
              onClick={() => { setVideoOp(op.id); onProcess(op.id); }}
              disabled={generating || !videoInput.trim()}
              className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${videoOp === op.id ? 'bg-purple-600/20 border-purple-500/30' : 'bg-bg border-border hover:border-purple-500/50'} disabled:opacity-50`}
            >
              <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{op.icon}</div>
              <div className="flex-1">
                <div className="font-medium text-text">{op.label}</div>
                <div className="text-[11px] text-text-muted">{op.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text">Vídeos Processados</h3>
          {results.length > 0 && (
            <button className="btn-sm btn-secondary">Limpar Lista</button>
          )}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
            <Video size={48} className="opacity-30" />
            <p>Nenhum vídeo processado</p>
            <p className="text-xs">Informe o arquivo e selecione uma operação</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group bg-panel border border-border rounded-lg p-4">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400"><Video size={28} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-text truncate">{r.prompt}</p>
                    <p className="text-xs text-text-muted font-mono">{r.metadata?.input || r.url}</p>
                  </div>
                  <div className="flex gap-2">
                    <a href={r.url} target="_blank" className="btn-sm btn-secondary"><Eye size={12} className="mr-1" /> Abrir</a>
                    <a href={r.url} download className="btn-sm btn-secondary"><Download size={12} className="mr-1" /> Baixar</a>
                  </div>
                </div>
                <div className="mt-2 text-[10px] text-text-dim">
                  Operação: {r.metadata?.op || 'unknown'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AssetLibraryPro({ assets, allAssets, selected, onSelect, onDelete, onPreview, assetView, setAssetView, assetFilter, setAssetFilter, assetCategory, setAssetCategory, previewAsset, setPreviewAsset }: any) {
  const categories = ['all', 'image', 'texture', 'model', 'video', 'audio', 'document', 'geral'];

  const stats = {
    total: allAssets.length,
    images: allAssets.filter((a: any) => a.category === 'image').length,
    textures: allAssets.filter((a: any) => a.category === 'texture').length,
    models: allAssets.filter((a: any) => a.category === 'model').length,
    videos: allAssets.filter((a: any) => a.category === 'video').length,
    size: allAssets.reduce((sum: number, a: any) => sum + (a.bytes || 0), 0),
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="flex flex-col h-full">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-4 p-3 bg-bg-elev border border-border rounded-lg">
        <div className="text-center p-2"><div className="text-xl font-bold text-purple">{stats.total}</div><div className="text-[10px] text-text-muted">Total</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-blue">{stats.images}</div><div className="text-[10px] text-text-muted">Imagens</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-green">{stats.textures}</div><div className="text-[10px] text-text-muted">Texturas</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-purple">{stats.models}</div><div className="text-[10px] text-text-muted">Modelos</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-amber">{stats.videos}</div><div className="text-[10px] text-text-muted">Vídeos</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-text">{formatBytes(stats.size)}</div><div className="text-[10px] text-text-muted">Tamanho</div></div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            value={assetFilter}
            onChange={e => setAssetFilter(e.target.value)}
            placeholder="Filtrar por nome..."
            className="w-full pl-8 pr-4 py-2 input-sm bg-bg border border-border rounded text-text"
          />
        </div>
        <select
          value={assetCategory}
          onChange={e => setAssetCategory(e.target.value)}
          className="input-sm bg-bg border border-border rounded text-text min-w-[140px]"
        >
          {categories.map(c => <option key={c} value={c}>{c === 'all' ? 'Todas' : c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
        </select>
        <div className="flex gap-1 ml-auto">
          <button onClick={() => setAssetView('grid')} className={`p-2 rounded-lg ${assetView === 'grid' ? 'bg-purple-600/20 text-purple-300' : 'bg-bg border border-border hover:border-purple-500/50'}`} title="Grade"><Grid size={16} /></button>
          <button onClick={() => setAssetView('list')} className={`p-2 rounded-lg ${assetView === 'list' ? 'bg-purple-600/20 text-purple-300' : 'bg-bg border border-border hover:border-purple-500/50'}`} title="Lista"><List size={16} /></button>
        </div>
      </div>

      {/* Assets Grid/List */}
      {assets.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
          <FileText size={48} className="opacity-30" />
          <p>{allAssets.length === 0 ? 'Biblioteca vazia' : 'Nenhum asset encontrado'}</p>
          <p className="text-xs">Gere assets nas outras abas para preencher a biblioteca</p>
        </div>
      ) : (
        <div className="flex-1 overflow-auto">
          {assetView === 'grid' ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {assets.map((a: any) => (
                <AssetCard key={a.id} asset={a} selected={selected?.id === a.id} onSelect={onSelect} onPreview={onPreview} onDelete={onDelete} />
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {assets.map((a: any) => (
                <AssetRow key={a.id} asset={a} selected={selected?.id === a.id} onSelect={onSelect} onPreview={onPreview} onDelete={onDelete} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AssetCard({ asset, selected, onSelect, onPreview, onDelete }: any) {
  return (
    <div
      onClick={() => onSelect(asset)}
      onDoubleClick={() => onPreview(asset)}
      className={`relative group bg-panel border border-border rounded-lg overflow-hidden transition-all ${selected ? 'ring-2 ring-purple-500 bg-purple-600/10' : ''}`}
    >
      <div className="aspect-square bg-bg-elev relative overflow-hidden">
        {asset.ext && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(asset.ext) ? (
          <>
            <img src={`/api/fs/read?path=${encodeURIComponent(asset.path || '')}`} alt={asset.name} className="w-full h-full object-cover" loading="lazy" onError={(e: React.SyntheticEvent<HTMLImageElement>) => { const img = e.currentTarget; img.style.display = 'none'; const next = img.nextElementSibling as HTMLElement; if (next) next.style.display = 'flex'; }} />
            <div className="w-full h-full flex items-center justify-center text-text-dim" style={{ display: 'none' }}><FileText size={32} /></div>
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-text-dim">
            {['.obj', '.gltf', '.glb'].includes(asset.ext) && <Box size={32} />}
            {['.mp4', '.webm', '.mov'].includes(asset.ext) && <Video size={32} />}
            {['.mp3', '.wav', '.ogg'].includes(asset.ext) && <Music size={32} />}
            {['.pdf', '.txt', '.md'].includes(asset.ext) && <FileText size={32} />}
            {!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.obj', '.gltf', '.glb', '.mp4', '.webm', '.mov', '.mp3', '.wav', '.ogg', '.pdf', '.txt', '.md'].includes(asset.ext) && <LayersIcon size={32} />}
          </div>
        )}
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
          <button onClick={(e) => { e.stopPropagation(); onPreview(asset); }} className="p-1.5 bg-purple-600/80 text-white rounded hover:bg-purple-600" title="Preview"><Eye size={12} /></button>
          <button onClick={(e) => { e.stopPropagation(); onDelete(asset.id); }} className="p-1.5 bg-rose-600/80 text-white rounded hover:bg-rose-600" title="Excluir"><Trash2 size={12} /></button>
        </div>
        <div className="absolute bottom-2 left-2 right-2 flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="px-1.5 py-0.5 bg-black/70 text-white rounded text-[9px]">{asset.category}</span>
        </div>
      </div>
      <div className="p-2">
        <p className="text-xs text-text truncate" title={asset.name}>{asset.name}</p>
        <div className="flex items-center gap-1 mt-1">
          <span className="text-[10px] text-text-dim font-mono">{(asset.bytes / 1024).toFixed(1)} KB</span>
        </div>
      </div>
    </div>
  );
}

function AssetRow({ asset, selected, onSelect, onPreview, onDelete }: any) {
  return (
    <div
      onClick={() => onSelect(asset)}
      onDoubleClick={() => onPreview(asset)}
      className={`flex items-center gap-3 p-2 bg-panel border border-border rounded-lg transition-all ${selected ? 'ring-2 ring-purple-500 bg-purple-600/10' : 'hover:bg-bg-elev'}`}
    >
      <div className="w-10 h-10 rounded-lg bg-bg-elev flex items-center justify-center text-text-dim shrink-0">
        {asset.ext && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(asset.ext) && <Image size={20} />}
        {['.obj', '.gltf', '.glb'].includes(asset.ext) && <Box size={20} />}
        {['.mp4', '.webm', '.mov'].includes(asset.ext) && <Video size={20} />}
        {['.mp3', '.wav', '.ogg'].includes(asset.ext) && <Music size={20} />}
        {['.pdf', '.txt', '.md'].includes(asset.ext) && <FileText size={20} />}
        {!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.obj', '.gltf', '.glb', '.mp4', '.webm', '.mov', '.mp3', '.wav', '.ogg', '.pdf', '.txt', '.md'].includes(asset.ext) && <LayersIcon size={20} />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text truncate">{asset.name}</p>
        <div className="flex items-center gap-2 text-[10px] text-text-muted">
          <span className="px-1.5 py-0.5 bg-bg-elev rounded">{asset.category}</span>
          <span className="font-mono">{(asset.bytes / 1024).toFixed(1)} KB</span>
          <span>{asset.modified ? new Date(asset.modified).toLocaleDateString('pt-BR') : ''}</span>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={(e) => { e.stopPropagation(); onPreview(asset); }} className="p-1.5 bg-purple-600/20 text-purple-300 rounded hover:bg-purple-600/30" title="Preview"><Eye size={14} /></button>
        <button onClick={(e) => { e.stopPropagation(); onDelete(asset.id); }} className="p-1.5 bg-rose-600/20 text-rose-300 rounded hover:bg-rose-600/30" title="Excluir"><Trash2 size={14} /></button>
      </div>
    </div>
  );
}

// Icon components
function Search({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>;
}
function Grid({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>;
}
function List({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="18"/></svg>;
}
function Capsule({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12 3v18"/><path d="M3 12h18"/><circle cx="12" cy="12" r="10"/></svg>;
}
export function ModelsView() {
  const [providers, setProviders] = useState<Record<string, any>>({});
  useEffect(() => { api<any>('/api/providers/optimized').then(d => setProviders(d.providers || {})).catch(() => {}); }, []);
  const ks = Object.keys(providers);
  return (
    <div className="h-full overflow-auto p-4 bg-bg">
      <h2 className="text-text font-bold mb-3">Provedores de IA</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {ks.map(k => { const p = providers[k]; return (
          <div key={k} className="bg-panel border border-border rounded-md p-3">
            <div className="flex justify-between items-center">
              <span className="font-bold text-sm">{p.label || k}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${p.configured ? 'bg-emerald/15 text-emerald' : 'bg-text-dim/15 text-text-muted'}`}>{p.configured ? 'configurado' : 'sem chave'}</span>
            </div>
            <div className="text-[11px] text-text-dim mt-1">{p.free ? 'Gratuito' : 'Pago'} • {p.knownLimit || ''}</div>
            <div className="text-[11px] text-text-muted mt-0.5">modelo: {p.defaultModel || '—'}</div>
          </div>
        ); })}
      </div>
    </div>
  );
}

export function AuditView() {
  const [data, setData] = useState<any>(null);
  const load = () => api<any>('/api/audit?limit=20').then(setData).catch(e => setData({ error: e.message }));
  useEffect(() => { load(); }, []);
  return (
    <div className="h-full overflow-auto p-4 bg-bg">
      <div className="flex items-center justify-between mb-3"><h2 className="text-text font-bold">Logs de Auditoria</h2><button onClick={load} className="px-3 py-1.5 rounded-sm bg-panel border border-border text-xs">Atualizar</button></div>
      <pre className="text-[11px] text-text-muted bg-panel border border-border rounded-md p-3 overflow-auto">{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}

export function SettingsView() {
  return <div className="h-full overflow-auto p-4 bg-bg"><h2 className="text-text font-bold mb-3">Configurações</h2><p className="text-text-muted text-sm">Preferências de layout, provedores e autonomia.</p></div>;
}

export function GameEngineView() {
  const [engines, setEngines] = useState<any>({});
  const [tools, setTools] = useState<any>({});
  const [systems, setSystems] = useState<string[]>([]);
  const [generatedCode, setGeneratedCode] = useState<string>('');
  const [selectedSystem, setSelectedSystem] = useState<string>('');
  const [selectedEngine, setSelectedEngine] = useState<string>('roblox');
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [projectStructure, setProjectStructure] = useState<any>(null);
  const [rojoStatus, setRojoStatus] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'generate' | 'project' | 'rojo' | 'templates'>('generate');
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    loadEngines();
    loadSystems();
    loadProjectStructure();
    loadRojoStatus();
  }, []);

  const loadEngines = async () => {
    try {
      const d = await api<any>('/api/game/engines');
      setEngines(d.engines || {});
      setTools(d.tools || {});
    } catch {}
  };

  const loadSystems = async () => {
    try {
      const d = await api<any>('/api/game/systems');
      setSystems(d.systems || []);
    } catch {}
  };

  const loadProjectStructure = async () => {
    try {
      const d = await api<any>('/api/game/project');
      setProjectStructure(d.structure || null);
    } catch {}
  };

  const loadRojoStatus = async () => {
    try {
      const d = await api<any>('/api/game/rojo/status');
      setRojoStatus(d);
    } catch {}
  };

  const generateSystem = async (systemId: string) => {
    setSelectedSystem(systemId);
    setGeneratedCode('Gerando...');
    setValidationResult(null);
    try {
      const res = await api<any>('/api/game/generate', {
        method: 'POST',
        body: JSON.stringify({ systemId, engine: selectedEngine })
      });
      if (res.code) {
        setGeneratedCode(res.code);
      } else {
        setGeneratedCode('Erro: ' + (res.error || 'Falha na geração'));
      }
    } catch (err: any) {
      setGeneratedCode('Erro: ' + (err?.message || String(err)));
    }
  };

  const validateCode = async () => {
    if (!generatedCode.trim() || generatedCode.startsWith('Erro:')) return;
    setValidating(true);
    setValidationResult(null);
    try {
      const res = await api<any>('/api/game/validate', {
        method: 'POST',
        body: JSON.stringify({ code: generatedCode, engine: selectedEngine })
      });
      setValidationResult(res);
    } catch (err: any) {
      setValidationResult({ ok: false, error: err?.message || String(err) });
    } finally {
      setValidating(false);
    }
  };

  const saveToFile = async () => {
    if (!generatedCode.trim() || generatedCode.startsWith('Erro:')) return;
    const system = systems.find(s => s === selectedSystem) || selectedSystem;
    const ext = selectedEngine === 'roblox' ? '.luau' : selectedEngine === 'unity' ? '.cs' : selectedEngine === 'godot' ? '.gd' : selectedEngine === 'unreal' ? '.cpp' : '.js';
    const path = `src/${system}${ext}`;
    try {
      await api('/api/fs/write', {
        method: 'POST',
        body: JSON.stringify({ path, content: generatedCode })
      });
      alert('Salvo em: ' + path);
      loadProjectStructure();
    } catch (err: any) {
      alert('Erro ao salvar: ' + (err?.message || String(err)));
    }
  };

  const runRojoBuild = async () => {
    try {
      const res = await api<any>('/api/game/rojo/build', { method: 'POST' });
      alert(res.message || 'Build completed');
      loadRojoStatus();
    } catch (err: any) {
      alert('Erro no build: ' + (err?.message || String(err)));
    }
  };

  const runRojoServe = async () => {
    try {
      const res = await api<any>('/api/game/rojo/serve', { method: 'POST' });
      alert(res.message || 'Rojo serve started');
      loadRojoStatus();
    } catch (err: any) {
      alert('Erro no serve: ' + (err?.message || String(err)));
    }
  };

  const createRojoProject = async () => {
    try {
      const res = await api<any>('/api/game/rojo/init', { method: 'POST' });
      alert(res.message || 'Projeto Rojo criado');
      loadRojoStatus();
      loadProjectStructure();
    } catch (err: any) {
      alert('Erro ao criar projeto: ' + (err?.message || String(err)));
    }
  };

  const engineCards = Object.entries(engines).map(([id, eng]: [string, any]) => (
    <div key={id} className={`bg-panel border border-border rounded-lg p-4 flex flex-col ${selectedEngine === id ? 'ring-2 ring-purple-500' : ''}`} onClick={() => setSelectedEngine(id)}>
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${eng.status === 'verified' ? 'bg-emerald/20' : 'bg-amber/20'}`}>
          {id === 'roblox' && <Monitor size={24} className={eng.status === 'verified' ? 'text-emerald' : 'text-amber'} />}
          {id === 'unity' && <Triangle size={24} className={eng.status === 'verified' ? 'text-emerald' : 'text-amber'} />}
          {id === 'godot' && <Gem size={24} className={eng.status === 'verified' ? 'text-emerald' : 'text-amber'} />}
          {id === 'unreal' && <Cpu size={24} className={eng.status === 'verified' ? 'text-emerald' : 'text-amber'} />}
          {id === 'web' && <Globe size={24} className={eng.status === 'verified' ? 'text-emerald' : 'text-amber'} />}
        </div>
        <div className="flex-1">
          <h4 className="font-bold text-text">{eng.name}</h4>
          <span className={`text-[11px] px-2 py-0.5 rounded-full ${eng.status === 'verified' ? 'bg-emerald/15 text-emerald' : 'bg-amber/15 text-amber'}`}>
            {eng.status === 'verified' ? 'Verificado' : 'Template Only'}
          </span>
        </div>
      </div>
      <div className="flex gap-1.5 text-[10px] text-text-dim mb-3">
        {eng.toolchain && Object.entries(eng.toolchain).map(([tool, available]: [string, any]) => (
          <span key={tool} className={`px-1.5 py-0.5 rounded ${available ? 'bg-emerald/15 text-emerald' : 'bg-rose/15 text-rose'}`}>
            {tool}: {available ? '✓' : '✗'}
          </span>
        ))}
      </div>
      <div className="mt-auto pt-3 border-t border-border">
        <select
          value={selectedSystem === id ? selectedSystem : ''}
          onChange={e => { if (e.target.value) generateSystem(e.target.value); }}
          className="w-full input-sm bg-bg border border-border rounded text-text"
        >
          <option value="">Selecione um sistema...</option>
          {systems.filter(s => {
            const map: Record<string, string[]> = {
              roblox: ['combat', 'inventory', 'npc', 'quest', 'economy', 'save', 'ui', 'vfx', 'multiplayer', 'progression', 'leaderboard', 'shop', 'crafting', 'fishing', 'mining', 'farming', 'housing', 'vehicles', 'pets', 'achievements'],
              unity: ['movement', 'combat', 'inventory', 'dialogue', 'quest', 'save', 'ui', 'audio', 'particles', 'ai'],
              godot: ['movement', 'combat', 'inventory', 'dialogue', 'save', 'ui', 'signals', 'resources', 'autoload'],
              unreal: ['character', 'combat', 'inventory', 'ai', 'save', 'ui', 'animation', 'networking'],
              web: ['game-loop', 'input', 'rendering', 'physics', 'audio', 'assets', 'networking', 'ui']
            };
            return map[id]?.includes(s);
          }).map(s => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>
    </div>
  ));

  const templates = [
    { id: 'obstacle_course', label: 'Obby (Parkour)', engine: 'roblox', desc: 'Sistema completo de checkpoints, leaderboards e efeitos', icon: RotateCcw },
    { id: 'tycoon', label: 'Tycoon', engine: 'roblox', desc: 'Base de tycoon com droppers, upgrades e save', icon: Box },
    { id: 'rpg_combat', label: 'RPG Combat', engine: 'roblox', desc: 'Sistema de combate por turnos com classes e skills', icon: Zap },
    { id: 'fps_framework', label: 'FPS Framework', engine: 'roblox', desc: 'Sistema de tiro em primeira pessoa com armas', icon: Target },
    { id: 'simulator', label: 'Simulator', engine: 'roblox', desc: 'Framework de clicker/simulator com rebirth', icon: MousePointer },
    { id: 'tower_defense', label: 'Tower Defense', engine: 'roblox', desc: 'Torres, inimigos, waves e economia', icon: Shield },
    { id: 'platformer_2d', label: '2D Platformer', engine: 'unity', desc: 'Movimento, pulo, inimigos, collectibles', icon: Laptop },
    { id: 'top_down_rpg', label: 'Top-Down RPG', engine: 'godot', desc: 'Tilemaps, diálogos, inventário, quests', icon: Smartphone },
    { id: 'multiplayer_lobby', label: 'Multiplayer Lobby', engine: 'web', desc: 'Matchmaking, salas, chat, sincronização', icon: Users },
  ];

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elev border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center text-white font-bold">◇</div>
          <div>
            <h2 className="font-bold text-text">Game Development Studio</h2>
            <p className="text-[11px] text-text-muted">Geração de sistemas, projeto Rojo, templates e validação Luau</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[10px]">
          <span className={`px-2 py-0.5 rounded-full ${selectedEngine === 'roblox' ? 'bg-purple/15 text-purple' : 'bg-text-dim/15 text-text-dim'}`}>Luau (Roblox)</span>
          <span className={`px-2 py-0.5 rounded-full ${selectedEngine === 'unity' ? 'bg-purple/15 text-purple' : 'bg-text-dim/15 text-text-dim'}`}>C# (Unity)</span>
          <span className={`px-2 py-0.5 rounded-full ${selectedEngine === 'godot' ? 'bg-purple/15 text-purple' : 'bg-text-dim/15 text-text-dim'}`}>GDScript (Godot)</span>
          <span className={`px-2 py-0.5 rounded-full ${selectedEngine === 'unreal' ? 'bg-purple/15 text-purple' : 'bg-text-dim/15 text-text-dim'}`}>C++ (Unreal)</span>
          <span className={`px-2 py-0.5 rounded-full ${selectedEngine === 'web' ? 'bg-purple/15 text-purple' : 'bg-text-dim/15 text-text-dim'}`}>JS (Web)</span>
        </div>
      </div>

      {/* Engine Selector */}
      <div className="px-4 py-2 bg-bg-elev/50 border-b border-border shrink-0">
        <div className="flex gap-2 overflow-x-auto">
          {Object.entries(engines).map(([id, eng]: [string, any]) => (
            <button
              key={id}
              onClick={() => setSelectedEngine(id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${selectedEngine === id ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30' : 'text-text-muted hover:text-text hover:bg-panel'}`}
            >
              {id === 'roblox' && <Monitor size={16} />}
              {id === 'unity' && <Triangle size={16} />}
              {id === 'godot' && <Gem size={16} />}
              {id === 'unreal' && <Cpu size={16} />}
              {id === 'web' && <Globe size={16} />}
              {eng.name}
              {eng.status === 'verified' && <span className="px-1.5 py-0.5 bg-emerald/15 text-emerald text-[9px] rounded">✓</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Main Tabs */}
      <div className="flex gap-0.5 px-3 py-2 bg-bg-elev/50 border-b border-border shrink-0 overflow-x-auto">
        {[
          { id: 'generate' as const, icon: <Zap size={16} />, label: 'Gerar Sistema' },
          { id: 'templates' as const, icon: <Box size={16} />, label: 'Templates' },
          { id: 'project' as const, icon: <FolderTree size={16} />, label: 'Projeto' },
          { id: 'rojo' as const, icon: <Wrench size={16} />, label: 'Rojo Tools' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${activeTab === t.id ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30' : 'text-text-muted hover:text-text hover:bg-panel'}`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {activeTab === 'generate' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-full">
            {/* Engine Cards */}
            <div className="lg:col-span-1">
              <h3 className="font-bold text-text mb-3">Engines & Sistemas</h3>
              <div className="grid grid-cols-1 gap-3 max-h-[calc(100vh-300px)] overflow-auto">
                {engineCards}
              </div>
            </div>

            {/* Code Editor */}
            <div className="lg:col-span-2 flex flex-col">
              {selectedSystem ? (
                <div className="flex-1 flex flex-col bg-panel border border-border rounded-xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 bg-bg-elev border-b border-border shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-text">{selectedSystem.charAt(0).toUpperCase() + selectedSystem.slice(1)}</span>
                      <span className={`text-[11px] px-2 py-0.5 rounded bg-purple/15 text-purple`}>{selectedEngine === 'roblox' ? '.luau' : selectedEngine === 'unity' ? '.cs' : selectedEngine === 'godot' ? '.gd' : selectedEngine === 'unreal' ? '.cpp' : '.js'}</span>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={validateCode} disabled={validating} className="btn-sm btn-secondary">
                        {validating ? <span className="flex items-center gap-1"><div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" /> Validando...</span> : <><Check size={14} className="mr-1" /> Validar ({selectedEngine === 'roblox' ? 'luau-analyze' : 'compiler'})</>}
                      </button>
                      <button onClick={saveToFile} className="btn-sm btn-primary"><Download size={14} className="mr-1" /> Salvar no Projeto</button>
                    </div>
                  </div>
                  {validationResult && (
                    <div className={`px-4 py-2 text-[11px] border-b border-border ${validationResult.valid ? 'bg-emerald/10 text-emerald' : 'bg-rose/10 text-rose'}`}>
                      {validationResult.valid ? '✓ Código válido' : '✗ Erro: ' + (validationResult.error || validationResult.message || 'desconhecido')}
                      {validationResult.warnings && validationResult.warnings.length > 0 && (
                        <div className="mt-1 text-xs">
                          {validationResult.warnings.map((w: string, i: number) => <div key={i}>⚠ {w}</div>)}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex-1 p-4 overflow-auto">
                    <textarea
                      ref={editorRef}
                      value={generatedCode}
                      onChange={e => setGeneratedCode(e.target.value)}
                      className="w-full h-full bg-bg border border-border rounded-lg p-3 font-mono text-[12px] text-text outline-none focus:border-purple-500 resize-none"
                      spellCheck={false}
                      placeholder={generatedCode.startsWith('Erro:') ? '' : 'Selecione um sistema acima para gerar o código...'}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
                  <Zap size={48} className="opacity-30" />
                  <p>Selecione um sistema no painel à esquerda</p>
                  <p className="text-xs">Ou escolha um template na aba Templates</p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="h-full">
            <h3 className="font-bold text-text mb-4">Templates de Projeto</h3>
            <p className="text-text-muted mb-4">Templates prontos para acelerar o desenvolvimento</p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {templates.map(t => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        onClick={() => { setSelectedEngine(t.engine); generateSystem(t.id); setActiveTab('generate'); }}
                        className="bg-panel border border-border rounded-xl p-4 hover:border-purple-500/50 hover:bg-panel transition-colors h-full flex flex-col"
                      >
                        <div className="flex items-center gap-3 mb-3">
                          <div className="w-12 h-12 rounded-xl bg-purple-600/20 flex items-center justify-center text-purple-400"><Icon size={20} /></div>
                          <div>
                            <h4 className="font-bold text-text">{t.label}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-purple/15 text-purple">{t.engine.toUpperCase()}</span>
                          </div>
                        </div>
                        <p className="text-sm text-text-muted flex-1">{t.desc}</p>
                        <div className="mt-3 pt-3 border-t border-border">
                          <span className="btn-sm btn-primary w-full"><Zap size={12} className="mr-1" /> Gerar Este Template</span>
                        </div>
                      </button>
                    );
                  })}
            </div>
          </div>
        )}

        {activeTab === 'project' && (
          <div className="h-full">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-text">Estrutura do Projeto</h3>
              <button onClick={loadProjectStructure} className="btn-sm btn-secondary"><RefreshCw size={14} className="mr-1" /> Atualizar</button>
            </div>
            {projectStructure ? (
              <div className="bg-panel border border-border rounded-xl overflow-hidden">
                <ProjectTree structure={projectStructure} />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
                <FolderTree size={48} className="opacity-30" />
                <p>Nenhum projeto encontrado</p>
                <p className="text-xs">Crie um projeto Rojo na aba Rojo Tools ou salve arquivos</p>
              </div>
            )}
          </div>
        )}

        {activeTab === 'rojo' && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Rojo Status */}
            <div className="bg-panel border border-border rounded-xl p-4">
              <h3 className="font-bold text-text mb-4 flex items-center gap-2"><Wrench size={18} className="text-purple" /> Status do Rojo</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-bg border border-border rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className={`w-3 h-3 rounded-full ${rojoStatus?.installed ? 'bg-emerald' : 'bg-rose'}`} />
                    <span className="font-medium text-text">Rojo CLI</span>
                  </div>
                  <span className={`text-[11px] font-mono ${rojoStatus?.installed ? 'text-emerald' : 'text-rose'}`}>
                    {rojoStatus?.installed ? `v${rojoStatus.version || 'instalado'}` : 'Não instalado'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-bg border border-border rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className={`w-3 h-3 rounded-full ${rojoStatus?.projectExists ? 'bg-emerald' : 'bg-amber'}`} />
                    <span className="font-medium text-text">Projeto Rojo</span>
                  </div>
                  <span className={`text-[11px] font-mono ${rojoStatus?.projectExists ? 'text-emerald' : 'text-amber'}`}>
                    {rojoStatus?.projectExists ? 'default.project.json encontrado' : 'Não inicializado'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-bg border border-border rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className={`w-3 h-3 rounded-full ${rojoStatus?.serveRunning ? 'bg-emerald animate-pulse' : 'bg-text-dim'}`} />
                    <span className="font-medium text-text">Rojo Serve</span>
                  </div>
                  <span className={`text-[11px] font-mono ${rojoStatus?.serveRunning ? 'text-emerald' : 'text-text-dim'}`}>
                    {rojoStatus?.serveRunning ? `Rodando na porta ${rojoStatus.servePort || 34872}` : 'Parado'}
                  </span>
                </div>
                {rojoStatus?.lastBuild && (
                  <div className="p-3 bg-bg border border-border rounded-lg">
                    <div className="font-medium text-text mb-1">Último Build</div>
                    <div className="text-[11px] text-text-muted">
                      {new Date(rojoStatus.lastBuild).toLocaleString('pt-BR')} • {rojoStatus.buildSuccess ? 'Sucesso' : 'Falhou'}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Rojo Actions */}
            <div className="bg-panel border border-border rounded-xl p-4">
              <h3 className="font-bold text-text mb-4 flex items-center gap-2"><Terminal size={18} className="text-purple" /> Ações Rojo</h3>
              <div className="space-y-3">
                <button onClick={createRojoProject} disabled={rojoStatus?.projectExists} className="w-full btn-primary py-3"><Wrench size={16} className="mr-1" /> Inicializar Projeto Rojo</button>
                <button onClick={runRojoBuild} disabled={!rojoStatus?.projectExists} className="w-full btn-secondary py-3"><Box size={16} className="mr-1" /> Build (rojo build)</button>
                <button onClick={runRojoServe} disabled={!rojoStatus?.projectExists || rojoStatus?.serveRunning} className="w-full btn-secondary py-3"><Play size={16} className="mr-1" /> Serve (rojo serve)</button>
                {rojoStatus?.serveRunning && (
                  <button onClick={() => {}} disabled className="w-full btn-danger py-3"><Square size={16} className="mr-1" /> Parar Serve</button>
                )}
              </div>
              <div className="mt-6 p-3 bg-bg border border-border rounded-lg">
                <h4 className="font-medium text-text mb-2">default.project.json</h4>
                <pre className="text-[10px] text-text-muted overflow-auto max-h-64">{rojoStatus?.projectConfig ? JSON.stringify(rojoStatus.projectConfig, null, 2) : 'Execute "Inicializar Projeto Rojo" para criar'}</pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ProjectTree({ structure }: { structure: any }) {
  const renderNode = (node: any, depth: number = 0) => {
    if (!node) return null;
    const isDir = node.type === 'directory';
    const hasChildren = node.children && node.children.length > 0;
    
    return (
      <div key={node.path} className="select-none">
        <div className="flex items-center gap-1 px-2 py-1" style={{ paddingLeft: `${depth * 16 + 8}px` }}>
          {hasChildren && (
            <span className="text-text-dim cursor-pointer select-none" style={{ width: '16px', display: 'inline-block' }}>
              {node.expanded ? '▼' : '▶'}
            </span>
          )}
          {!hasChildren && <span style={{ width: '16px', display: 'inline-block' }} />}
          <span className={`text-[11px] ${isDir ? 'text-purple' : 'text-text'} font-mono`}>
            {isDir ? <FolderTree size={14} /> : node.ext === '.luau' ? <FileCode size={14} /> : node.ext === '.json' ? <FileText size={14} /> : <FileCode size={14} />}
            {node.name}
          </span>
        </div>
        {hasChildren && node.expanded && (
          <div>{node.children.map((c: any) => renderNode(c, depth + 1))}</div>
        )}
      </div>
    );
  };

  return <div className="p-4 font-mono text-[11px] max-h-[calc(100vh-300px)] overflow-auto">{renderNode(structure)}</div>;
}

export function AutonomousView() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [autonomyLevel, setAutonomyLevel] = useState<string>('HIGH');
  const [approvals, setApprovals] = useState<any[]>([]);
  const [memory, setMemory] = useState<any>(null);
  const [agentPool, setAgentPool] = useState<any[]>([]);
  const [recovery, setRecovery] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'tasks' | 'autonomy' | 'approvals' | 'memory' | 'recovery'>('tasks');

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 5000);
    return () => clearInterval(id);
  }, []);

  const loadAll = async () => {
    try {
      const [t, a, m, p, r] = await Promise.all([
        api<any>('/api/tasks').catch(() => ({})),
        api<any>('/api/autonomy').catch(() => ({})),
        api<any>('/api/shared-memory').catch(() => ({})),
        api<any>('/api/agents/pool').catch(() => ({})),
        api<any>('/api/tasks/recovery').catch(() => ({}))
      ]);
      setTasks(t.tasks || []);
      setAutonomyLevel(a.level || 'HIGH');
      setMemory(m.memory || null);
      setAgentPool(p.agents || []);
      setRecovery(r);
    } catch {}
  };

  const setAutonomy = async (level: string) => {
    setLoading(true);
    try {
      await api('/api/autonomy', { method: 'POST', body: JSON.stringify({ level }) });
      setAutonomyLevel(level);
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setLoading(false);
    }
  };

  const recoverTasks = async () => {
    setLoading(true);
    try {
      const res = await api<any>('/api/tasks/recover', { method: 'POST' });
      setRecovery(res);
      loadAll();
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    } finally {
      setLoading(false);
    }
  };

  const approveTask = async (approvalId: string, approved: boolean) => {
    try {
      await api(`/api/approvals/${approvalId}`, { method: 'POST', body: JSON.stringify({ approved }) });
      setApprovals(prev => prev.filter(a => a.id !== approvalId));
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    }
  };

  const pauseExecution = async () => {
    try {
      await api('/api/tasks/pause', { method: 'POST' });
      loadAll();
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    }
  };

  const resumeExecution = async () => {
    try {
      await api('/api/tasks/resume', { method: 'POST' });
      loadAll();
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    }
  };

  const stopExecution = async () => {
    try {
      await api('/api/stop', { method: 'POST' });
      loadAll();
    } catch (err: any) {
      alert('Erro: ' + (err?.message || String(err)));
    }
  };

  const tabs = [
    { id: 'tasks' as const, label: 'Fila de Tarefas', icon: <ListChecks size={16} /> },
    { id: 'autonomy' as const, label: 'Nível de Autonomia', icon: <Brain size={16} /> },
    { id: 'approvals' as const, label: 'Aprovações Pendentes', icon: <AlertCircle size={16} /> },
    { id: 'memory' as const, label: 'Memória Compartilhada', icon: <Database size={16} /> },
    { id: 'recovery' as const, label: 'Recuperação', icon: <RotateCcw size={16} /> },
  ];

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elev border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center text-white font-bold">
            <Brain size={20} />
          </div>
          <div>
            <h2 className="font-bold text-text">Inteligência Autônoma</h2>
            <p className="text-[11px] text-text-muted">Fila de tarefas, nível de autonomia, aprovações e recuperação</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
            autonomyLevel === 'HIGH' ? 'bg-emerald/15 text-emerald' :
            autonomyLevel === 'BALANCED' ? 'bg-amber/15 text-amber' :
            'bg-rose/15 text-rose'
          }`}>
            {autonomyLevel}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-0.5 px-3 py-2 bg-bg-elev/50 border-b border-border shrink-0 overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                : 'text-text-muted hover:text-text hover:bg-panel'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {activeTab === 'tasks' && (
          <TaskQueueView tasks={tasks} onPause={pauseExecution} onResume={resumeExecution} onStop={stopExecution} />
        )}
        {activeTab === 'autonomy' && (
          <AutonomyLevelView level={autonomyLevel} onChange={setAutonomy} loading={loading} />
        )}
        {activeTab === 'approvals' && (
          <ApprovalsView approvals={approvals} onApprove={approveTask} />
        )}
        {activeTab === 'memory' && (
          <SharedMemoryView memory={memory} agentPool={agentPool} />
        )}
        {activeTab === 'recovery' && (
          <RecoveryView recovery={recovery} onRecover={recoverTasks} />
        )}
      </div>
    </div>
  );
}

function TaskQueueView({ tasks, onPause, onResume, onStop }: { tasks: any[]; onPause: () => void; onResume: () => void; onStop: () => void }) {
  const statusColors: Record<string, string> = {
    pending: 'text-text-dim',
    running: 'text-amber',
    completed: 'text-emerald',
    failed: 'text-rose',
    interrupted: 'text-amber',
    blocked: 'text-rose',
    cancelled: 'text-text-dim'
  };

  const statusIcons: Record<string, React.ReactNode> = {
    pending: <Circle size={12} className="text-text-dim" />,
    running: <Loader2 size={12} className="text-amber animate-spin" />,
    completed: <CheckCircle size={12} className="text-emerald" />,
    failed: <XCircle size={12} className="text-rose" />,
    interrupted: <Pause size={12} className="text-amber" />,
    blocked: <AlertCircle size={12} className="text-rose" />,
    cancelled: <Slash size={12} className="text-text-dim" />
  };

  if (tasks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
        <ListChecks size={48} className="opacity-30" />
        <p>Nenhuma tarefa na fila</p>
        <p className="text-xs">As tarefas aparecerão aqui quando o pipeline for executado</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Controls */}
      <div className="flex gap-2 mb-4">
        <button onClick={onPause} className="btn-sm btn-secondary"><Pause size={14} className="mr-1" /> Pausar</button>
        <button onClick={onResume} className="btn-sm btn-secondary"><Play size={14} className="mr-1" /> Retomar</button>
        <button onClick={onStop} className="btn-sm btn-danger"><Square size={14} className="mr-1" /> Parar</button>
      </div>

      {/* Task List */}
      <div className="bg-panel border border-border rounded-lg overflow-hidden">
        <div className="grid grid-cols-[80px_1fr_100px_100px_120px] gap-2 px-3 py-2 bg-bg-elev border-b border-border text-[10px] font-bold text-text-muted">
          <span>Status</span>
          <span>Título / Descrição</span>
          <span>Agente</span>
          <span>Prioridade</span>
          <span>Ações</span>
        </div>
        <div className="max-h-[500px] overflow-auto">
          {tasks.map(t => (
            <div key={t.id} className="grid grid-cols-[80px_1fr_100px_100px_120px] gap-2 px-3 py-2 border-b border-border/30 hover:bg-bg-elev/50">
              <div className="flex items-center gap-2">
                {statusIcons[t.status] || <Circle size={12} className="text-text-dim" />}
                <span className={statusColors[t.status] || 'text-text-dim'} font-mono text-sm>{t.status}</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-medium text-text truncate">{t.title}</span>
                {t.description && <span className="text-[11px] text-text-muted truncate">{t.description}</span>}
              </div>
              <span className="text-[11px] text-text-muted font-mono">{t.agent}</span>
              <span className="text-[11px] text-text-muted font-mono">P{t.priority}</span>
              <div className="flex gap-1">
                {t.status === 'interrupted' && (
                  <button className="btn-sm btn-secondary px-2" title="Retomar"><RotateCcw size={12} /></button>
                )}
                {t.status === 'failed' && t.attempts < t.maxAttempts && (
                  <button className="btn-sm btn-secondary px-2" title="Retry"><RefreshCw size={12} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function AutonomyLevelView({ level, onChange, loading }: { level: string; onChange: (l: string) => void; loading: boolean }) {
  const levels = [
    { id: 'RESTRICTED', label: 'Restrito', desc: 'Exige aprovação para qualquer ação', icon: <Shield size={24} />, color: 'bg-rose/15 text-rose' },
    { id: 'BALANCED', label: 'Balanceado', desc: 'Executa análise; pede aprovação para push/deploy', icon: <Scale size={24} />, color: 'bg-amber/15 text-amber' },
    { id: 'HIGH', label: 'Alto', desc: 'Executa pipeline completo automaticamente (padrão)', icon: <Zap size={24} />, color: 'bg-emerald/15 text-emerald' },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {levels.map(l => (
        <button
          key={l.id}
          onClick={() => onChange(l.id)}
          disabled={loading}
          className={`p-6 bg-panel border border-border rounded-xl text-left transition-all ${level === l.id ? 'ring-2 ring-purple-500 bg-purple-600/10' : 'hover:border-purple-500/50'}`}
        >
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${l.color}`}>{l.icon}</div>
          <h3 className="font-bold text-lg text-text mb-1">{l.label}</h3>
          <p className="text-sm text-text-muted">{l.desc}</p>
          {level === l.id && <div className="mt-3 text-sm text-purple-400 font-medium">✓ Ativo</div>}
        </button>
      ))}
    </div>
  );
}

function ApprovalsView({ approvals, onApprove }: { approvals: any[]; onApprove: (id: string, approved: boolean) => void }) {
  if (approvals.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim bg-panel border border-border rounded-xl">
        <AlertCircle size={48} className="opacity-30" />
        <p>Nenhuma aprovação pendente</p>
        <p className="text-xs">Aprovações aparecerão aqui quando necessárias</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {approvals.map(a => (
        <div key={a.id} className="bg-panel border border-border rounded-lg p-4">
          <div className="flex justify-between items-start mb-2">
            <div>
              <span className="font-bold text-text">{a.action}</span>
              <span className="ml-2 text-[10px] px-2 py-0.5 rounded bg-amber/15 text-amber">Pendente</span>
            </div>
            <span className="text-[10px] text-text-dim">#{a.id.slice(-8)}</span>
          </div>
          <div className="text-sm text-text-muted mb-3 font-mono">{JSON.stringify(a.metadata).slice(0, 200)}</div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => onApprove(a.id, false)} className="btn-sm btn-danger"><X size={14} className="mr-1" /> Rejeitar</button>
            <button onClick={() => onApprove(a.id, true)} className="btn-sm btn-primary"><Check size={14} className="mr-1" /> Aprovar</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function SharedMemoryView({ memory, agentPool }: { memory: any; agentPool: any[] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Database size={18} className="text-purple" /> Memória Compartilhada</h3>
        {memory ? (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between"><span className="text-text-muted">Projetos</span><span className="font-bold font-mono text-text">{memory.projects || 0}</span></div>
            <div className="flex justify-between"><span className="text-text-muted">Decisões</span><span className="font-bold font-mono text-text">{memory.decisions || 0}</span></div>
            <div className="flex justify-between"><span className="text-text-muted">Erros/Soluções</span><span className="font-bold font-mono text-text">{memory.errors || 0}</span></div>
            <div className="flex justify-between"><span className="text-text-muted">Tarefas Pendentes</span><span className="font-bold font-mono text-text">{memory.pendingTasks || 0}</span></div>
            <div className="flex justify-between"><span className="text-text-muted">Histórico de Conv.</span><span className="font-bold font-mono text-text">{memory.conversationHistory || 0}</span></div>
          </div>
        ) : (
          <p className="text-text-dim">Carregando...</p>
        )}
      </div>
      <div className="bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><Users size={18} className="text-purple" /> Pool de Agentes</h3>
        {agentPool.length > 0 ? (
          <div className="space-y-2">
            {agentPool.map((a: any) => (
              <div key={a.id || a.name} className="flex items-center justify-between p-2 bg-bg border border-border rounded-lg">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-purple/10 flex items-center justify-center text-purple"><Bot size={16} /></div>
                  <div>
                    <span className="font-medium text-text">{a.name}</span>
                    <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald/15 text-emerald">{a.status || 'idle'}</span>
                  </div>
                </div>
                <span className="text-[11px] text-text-dim font-mono">Tarefas: {a.tasksCompleted || 0}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-text-dim">Nenhum agente no pool</p>
        )}
      </div>
    </div>
  );
}

function RecoveryView({ recovery, onRecover }: { recovery: any; onRecover: () => void }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-panel border border-border rounded-xl p-6 text-center">
        <h3 className="font-bold text-text mb-2 flex items-center justify-center gap-2"><RotateCcw size={20} className="text-purple" /> Recuperação de Tarefas</h3>
        <p className="text-text-muted mb-6">Restaura tarefas interrompidas por reinício do processo. Tarefas "running" viram "interrupted" e podem ser retomadas.</p>
        <button onClick={onRecover} className="btn-primary w-full max-w-xs"><RotateCcw size={16} className="mr-1" /> Recuperar Tarefas Interrompidas</button>
        {recovery && (
          <div className="mt-4 p-4 bg-bg border border-border rounded-lg text-left text-sm">
            <div className="flex justify-between mb-1"><span className="text-text-muted">Marcadas como interrupted</span><span className="font-mono text-text">{recovery.markedInterrupted?.length || 0}</span></div>
            <div className="flex justify-between mb-1"><span className="text-text-muted">Retomadas</span><span className="font-mono text-text">{recovery.resumedTaskIds?.length || 0}</span></div>
            <div className="flex justify-between"><span className="text-text-muted">Fila atual</span><span className="font-mono text-text">{recovery.queue?.length || 0}</span></div>
          </div>
        )}
      </div>
      <div className="bg-panel border border-border rounded-xl p-4">
        <h3 className="font-bold text-text mb-3 flex items-center gap-2"><History size={18} className="text-purple" /> Relatório de Recuperação</h3>
        <pre className="text-[10px] text-text-muted bg-bg border border-border rounded p-3 max-h-80 overflow-auto">{JSON.stringify(recovery?.report || {}, null, 2)}</pre>
      </div>
    </div>
  );
}