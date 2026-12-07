import { useEffect, useState, useRef, useCallback } from 'react';
import { 
  Plus, Image, Box, Video, Music, FileText, Download, Trash2, RefreshCw, ChevronLeft, Settings, Zap, Sparkles, 
  Layers, Palette, Circle, Triangle, Gem, Monitor, Cpu, Globe, Check, GitBranch, Activity, MemoryStick, 
  CircuitBoard, Thermometer, Server, BarChart3, TrendingUp, TrendingDown, Eye, Maximize2, RotateCcw, 
  Share2, FolderTree, Code, Terminal, Bot, Network, Database, AlertCircle, CheckCircle, XCircle, Pause, 
  Play, Square, RotateCw, Zap as ZapIcon, Wrench, HardDrive, Cloud, Layers as LayersIcon, Laptop, 
  Smartphone, Tablet, MonitorSmartphone, ExternalLink, Target, MousePointer, Shield, Users, ListChecks, 
  Brain, Loader2, Slash, FileCode, Scale, X, History, Grid, List, Music as MusicIcon, RotateCcw as RotateIcon,
  Maximize2 as MaximizeIcon, Minimize2 as MinimizeIcon, FileText as FileTextIcon, Search, Filter,
  MoreHorizontal, ChevronDown, Upload, Link, Hash, Type, Layers3, Wand2, Paintbrush, Palette as PaletteIcon,
  Save, Minus, Plus as PlusIcon, Copy, Trash, Edit, Crop, ZoomIn, ZoomOut, Fullscreen,
  LayoutDashboard, Package, Sword, Move, Compass, Microscope
} from 'lucide-react';
import { api } from '../api';

// ============================================
// Browser View
// ============================================
export function BrowserView() {
  const [url, setUrl] = useState('');
  const [src, setSrc] = useState('');
  const go = () => { if (/^https?:\/\//i.test(url)) setSrc(url); };
  return (
    <div className="flex flex-col h-full bg-bg-deep">
      <div className="flex gap-2 p-3 bg-bg-elevated border-b border-border-default shrink-0">
        <input 
          value={url} 
          onChange={e => setUrl(e.target.value)} 
          onKeyDown={e => e.key === 'Enter' && go()} 
          placeholder="URL (http/https)" 
          className="flex-1 input bg-bg-surface border border-border-default rounded-lg px-3 py-2 text-text-primary outline-none"
        />
        <button onClick={go} className="btn-primary px-4" disabled={!url}>Ir</button>
      </div>
      <div className="flex-1 w-full bg-bg-deep" style={{ minHeight: 300 }}>
        {src && <iframe src={src} className="w-full h-full border-0" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />}
      </div>
    </div>
  );
}

// ============================================
// Dashboard View
// ============================================
export function DashboardView({ status, project }: { status: any; project: string }) {
  const [data, setData] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [history, setHistory] = useState<{cpu: number | null; ram: number | null; vram: number | null}[]>([]);
  const [updated, setUpdated] = useState('');

  useEffect(() => {
    let alive = true;
    let pending = false;
    const load = async () => {
      if (pending) return;
      pending = true;
      const endpoints = { resources: '/api/resources', providers: '/api/providers/optimized', status: '/api/status', dashboard: '/api/dashboard' };
      const result = await Promise.allSettled(Object.entries(endpoints).map(async ([k, url]) => [k, await api<any>(url)] as const));
      if (alive) {
        const next: Record<string, any> = {};
        const failures: string[] = [];
        result.forEach((v, i) => {
          if (v.status === 'fulfilled') next[v.value[0]] = v.value[1];
          else failures.push(Object.keys(endpoints)[i]);
        });
        setData(next);
        setErrors(failures);
        setUpdated(new Date().toLocaleTimeString('pt-BR'));
        setHistory(h => [...h.slice(-35), {
          cpu: typeof next.resources?.snapshot?.cpu?.loadPct === 'number' ? next.resources.snapshot.cpu.loadPct : null,
          ram: typeof next.resources?.snapshot?.ram?.usedPct === 'number' ? next.resources.snapshot.ram.usedPct : null,
          vram: typeof next.resources?.snapshot?.vram?.vramMB === 'number' ? next.resources.snapshot.vram.vramMB : null
        }]);
      }
      pending = false;
    };
    void load();
    const id = setInterval(load, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const snap = data.resources?.snapshot;
  const statusData = data.status;
  const providers = Object.entries(data.providers?.providers || {}) as [string, any][];
  const agents = Array.isArray(statusData?.agents) ? statusData.agents : [];
  const tasks = Array.isArray(statusData?.tasks) ? statusData.tasks : [];

  const fmt = (v: unknown, suffix = '') => typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 + suffix : '—';
  const bytes = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? (v / 1024 / 1024).toFixed(1) + ' MB' : '—';

  const graph = (key: 'cpu' | 'ram' | 'vram', color: string) => {
    const points = history.flatMap((h, i) => h[key] === null ? [] : [(i / Math.max(1, history.length - 1) * 300) + ',' + (72 - Math.max(0, Math.min(100, h[key]!)) * .65)]);
    return (
      <svg viewBox="0 0 300 80" width="100%" height="80" aria-label={`Histórico ${key}`} style={{ display: 'block' }}>
        <defs>
          <linearGradient id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.3" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 20H300 M0 45H300 M0 72H300" stroke="#242430" fill="none" strokeWidth="0.5" />
        {points.length > 1 && (
          <>
            <polyline points={points.join(' ')} stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <polygon points={`0,80 ${points.join(' ')} 300,80`} fill={`url(#grad-${key})`} opacity="0.3" />
          </>
        )}
      </svg>
    );
  };

  const metricCards = [
    { label: 'CPU', value: fmt(snap?.cpu?.loadPct, '%'), detail: snap?.cpu?.model || 'Não informado', chart: graph('cpu', '#a78bfa') },
    { label: 'Memória RAM', value: fmt(snap?.ram?.usedPct, '%'), detail: `${fmt(snap?.ram?.totalGB)} GB total`, chart: graph('ram', '#60a5fa') },
    { label: 'VRAM', value: fmt(snap?.vram?.vramMB ?? snap?.gpu?.vramMB, ' MB'), detail: snap?.gpu?.name || 'Não informado', chart: null },
    { label: 'Temp. GPU', value: fmt(snap?.gpu?.temperature, ' °C'), detail: 'Sensor do hardware', chart: null },
  ];

  const statCards = [
    { label: 'Agentes ativos', value: fmt(agents.filter((a: any) => ['working', 'running', 'busy'].includes(a.status)).length) },
    { label: 'Tarefas em execução', value: fmt(tasks.filter((t: any) => t.status === 'running').length) },
    { label: 'Provedores disponíveis', value: fmt(providers.filter(([, p]) => p.configured && p.available === true).length) },
    { label: 'Tokens registrados', value: fmt(statusData?.aiUsage?.totalTokens) },
  ];

  return (
    <div className="h-full w-full overflow-auto p-4 md:p-6 bg-bg-deep">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div>
          <h2 className="text-2xl font-bold text-text-primary">Central de Monitoramento</h2>
          <p className="text-text-muted text-xs mt-1">Telemetria real do servidor · atualização a cada 5 segundos</p>
        </div>
        <span className="text-xs text-text-muted">{updated ? 'Atualizado às ' + updated : 'Carregando...'}</span>
      </div>

      {errors.length > 0 && (
        <div role="alert" className="mb-4 p-3 border border-amber-500/30 rounded-lg text-amber-300 text-xs bg-amber-500/5" style={{ borderRadius: 'var(--radius-md)' }}>
          Dados indisponíveis: {errors.join(', ')}. Valores ausentes não são estimados.
        </div>
      )}

      {/* Main Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {metricCards.map(m => (
          <div key={m.label} className="card p-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
            <small className="text-text-muted block mb-1">{m.label}</small>
            <strong className="text-2xl font-bold text-text-primary mb-1">{m.value}</strong>
            <p className="text-text-muted text-sm mb-3">{m.detail || 'Não informado'}</p>
            {m.chart && <div className="h-20">{m.chart}</div>}
          </div>
        ))}
      </div>

      {/* Secondary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {statCards.map(m => (
          <div key={m.label} className="card p-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
            <small className="text-text-muted block mb-1">{m.label}</small>
            <strong className="text-2xl font-bold text-text-primary">{m.value}</strong>
          </div>
        ))}
      </div>

      {/* AI Providers */}
      <div className="card p-4 mb-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2"><Server size={18} className="text-purple-400" /> Provedores de Inteligência</h3>
        {providers.length ? (
          <div className="space-y-2">
            {providers.map(([id, p]) => (
              <div key={id} className="flex items-center justify-between p-3 rounded-lg card-hover" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                <div className="flex items-center gap-3">
                  <span className={`badge ${p.free === true ? 'badge-success' : p.free === false ? 'badge-info' : 'badge-neutral'}`}>
                    {p.free === true ? 'Gratuito' : p.free === false ? 'Pago' : 'Custo não informado'}
                  </span>
                  <strong className="text-text-primary">{p.label || id}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className={p.configured ? (p.available === true ? 'text-success' : p.available === false ? 'text-error' : 'text-warning') : 'text-text-muted'}>
                    {p.configured ? (p.available === true ? 'Disponível' : p.available === false ? 'Indisponível' : 'Não verificado') : 'Não configurado'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-text-muted text-xs">Nenhum dado de provedor recebido.</p>
        )}
      </div>

      {/* Tasks */}
      <div className="card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2"><ListChecks size={18} className="text-purple-400" /> Tarefas Registradas</h3>
        {tasks.length ? (
          <div className="space-y-2 max-h-60 overflow-auto scrollbar-thin">
            {tasks.slice(-20).map((t: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-3 rounded-lg card-hover" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`badge ${isActive(t.status) ? 'badge-running' : t.status === 'completed' || t.status === 'success' || t.status === 'done' ? 'badge-success' : t.status === 'error' || t.status === 'failed' ? 'badge-error' : 'badge-neutral'}`}>
                    {getStatusLabel(t.status)}
                  </span>
                  <strong className="text-text-primary truncate max-w-md">{t.label || t.currentStep || t.id || 'Tarefa'}</strong>
                </div>
                <div className="flex items-center gap-3 text-sm text-text-muted">
                  {typeof t.progress === 'number' && (
                    <div className="w-32 h-1.5 bg-bg-base rounded-full overflow-hidden">
                      <div className="h-full bg-purple-500 rounded-full" style={{ width: `${Math.max(0, Math.min(100, t.progress))}%` }} />
                    </div>
                  )}
                  <span className="font-mono">{fmt(t.progress, '%')}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-text-muted text-xs">{statusData ? 'Nenhuma tarefa registrada.' : 'Dados indisponíveis.'}</p>
        )}
      </div>
    </div>
  );
}

function isActive(status: string) { return ['working', 'running', 'busy'].includes(status); }
function getStatusLabel(status: string) {
  const labels: Record<string, string> = { idle: 'Disponível', working: 'Executando', running: 'Executando', busy: 'Executando', done: 'Concluído', success: 'Concluído', completed: 'Concluído', error: 'Falha', failed: 'Falha', pending: 'Pendente', queued: 'Na fila', blocked: 'Bloqueado', paused: 'Pausado', cancelled: 'Cancelado' };
  return labels[status] || status || 'Indisponível';
}

// ============================================
// View3D View
// ============================================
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
      if (viewerRef.current) viewerRef.current.dispose();

      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');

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
    <div className="flex flex-col h-full bg-bg-deep">
      <div className="flex gap-2 p-3 bg-bg-elevated border-b border-border-default shrink-0">
        <input 
          value={modelUrl} 
          onChange={e => setModelUrl(e.target.value)} 
          onKeyDown={e => e.key === 'Enter' && loadModel()} 
          placeholder="URL do modelo .glb/.gltf" 
          className="flex-1 input bg-bg-surface border border-border-default rounded-lg px-3 py-2 text-text-primary outline-none"
        />
        <button onClick={loadModel} disabled={loading} className="btn-primary px-4">
          {loading ? <span className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Carregando...</span> : 'Carregar'}
        </button>
      </div>
      {error && <div className="mx-3 my-2 p-3 text-sm text-error bg-error-dim border border-error-dim rounded-lg">{error}</div>}
      <div ref={containerRef} className="flex-1 w-full" style={{ minHeight: 300 }} />
      <div className="p-3 text-xs text-text-dim border-t border-border-default bg-bg-elevated">
        Formatos suportados: .glb, .gltf (com Draco). Use modelos do 
        <a href="https://github.com/khronosgltf/sample-models" target="_blank" className="text-purple-400 underline">glTF Sample Models</a>.
      </div>
    </div>
  );
}

// ============================================
// Studio View (Creative Studio)
// ============================================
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
  const [assetCategory, setAssetCategory] = useState<'all' | 'image' | 'texture' | 'model' | 'video' | 'audio' | 'document' | 'geral'>('all');
  const [previewAsset, setPreviewAsset] = useState<any>(null);

  useEffect(() => { loadTools(); loadAssets(); }, []);

  const loadTools = async () => {
    try { const d = await api<any>('/api/creative/tools'); setTools(d.tools || d); } catch {}
  };
  const loadAssets = async () => {
    try { const d = await api<any>('/api/creative/assets'); setAssets(d.assets || []); } catch {}
  };

  const generateImage = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/generate-image', { method: 'POST', body: JSON.stringify({ prompt, size: imageSize, style: imageStyle }) });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'image', url: res.out, prompt, thumb: res.out, metadata: { size: imageSize, style: imageStyle } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else alert('Erro: ' + (res.reason || 'Falha na geração'));
    } catch (err: any) { alert('Erro: ' + (err?.message || String(err))); }
    finally { setGenerating(false); }
  };

  const generateTexture = async (type: string) => {
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/process-image', { method: 'POST', body: JSON.stringify({ op: 'pbr_texture', type, size: 512, seed: Math.floor(Math.random() * 1000) }) });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'texture', url: res.out, prompt: `PBR ${type} texture`, thumb: res.out, metadata: { type } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else alert('Erro: ' + (res.reason || 'Falha na geração'));
    } catch (err: any) { alert('Erro: ' + (err?.message || String(err))); }
    finally { setGenerating(false); }
  };

  const generateModel = async (shape: string) => {
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/3d', { method: 'POST', body: JSON.stringify({ shape }) });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'model', url: res.out, prompt: `3D ${shape}`, thumb: '', metadata: { shape } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else alert('Erro: ' + (res.reason || 'Falha na geração'));
    } catch (err: any) { alert('Erro: ' + (err?.message || String(err))); }
    finally { setGenerating(false); }
  };

  const processVideo = async (op: string) => {
    const input = videoInput || '';
    if (!input.trim()) { alert('Informe o caminho do vídeo de entrada'); return; }
    setGenerating(true);
    try {
      const res = await api<any>('/api/creative/video', { method: 'POST', body: JSON.stringify({ op, input }) });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type: 'video', url: res.out, prompt: `Video ${op}: ${input}`, thumb: '', metadata: { op, input } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
        loadAssets();
      } else alert('Erro: ' + (res.reason || 'Falha no processamento'));
    } catch (err: any) { alert('Erro: ' + (err?.message || String(err))); }
    finally { setGenerating(false); }
  };

  const deleteAsset = async (id: string) => {
    try { await api('/api/creative/assets', { method: 'DELETE', body: JSON.stringify({ id }) }); setAssets(prev => prev.filter(a => a.id !== id)); setResults(prev => prev.filter(r => r.url !== id)); }
    catch (err: any) { alert('Erro ao excluir: ' + (err?.message || String(err))); }
  };

  const openAssetPreview = (asset: any) => setPreviewAsset(asset);

  const filteredAssets = assets.filter((a: any) => {
    const matchesFilter = !assetFilter || a.name.toLowerCase().includes(assetFilter.toLowerCase());
    const matchesCat = assetCategory === 'all' || a.category === assetCategory;
    return matchesFilter && matchesCat;
  });

  const tabsConfig: { id: 'images' | 'textures' | 'models' | 'video' | 'assets'; icon: React.ReactNode; label: string; desc: string }[] = [
    { id: 'images', icon: <Image size={16} />, label: 'Imagens IA', desc: 'Geração via DALL-E/Stable Diffusion' },
    { id: 'textures', icon: <Palette size={16} />, label: 'Texturas PBR', desc: 'Materiais procedural (albedo, normal, roughness, metalness)' },
    { id: 'models', icon: <Box size={16} />, label: 'Modelos 3D', desc: 'Formas procedurais (.obj) + visualização Three.js' },
    { id: 'video', icon: <Video size={16} />, label: 'Vídeo', desc: 'Conversão, redimensionamento, extração de áudio (ffmpeg)' },
    { id: 'assets', icon: <Layers size={16} />, label: 'Biblioteca', desc: 'Gerenciar assets gerados com preview 3D' },
  ];

  return (
    <div className="flex flex-col h-full bg-bg-deep">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elevated border-b border-border-default shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center text-white font-bold">◆</div>
          <div>
            <h2 className="font-bold text-text-primary">Creative Studio</h2>
            <p className="text-xs text-text-muted">Geração e processamento profissional de assets multimídia</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {tools && (
            <div className="flex gap-1.5 text-xs">
              <span className={`badge ${tools.pillow ? 'badge-success' : 'badge-error'}`}>{tools.pillow ? 'Pillow ✓' : 'Pillow ✗'}</span>
              <span className={`badge ${tools.ffmpeg ? 'badge-success' : 'badge-error'}`}>{tools.ffmpeg ? 'FFmpeg ✓' : 'FFmpeg ✗'}</span>
              <span className={`badge ${tools.blender ? 'badge-success' : 'badge-neutral'}`}>{tools.blender ? 'Blender ✓' : 'Blender ✗'}</span>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs-bar" style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-default)' }}>
        {tabsConfig.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            title={t.desc}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {tab === 'images' && <ImageGeneratorPro prompt={prompt} setPrompt={setPrompt} generating={generating} onGenerate={generateImage} results={results.filter(r => r.type === 'image')} imageSize={imageSize} setImageSize={setImageSize} imageStyle={imageStyle} setImageStyle={setImageStyle} />}
        {tab === 'textures' && <TextureGeneratorPro generating={generating} onGenerate={generateTexture} results={results.filter(r => r.type === 'texture')} textureType={textureType} setTextureType={setTextureType} />}
        {tab === 'models' && <ModelGeneratorPro generating={generating} onGenerate={generateModel} results={results.filter(r => r.type === 'model')} modelShape={modelShape} setModelShape={setModelShape} />}
        {tab === 'video' && <VideoProcessorPro videoInput={videoInput} setVideoInput={setVideoInput} generating={generating} onProcess={processVideo} results={results.filter(r => r.type === 'video')} videoOp={videoOp} setVideoOp={setVideoOp} />}
        {tab === 'assets' && <AssetLibraryPro assets={filteredAssets} allAssets={assets} selected={selectedAsset} onSelect={setSelectedAsset} onDelete={deleteAsset} onPreview={openAssetPreview} assetView={assetView} setAssetView={setAssetView} assetFilter={assetFilter} setAssetFilter={setAssetFilter} assetCategory={assetCategory} setAssetCategory={setAssetCategory} previewAsset={previewAsset} setPreviewAsset={setPreviewAsset} />}
      </div>

      {/* Asset Preview Modal */}
      {previewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewAsset(null)}>
          <div className="card max-w-4xl w-full max-h-[90vh] overflow-hidden animate-scaleIn" style={{ borderRadius: 'var(--radius-xl)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-border-default">
              <h3 className="font-bold text-text-primary">{previewAsset.name}</h3>
              <button onClick={() => setPreviewAsset(null)} className="toolbar-btn"><XCircle size={20} /></button>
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
                  <FileTextIcon size={64} />
                  <p>Preview não disponível para este tipo de arquivo</p>
                  <a href={`/api/fs/read?path=${encodeURIComponent(previewAsset.path || '')}`} target="_blank" className="btn-primary"><ExternalLink size={14} className="mr-1" /> Abrir Original</a>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-border-default flex gap-2 justify-end">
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
        }, undefined, (err: unknown) => { if (!mounted) return; console.error('Erro ao carregar modelo:', err); });

        const animate = () => { if (!mounted || !viewerRef.current) return; requestAnimationFrame(animate); controls.update(); renderer.render(scene, camera); };
        animate();

        viewerRef.current = { dispose: () => { renderer.dispose(); controls.dispose(); } };
      } catch (err: any) { console.error('Erro ao inicializar Three.js:', err); }
    };
    initViewer();
    return () => { mounted = false; if (viewerRef.current) viewerRef.current.dispose(); };
  }, [url]);

  return <div ref={containerRef} className="w-full h-96" style={{ minHeight: 300 }} />;
}

// ============================================
// Sub-components for Studio
// ============================================

function ImageGeneratorPro({ prompt, setPrompt, generating, onGenerate, results, imageSize, setImageSize, imageStyle, setImageStyle }: any) {
  const sizes = ['512x512', '768x768', '1024x1024', '1024x1792', '1792x1024'];
  const styles = [
    { id: 'photorealistic', label: 'Fotorrealista', icon: <Image size={16} /> },
    { id: 'artistic', label: 'Artístico', icon: <PaletteIcon size={16} /> },
    { id: 'anime', label: 'Anime', icon: <Sparkles size={16} /> },
    { id: '3d', label: '3D Render', icon: <Box size={16} /> },
    { id: 'sketch', label: 'Sketch', icon: <FileTextIcon size={16} /> },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 card p-4 flex flex-col" style={{ minWidth: 0, background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-bold text-text-primary mb-4 flex items-center gap-2"><Sparkles size={18} className="text-purple-400" /> Gerar Imagem</h3>
        
        <div className="mb-4">
          <label className="block text-xs text-text-muted mb-1">Tamanho</label>
          <select value={imageSize} onChange={e => setImageSize(e.target.value)} className="w-full input-sm bg-bg-surface border border-border-default rounded-lg text-text-primary">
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
                className={`p-2 rounded-lg text-left transition-colors ${imageStyle === s.id ? 'bg-purple-600/20 border border-purple-500/30' : 'bg-bg-surface border border-border-default hover:border-purple-500/50'}`}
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
          placeholder="Descreva a imagem desejada...\nEx: 'Uma paisagem cyberpunk ao pôr do sol, neon roxo e azul, fotorrealista, 8k'"
          className="flex-1 bg-bg-surface border border-border-default rounded-lg p-3 text-text-primary text-sm resize-none outline-none focus:border-purple-500 font-mono"
          rows={6}
        />
        <div className="flex gap-2 mt-3">
          <button onClick={onGenerate} disabled={generating || !prompt.trim()} className="flex-1 btn-primary">
            {generating ? <span className="flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> Gerando...</span> : <span className="flex items-center justify-center gap-2"><Zap size={16} /> Gerar Imagem</span>}
          </button>
        </div>
        <div className="mt-4 p-3 bg-bg-elevated rounded-lg text-xs text-text-muted" style={{ borderRadius: 'var(--radius-md)' }}>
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
          <h3 className="font-bold text-text-primary">Resultados Recentes</h3>
          {results.length > 0 && <button disabled className="btn-sm btn-secondary" title="Exportação em lote indisponível">Exportar Todos</button>}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <Image size={48} className="opacity-30" />
            <p>Nenhuma imagem gerada ainda</p>
            <p className="text-xs">Configure tamanho, estilo e prompt, depois clique em Gerar</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative card overflow-hidden card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="aspect-square bg-bg-elevated relative overflow-hidden" style={{ borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                  {r.thumb ? (
                    <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-text-dim"><Box size={32} /></div>
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Abrir</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-bg-panel text-white rounded text-xs font-medium border border-border-default"><Download size={12} className="mr-1" /> Baixar</a>
                  </div>
                  <div className="absolute bottom-2 left-2 right-2 flex gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                    {r.metadata?.style && <span className="badge badge-purple text-[9px]">{r.metadata.style}</span>}
                    {r.metadata?.size && <span className="badge badge-neutral text-[9px]">{r.metadata.size}</span>}
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text-primary truncate" title={r.prompt}>{r.prompt}</p>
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
      <div className="lg:col-span-1 card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-bold text-text-primary mb-3 flex items-center gap-2"><PaletteIcon size={18} className="text-purple-400" /> Texturas PBR</h3>
        <p className="text-sm text-text-muted mb-4">Gere texturas procedurais tileáveis 512x512 com 6 mapas PBR.</p>
        <div className="grid grid-cols-2 gap-2">
          {textureTypes.map(t => (
            <button
              key={t.id}
              onClick={() => { setTextureType(t.id); onGenerate(t.id); }}
              disabled={generating}
              className={`p-3 rounded-lg text-left transition-colors ${textureType === t.id ? 'bg-purple-600/20 border border-purple-500/30' : 'bg-bg-surface border border-border-default hover:border-purple-500/50'}`}
              title={t.desc}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{t.icon}</div>
                <span className="font-medium text-text-primary">{t.label}</span>
              </div>
              <div className="text-xs text-text-muted">{t.desc}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 p-3 bg-bg-elevated rounded-lg text-xs text-text-muted" style={{ borderRadius: 'var(--radius-md)' }}>
          <p className="font-medium mb-1">Mapas gerados:</p>
          <div className="flex flex-wrap gap-1">
            {maps.map(m => <span key={m} className="badge badge-neutral text-[10px]">{m}</span>)}
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text-primary">Texturas Geradas</h3>
          {results.length > 0 && <button className="btn-sm btn-secondary">Exportar ZIP</button>}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <PaletteIcon size={48} className="opacity-30" />
            <p>Nenhuma textura gerada</p>
            <p className="text-xs">Selecione um tipo acima para gerar mapas PBR completos</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative card overflow-hidden card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="aspect-square bg-bg-elevated relative overflow-hidden" style={{ borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                  {r.thumb ? <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover" loading="lazy" /> : <div className="w-full h-full flex items-center justify-center text-text-dim"><LayersIcon size={32} /></div>}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Ver</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-bg-panel text-white rounded text-xs font-medium border border-border-default"><Download size={12} className="mr-1" /> ZIP</a>
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text-primary truncate">{r.prompt}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {maps.map(m => <span key={m} className="badge badge-neutral text-[9px]">{m}</span>)}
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
    { id: 'torus', label: 'Torus', icon: <RotateIcon size={20} />, desc: 'Anel 3D paramétrico' },
    { id: 'capsule', label: 'Cápsula', icon: <MinimizeIcon size={20} />, desc: 'Cilindro com extremidades arredondadas' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-bold text-text-primary mb-3 flex items-center gap-2"><Box size={18} className="text-purple-400" /> Modelos 3D Procedurais</h3>
        <p className="text-sm text-text-muted mb-4">Gere modelos .obj/.gltf básicos com preview Three.js integrado.</p>
        <div className="space-y-2">
          {shapes.map(s => (
            <button
              key={s.id}
              onClick={() => { setModelShape(s.id); onGenerate(s.id); }}
              disabled={generating}
              className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${modelShape === s.id ? 'bg-purple-600/20 border border-purple-500/30' : 'bg-bg-surface border border-border-default hover:border-purple-500/50'}`}
            >
              <div className="w-10 h-10 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{s.icon}</div>
              <div>
                <div className="font-medium text-text-primary">{s.label}</div>
                <div className="text-xs text-text-muted">{s.desc}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="mt-4 p-3 bg-bg-elevated rounded-lg text-xs text-text-muted" style={{ borderRadius: 'var(--radius-md)' }}>
          <p className="font-medium mb-1">Formatos:</p>
          <div className="flex flex-wrap gap-1">
            <span className="badge badge-neutral text-[10px]">.obj</span>
            <span className="badge badge-neutral text-[10px]">.gltf</span>
            <span className="badge badge-neutral text-[10px]">.glb</span>
          </div>
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text-primary">Modelos Gerados</h3>
          {results.length > 0 && <button className="btn-sm btn-secondary">Exportar Todos</button>}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <Box size={48} className="opacity-30" />
            <p>Nenhum modelo gerado</p>
            <p className="text-xs">Selecione uma forma acima para gerar modelo 3D com preview</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group relative card overflow-hidden card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="aspect-square bg-bg-elevated relative overflow-hidden flex items-center justify-center" style={{ borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                  {r.thumb ? <img src={r.thumb} alt={r.prompt} className="w-full h-full object-cover" loading="lazy" /> : <Box size={48} className="text-purple-400/50" />}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-4">
                    <a href={r.url} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Ver 3D</a>
                    <a href={r.url} download className="px-3 py-1.5 bg-bg-panel text-white rounded text-xs font-medium border border-border-default"><Download size={12} className="mr-1" /> .obj</a>
                  </div>
                </div>
                <div className="p-2">
                  <p className="text-xs text-text-primary truncate">{r.prompt}</p>
                  <span className="badge badge-purple text-[10px]">{r.metadata?.shape || 'unknown'}</span>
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
    { id: 'convert', label: 'Converter', desc: 'Alterar formato/codec (mp4, webm, mov)', icon: <RotateIcon size={18} /> },
    { id: 'resize', label: 'Redimensionar', desc: '1280x720, 1920x1080, 3840x2160', icon: <MaximizeIcon size={18} /> },
    { id: 'extract_audio', label: 'Extrair Áudio', desc: 'Somente áudio (mp3, wav, ogg)', icon: <MusicIcon size={18} /> },
    { id: 'thumbnail', label: 'Thumbnail', desc: 'Extrair frame como imagem', icon: <Image size={18} /> },
    { id: 'gif', label: 'Para GIF', desc: 'Converter para GIF animado', icon: <Video size={18} /> },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-bold text-text-primary mb-3 flex items-center gap-2"><Video size={18} className="text-purple-400" /> Processamento de Vídeo</h3>
        <p className="text-sm text-text-muted mb-4">Requer FFmpeg (via imageio_ffmpeg v9.0.2).</p>
        <div className="mb-4">
          <label className="block text-xs text-text-muted mb-1">Arquivo de entrada (relativo ao workspace)</label>
          <input value={videoInput} onChange={e => setVideoInput(e.target.value)} placeholder="assets/video.mp4" className="w-full input-sm bg-bg-surface border border-border-default rounded-lg text-text-primary" />
        </div>
        <div className="space-y-2">
          {operations.map(op => (
            <button
              key={op.id}
              onClick={() => { setVideoOp(op.id); onProcess(op.id); }}
              disabled={generating || !videoInput.trim()}
              className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors ${videoOp === op.id ? 'bg-purple-600/20 border border-purple-500/30' : 'bg-bg-surface border border-border-default hover:border-purple-500/50'} disabled:opacity-50`}
            >
              <div className="w-8 h-8 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400">{op.icon}</div>
              <div className="flex-1">
                <div className="font-medium text-text-primary">{op.label}</div>
                <div className="text-xs text-text-muted">{op.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text-primary">Vídeos Processados</h3>
          {results.length > 0 && <button className="btn-sm btn-secondary">Limpar Lista</button>}
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <Video size={48} className="opacity-30" />
            <p>Nenhum vídeo processado</p>
            <p className="text-xs">Informe o arquivo e selecione uma operação</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="group card p-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400"><Video size={28} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-text-primary truncate">{r.prompt}</p>
                    <p className="text-xs text-text-muted font-mono">{r.metadata?.input || r.url}</p>
                  </div>
                  <div className="flex gap-2">
                    <a href={r.url} target="_blank" className="btn-sm btn-secondary"><Eye size={12} className="mr-1" /> Abrir</a>
                    <a href={r.url} download className="btn-sm btn-secondary"><Download size={12} className="mr-1" /> Baixar</a>
                  </div>
                </div>
                <div className="mt-2 text-xs text-text-dim">Operação: {r.metadata?.op || 'unknown'}</div>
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

  const renderAssetView = () => {
    if (assets.length === 0) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
          <FileTextIcon size={48} className="opacity-30" />
          <p>{allAssets.length === 0 ? 'Biblioteca vazia' : 'Nenhum asset encontrado'}</p>
          <p className="text-xs">Gere assets nas outras abas para preencher a biblioteca</p>
        </div>
      );
    }

    if (assetView === 'grid') {
      return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 flex-1 overflow-auto p-1 scrollbar-thin">
          {assets.map((asset: any) => (
            <div key={asset.id} className="group relative card overflow-hidden card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }} onClick={() => onPreview(asset)}>
              <div className="aspect-square bg-bg-elevated relative overflow-hidden" style={{ borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
                {asset.thumb && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(asset.ext) ? (
                  <img src={asset.thumb} alt={asset.name} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                ) : asset.ext && ['.obj', '.gltf', '.glb'].includes(asset.ext) ? (
                  <div className="w-full h-full flex items-center justify-center text-purple-400"><Box size={48} /></div>
                ) : asset.ext && ['.mp4', '.webm', '.mov'].includes(asset.ext) ? (
                  <div className="w-full h-full flex items-center justify-center text-amber-400"><Video size={48} /></div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-text-dim"><FileTextIcon size={32} /></div>
                )}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <a href={`/api/fs/read?path=${encodeURIComponent(asset.path || '')}`} target="_blank" className="px-3 py-1.5 bg-purple-600 text-white rounded text-xs font-medium"><Eye size={12} className="mr-1" /> Ver</a>
                  <a href={`/api/fs/read?path=${encodeURIComponent(asset.path || '')}`} download className="px-3 py-1.5 bg-bg-panel text-white rounded text-xs font-medium border border-border-default"><Download size={12} className="mr-1" /> Baixar</a>
                </div>
              </div>
              <div className="p-2">
                <p className="text-xs text-text-primary truncate" title={asset.name}>{asset.name}</p>
                <div className="flex items-center gap-1 mt-1">
                  <span className={`badge ${asset.category === 'image' ? 'badge-info' : asset.category === 'texture' ? 'badge-success' : asset.category === 'model' ? 'badge-purple' : asset.category === 'video' ? 'badge-warning' : 'badge-neutral'}`} style={{ fontSize: '8px' }}>{asset.category}</span>
                  <span className="text-[9px] text-text-dim">{formatBytes(asset.bytes || 0)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div className="flex-1 overflow-auto scrollbar-thin">
        <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr className="text-text-muted border-b border-border-default">
              <th className="text-left p-3">Nome</th>
              <th className="text-left p-3">Categoria</th>
              <th className="text-left p-3">Tamanho</th>
              <th className="text-left p-3">Modificado</th>
              <th className="text-left p-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {assets.map((asset: any) => (
              <tr key={asset.id} className="border-b border-border-default/50 hover:bg-bg-elevated">
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    {asset.ext && ['.png', '.jpg', '.jpeg', '.webp'].includes(asset.ext) ? <Image size={16} className="text-blue-400" /> : asset.ext && ['.obj', '.gltf', '.glb'].includes(asset.ext) ? <Box size={16} className="text-purple-400" /> : asset.ext && ['.mp4', '.webm'].includes(asset.ext) ? <Video size={16} className="text-amber-400" /> : <FileTextIcon size={16} className="text-text-muted" />}
                    <span className="truncate max-w-xs">{asset.name}</span>
                  </div>
                </td>
                <td className="p-3"><span className={`badge ${asset.category === 'image' ? 'badge-info' : asset.category === 'texture' ? 'badge-success' : asset.category === 'model' ? 'badge-purple' : asset.category === 'video' ? 'badge-warning' : 'badge-neutral'}`}>{asset.category}</span></td>
                <td className="p-3 text-text-muted font-mono">{formatBytes(asset.bytes || 0)}</td>
                <td className="p-3 text-text-dim">{asset.modified ? new Date(asset.modified).toLocaleString() : '—'}</td>
                <td className="p-3">
                  <div className="flex items-center gap-1">
                    <a href={`/api/fs/read?path=${encodeURIComponent(asset.path || '')}`} target="_blank" className="toolbar-btn" title="Abrir"><Eye size={12} /></a>
                    <a href={`/api/fs/read?path=${encodeURIComponent(asset.path || '')}`} download className="toolbar-btn" title="Baixar"><Download size={12} /></a>
                    <button onClick={() => onDelete(asset.id)} className="toolbar-btn text-error hover:bg-rose-500/10" title="Excluir"><Trash size={12} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-4 p-3 card" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <div className="text-center p-2"><div className="text-xl font-bold text-purple-400">{stats.total}</div><div className="text-xs text-text-muted">Total</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-blue-400">{stats.images}</div><div className="text-xs text-text-muted">Imagens</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-green-400">{stats.textures}</div><div className="text-xs text-text-muted">Texturas</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-purple-400">{stats.models}</div><div className="text-xs text-text-muted">Modelos</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-amber-400">{stats.videos}</div><div className="text-xs text-text-muted">Vídeos</div></div>
        <div className="text-center p-2"><div className="text-xl font-bold text-text-primary">{formatBytes(stats.size)}</div><div className="text-xs text-text-muted">Tamanho</div></div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex-1 min-w-[200px] relative">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-muted" />
          <input value={assetFilter} onChange={e => setAssetFilter(e.target.value)} placeholder="Filtrar por nome..." className="w-full pl-8 pr-4 py-2 input-sm bg-bg-surface border border-border-default rounded-lg text-text-primary" />
        </div>
        <select value={assetCategory} onChange={e => setAssetCategory(e.target.value)} className="input-sm bg-bg-surface border border-border-default rounded-lg text-text-primary min-w-[140px]">
          {categories.map(c => <option key={c} value={c}>{c === 'all' ? 'Todas' : c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
        </select>
        <div className="flex gap-1 ml-auto">
          <button onClick={() => setAssetView('grid')} className={`toolbar-btn ${assetView === 'grid' ? 'active' : ''}`} title="Grade"><Grid size={16} /></button>
          <button onClick={() => setAssetView('list')} className={`toolbar-btn ${assetView === 'list' ? 'active' : ''}`} title="Lista"><List size={16} /></button>
        </div>
      </div>

      {/* Assets Grid/List */}
      {renderAssetView()}
    </div>
  );
}

function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// ============================================
// Game Studio View
// ============================================
export function GameStudioView() {
  const [tab, setTab] = useState<string>('roblox');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [results, setResults] = useState<Array<{id: string, type: string, url: string, prompt: string, thumb?: string, metadata?: any}>>([]);

  const tabsConfig = [
    { id: 'roblox', icon: <Monitor size={16} />, label: 'Roblox', desc: 'Luau scripts, sistemas, Game Studio' },
    { id: 'unity', icon: <Layers3 size={16} />, label: 'Unity', desc: 'C# scripts, prefabs, scenes, URP/HDRP' },
    { id: 'godot', icon: <Compass size={16} />, label: 'Godot', desc: 'GDScript, nodes, scenes, export templates' },
    { id: 'assets', icon: <Package size={16} />, label: 'Assets', desc: 'Modelos, texturas, áudio, shaders' },
    { id: 'test', icon: <Microscope size={16} />, label: 'Testes', desc: 'Automação, playtest, CI/CD' },
  ];

  const generateGameAsset = async (type: string) => {
    setGenerating(true);
    try {
      const res = await api<any>('/api/game/generate', { method: 'POST', body: JSON.stringify({ type, prompt }) });
      if (res.ok && res.out) {
        const newResult = { id: crypto.randomUUID(), type, url: res.out, prompt: `${type}: ${prompt}`, thumb: res.out, metadata: { type } };
        setResults(prev => [newResult, ...prev.slice(0, 49)]);
      } else alert('Erro: ' + (res.reason || 'Falha na geração'));
    } catch (err: any) { alert('Erro: ' + (err?.message || String(err))); }
    finally { setGenerating(false); }
  };

  return (
    <div className="flex flex-col h-full bg-bg-deep">
      <div className="flex items-center justify-between px-4 py-3 bg-bg-elevated border-b border-border-default shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-600 to-amber-700 flex items-center justify-center text-white font-bold">▷</div>
          <div>
            <h2 className="font-bold text-text-primary">Game Studio</h2>
            <p className="text-xs text-text-muted">Desenvolvimento de jogos multi-engine</p>
          </div>
        </div>
      </div>

      <div className="tabs-bar" style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-default)' }}>
        {tabsConfig.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            title={t.desc}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4">
        {tab === 'roblox' && <RobloxDevPro prompt={prompt} setPrompt={setPrompt} generating={generating} onGenerate={generateGameAsset} results={results.filter(r => r.type === 'roblox')} />}
        {tab === 'unity' && <UnityDevPro prompt={prompt} setPrompt={setPrompt} generating={generating} onGenerate={generateGameAsset} results={results.filter(r => r.type === 'unity')} />}
        {tab === 'godot' && <GodotDevPro prompt={prompt} setPrompt={setPrompt} generating={generating} onGenerate={generateGameAsset} results={results.filter(r => r.type === 'godot')} />}
        {tab === 'assets' && <GameAssetsPro results={results.filter(r => r.type === 'asset')} />}
        {tab === 'test' && <GameTestPro />}
      </div>
    </div>
  );
}

function RobloxDevPro({ prompt, setPrompt, generating, onGenerate, results }: any) {
  const templates = [
    { id: 'inventory', label: 'Sistema de Inventário', desc: 'Slots, stacking, equip/unequip', icon: <Box size={16} /> },
    { id: 'leaderboard', label: 'Leaderboard', desc: 'Pontuação, ranks, DataStore', icon: <BarChart3 size={16} /> },
    { id: 'combat', label: 'Sistema de Combate', desc: 'Hitbox, dano, knockback, cooldown', icon: <Sword size={16} /> },
    { id: 'movement', label: 'Movimento Avançado', desc: 'Dash, wall-run, climb, vault', icon: <Move size={16} /> },
    { id: 'gui', label: 'GUI Framework', desc: 'HUD, menus, animações, temas', icon: <Monitor size={16} /> },
    { id: 'networking', label: 'Networking', desc: 'RemoteEvents, replicação, otimização', icon: <Network size={16} /> },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-full">
      <div className="lg:col-span-1 card p-4 flex flex-col" style={{ minWidth: 0, background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
        <h3 className="font-bold text-text-primary mb-4 flex items-center gap-2"><Monitor size={18} className="text-amber-400" /> Roblox Studio</h3>
        <div className="space-y-2 mb-4">
          {templates.map(t => (
            <button
              key={t.id}
              onClick={() => { setPrompt(t.desc); onGenerate(t.id); }}
              disabled={generating}
              className="w-full flex items-center gap-3 p-3 rounded-lg text-left transition-colors bg-bg-surface border border-border-default hover:border-purple-500/50"
            >
              <div className="w-10 h-10 rounded-lg bg-amber-600/20 flex items-center justify-center text-amber-400">{t.icon}</div>
              <div>
                <div className="font-medium text-text-primary">{t.label}</div>
                <div className="text-xs text-text-muted">{t.desc}</div>
              </div>
            </button>
          ))}
        </div>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          placeholder="Descreva o sistema Roblox desejado...\nEx: 'Sistema de crafting com receitas, ingredientes, estação de craft e XP'"
          className="flex-1 bg-bg-surface border border-border-default rounded-lg p-3 text-text-primary text-sm resize-none outline-none focus:border-purple-500 font-mono"
          rows={6}
        />
        <button onClick={() => onGenerate('custom')} disabled={generating || !prompt.trim()} className="btn-primary mt-3 w-full">
          {generating ? <span className="flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" /> Gerando...</span> : <span className="flex items-center justify-center gap-2"><Zap size={16} /> Gerar Script</span>}
        </button>
      </div>
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-text-primary">Scripts Gerados</h3>
        </div>
        {results.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <Monitor size={48} className="opacity-30" />
            <p>Nenhum script gerado</p>
            <p className="text-xs">Selecione um template ou descreva seu sistema</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {results.map((r: any) => (
              <div key={r.id} className="card p-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-lg bg-amber-600/20 flex items-center justify-center text-amber-400"><FileCode size={20} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-text-primary truncate">{r.prompt}</p>
                    <p className="text-xs text-text-muted font-mono">{r.metadata?.type || 'custom'}</p>
                  </div>
                  <div className="flex gap-2">
                    <a href={r.url} target="_blank" className="btn-sm btn-secondary"><Eye size={12} className="mr-1" /> Abrir</a>
                    <a href={r.url} download className="btn-sm btn-secondary"><Download size={12} className="mr-1" /> .lua</a>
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

function UnityDevPro({ prompt, setPrompt, generating, onGenerate, results }: any) {
  return (
    <div className="card p-6 flex flex-col items-center justify-center h-full" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
      <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center mb-4"><Layers3 size={32} className="text-white" /></div>
      <h3 className="font-bold text-text-primary text-xl mb-2">Unity Development</h3>
      <p className="text-text-muted text-center mb-4">Geração de C# scripts, prefabs, scenes e configurações URP/HDRP</p>
      <button className="btn-primary" onClick={() => onGenerate('unity')}>Gerar Componente Unity</button>
    </div>
  );
}

function GodotDevPro({ prompt, setPrompt, generating, onGenerate, results }: any) {
  return (
    <div className="card p-6 flex flex-col items-center justify-center h-full" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
      <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-green-600 to-green-700 flex items-center justify-center mb-4"><Compass size={32} className="text-white" /></div>
      <h3 className="font-bold text-text-primary text-xl mb-2">Godot Engine</h3>
      <p className="text-text-muted text-center mb-4">Geração de GDScript, nodes, scenes e export templates</p>
      <button className="btn-primary" onClick={() => onGenerate('godot')}>Gerar Script Godot</button>
    </div>
  );
}

function GameAssetsPro({ results }: any) {
  return (
    <div className="card p-6 flex flex-col items-center justify-center h-full" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
      <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center mb-4"><Package size={32} className="text-white" /></div>
      <h3 className="font-bold text-text-primary text-xl mb-2">Game Assets Library</h3>
      <p className="text-text-muted text-center mb-4">Modelos 3D, texturas PBR, áudio, shaders e partículas</p>
      <button className="btn-primary" onClick={() => {}}>Navegar Assets</button>
    </div>
  );
}

function GameTestPro() {
  return (
    <div className="card p-6 flex flex-col items-center justify-center h-full" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
      <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 flex items-center justify-center mb-4"><Microscope size={32} className="text-white" /></div>
      <h3 className="font-bold text-text-primary text-xl mb-2">Game Testing & QA</h3>
      <p className="text-text-muted text-center mb-4">Automação de playtest, performance profiling, CI/CD pipelines</p>
      <button className="btn-primary" onClick={() => {}}>Configurar Testes</button>
    </div>
  );
}

// ============================================
// Audit View
// ============================================
export function AuditView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Shield size={20} className="text-purple-400" /> Auditoria de Segurança</h2>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <div className="card p-8 max-w-2xl mx-auto" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
          <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-rose-600 to-rose-700 flex items-center justify-center mx-auto mb-4"><Shield size={32} className="text-white" /></div>
          <h3 className="font-bold text-text-primary text-xl mb-2 text-center">Em Desenvolvimento</h3>
          <p className="text-text-muted text-center mb-6">Auditoria de segurança, varredura de vulnerabilidades, compliance e relatórios de conformidade</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-bg-surface border border-border-default rounded-lg">
              <h4 className="font-medium text-text-primary mb-2">Recursos Planejados</h4>
              <ul className="text-sm text-text-muted space-y-1 list-disc list-inside">
                <li>SAST/DAST scanning</li>
                <li>Dependency vulnerability check</li>
                <li>Secret detection</li>
                <li>Compliance reports</li>
              </ul>
            </div>
            <div className="p-4 bg-bg-surface border border-border-default rounded-lg">
              <h4 className="font-medium text-text-primary mb-2">Integrações</h4>
              <ul className="text-sm text-text-muted space-y-1 list-disc list-inside">
                <li>GitHub Security Advisories</li>
                <li>NVD / CVE database</li>
                <li>OWASP Top 10</li>
                <li>Custom rules engine</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Settings View
// ============================================
export function SettingsView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Settings size={20} className="text-purple-400" /> Configurações</h2>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <div className="card p-8 max-w-2xl mx-auto" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
          <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center mx-auto mb-4"><Settings size={32} className="text-white" /></div>
          <h3 className="font-bold text-text-primary text-xl mb-2 text-center">Em Desenvolvimento</h3>
          <p className="text-text-muted text-center mb-6">Painel de configurações unificado: provedores, modelos, temas, atalhos, privacidade, backup</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-bg-surface border border-border-default rounded-lg">
              <h4 className="font-medium text-text-primary mb-2">Categorias</h4>
              <ul className="text-sm text-text-muted space-y-1 list-disc list-inside">
                <li>Provedores & Modelos IA</li>
                <li>Aparência & Temas</li>
                <li>Atalhos de Teclado</li>
                <li>Privacidade & Dados</li>
                <li>Backup & Sync</li>
                <li>Advanced / Developer</li>
              </ul>
            </div>
            <div className="p-4 bg-bg-surface border border-border-default rounded-lg">
              <h4 className="font-medium text-text-primary mb-2">Ações Rápidas</h4>
              <div className="space-y-2">
                <button className="btn-secondary w-full justify-start text-sm">Exportar Configurações</button>
                <button className="btn-secondary w-full justify-start text-sm">Importar Configurações</button>
                <button className="btn-secondary w-full justify-start text-sm">Resetar para Padrão</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Execution Plan View
// ============================================
export function ExecutionPlanView({ tasks, agents }: { tasks: any[]; agents: any[] }) {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><ZapIcon size={20} className="text-purple-400" /> Plano de Execução</h2>
      </div>
      <div className="flex-1 overflow-auto p-4">
        {tasks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)' }}>
            <ZapIcon size={48} className="opacity-30" />
            <p>Nenhuma tarefa registrada</p>
            <p className="text-xs">Execute uma tarefa para ver o plano aqui</p>
          </div>
        ) : (
          <div className="space-y-3">
            {tasks.map((task, i) => (
              <div key={i} className="card p-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="flex items-center gap-3 mb-2">
                  <span className={`badge ${isActive(task.status) ? 'badge-running' : task.status === 'completed' || task.status === 'success' || task.status === 'done' ? 'badge-success' : task.status === 'error' || task.status === 'failed' ? 'badge-error' : 'badge-neutral'}`}>
                    {getStatusLabel(task.status)}
                  </span>
                  <h3 className="font-semibold text-text-primary">{task.label || task.currentStep || 'Tarefa'}</h3>
                  <span className="ml-auto text-text-muted text-sm">{task.agent || '—'}</span>
                </div>
                <div className="text-sm text-text-muted mb-3">{task.currentStep || 'Aguardando...'}</div>
                {typeof task.progress === 'number' && (
                  <div className="h-2 bg-bg-elevated rounded-full overflow-hidden">
                    <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, task.progress))}%` }} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================
// Models View
// ============================================
export function ModelsView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Brain size={20} className="text-purple-400" /> Modelos de IA</h2>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)', margin: '1rem' }}>
        <Brain size={48} className="opacity-30" />
        <p>Gerenciamento de modelos em desenvolvimento</p>
        <p className="text-xs">Configure provedores e modelos nas configurações</p>
      </div>
    </div>
  );
}

// ============================================
// Memory View
// ============================================
export function MemoryView({ project }: { project: string }) {
  const [memory, setMemory] = useState<any>(null);
  const [shared, setShared] = useState<any>(null);

  useEffect(() => {
    api<any>(`/api/project/memory?project=${encodeURIComponent(project)}`).then(d => setMemory(d)).catch(() => {});
    api<any>('/api/shared-memory').then(d => setShared(d)).catch(() => {});
  }, [project]);

  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Database size={20} className="text-purple-400" /> Memória Contextual e Compartilhada</h2>
        <p className="text-xs text-text-muted">Contexto persistente do projeto {project}</p>
      </div>
      <div className="flex-1 overflow-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
          <h3 className="font-semibold text-text-primary mb-2">Memória do Projeto</h3>
          <pre className="text-xs text-text-muted font-mono whitespace-pre-wrap">{memory ? JSON.stringify(memory, null, 2) : 'Sem dados de memória para este projeto.'}</pre>
        </div>
        <div className="card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
          <h3 className="font-semibold text-text-primary mb-2">Memória Compartilhada</h3>
          <pre className="text-xs text-text-muted font-mono whitespace-pre-wrap">{shared ? JSON.stringify(shared, null, 2) : 'Sem entradas na memória compartilhada.'}</pre>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Diagnostics View - Integrated Diagnostic Dashboard
// ============================================
export function DiagnosticsView() {
  const [data, setData] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningValidation, setRunningValidation] = useState(false);
  const [validationProgress, setValidationProgress] = useState<string>('');
  const [lastRun, setLastRun] = useState<string>('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('walker:diagnostics:history');
      if (saved) setHistory(JSON.parse(saved));
    } catch {}
  }, []);

  const saveHistory = useCallback((newEntry: any) => {
    const updated = [newEntry, ...history.slice(0, 19)];
    setHistory(updated);
    try { localStorage.setItem('walker:diagnostics:history', JSON.stringify(updated)); } catch {}
  }, [history]);

  const load = useCallback(async () => {
    setLoading(true);
    const targets = {
      status: '/api/status',
      hardware: '/api/hardware',
      resources: '/api/resources',
      multimodal: '/api/multimodal/status',
      studio: '/api/studio/capabilities',
      diagnostics: '/api/diagnostics',
    };
    const res = await Promise.allSettled(Object.entries(targets).map(async ([k, url]) => [k, await api<any>(url)] as const));
    const out: Record<string, any> = {};
    res.forEach((r, idx) => {
      const k = Object.keys(targets)[idx];
      out[k] = r.status === 'fulfilled' ? { ok: true, data: r.value[1] } : { ok: false, error: r.reason?.message || 'Erro' };
    });
    setData(out);
    setLoading(false);
  }, []);

  const runFullValidation = useCallback(async () => {
    setRunningValidation(true);
    setValidationProgress('Iniciando validação completa...');
    
    try {
      const res = await api<any>('/api/diagnostics/full-validation', { 
        method: 'POST',
        body: JSON.stringify({})
      });
      
      setValidationProgress('Validação concluída!');
      setLastRun(new Date().toLocaleString('pt-BR'));
      
      saveHistory({
        timestamp: new Date().toISOString(),
        score: res?.score?.totalScore || 0,
        status: res?.score?.totalScore >= 80 ? 'success' : res?.score?.totalScore >= 60 ? 'warning' : 'error',
        details: res
      });
      
      await load();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setValidationProgress(`Erro: ${msg}`);
      saveHistory({
        timestamp: new Date().toISOString(),
        score: 0,
        status: 'error',
        error: msg
      });
    } finally {
      setRunningValidation(false);
      setTimeout(() => setValidationProgress(''), 3000);
    }
  }, [load, saveHistory]);

  useEffect(() => { void load(); }, [load]);

  const statusData = data?.status?.data;
  const resources = data?.resources?.data?.snapshot;
  const hardware = data?.hardware?.data;
  const diagnostics = data?.diagnostics?.data;

  const fmt = (v: unknown, suffix = '') => typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 + suffix : '—';
  const bytes = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? (v / 1024 / 1024).toFixed(1) + ' MB' : '—';

  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      'funcional': 'badge-success',
      'degradado': 'badge-warning',
      'indisponível': 'badge-error',
      'não configurado': 'badge-neutral',
      'falha': 'badge-error',
      'não testado': 'badge-neutral',
    };
    return badges[status] || 'badge-neutral';
  };

  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <div>
          <h2 className="font-bold text-text-primary flex items-center gap-2">
            <LayoutDashboard size={20} className="text-purple-400" />
            Dashboard de Diagnóstico Integrado
          </h2>
          <p className="text-xs text-text-muted mt-1">Validação em tempo real dos subsistemas · Histórico de avaliações · Execução sob demanda</p>
        </div>
        <div className="flex items-center gap-2">
          {lastRun && <span className="text-xs text-text-muted">Última execução: {lastRun}</span>}
          <button 
            onClick={() => void runFullValidation()} 
            disabled={runningValidation || loading}
            className="btn-primary flex items-center gap-2"
          >
            {runningValidation ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Executando...
              </>
            ) : (
              <>
                <Play size={14} />
                Executar Validação Completa
              </>
            )}
          </button>
        </div>
      </div>

      {/* Validation Progress */}
      {runningValidation && validationProgress && (
        <div className="px-4 py-2 bg-purple-600/10 border-b border-purple-500/30 text-purple-300 text-sm flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" />
          <span>{validationProgress}</span>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-auto p-4 scrollbar-thin">
        {!data && !loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim">
            <Loader2 size={48} className="animate-spin text-purple-400" />
            <p>Carregando diagnóstico...</p>
          </div>
        ) : (
          <>
            {/* Score Summary Card */}
            {diagnostics?.ok && diagnostics.data && (
              <div className="card p-4 mb-4 card-hover" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl flex items-center justify-center text-2xl font-bold text-white" style={{ 
                      background: diagnostics.data.coreValidation?.verified ? 'linear-gradient(135deg, #22c55e, #16a34a)' : 
                               diagnostics.data.counts?.funcional > 10 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ef4444, #dc2626)' 
                    }}>
                      {diagnostics.data.coreValidation?.verified ? '✓' : diagnostics.data.counts?.funcional > 10 ? '⚠' : '✗'}
                    </div>
                    <div>
                      <h3 className="font-bold text-text-primary">Diagnóstico do Sistema</h3>
                      <p className="text-xs text-text-muted">
                        {diagnostics.data.counts?.funcional || 0} funcionais · {diagnostics.data.counts?.degradado || 0} degradados · 
                        {diagnostics.data.counts?.falha || 0} falhas · {diagnostics.data.counts?.indisponível || 0} indisponíveis
                      </p>
                    </div>
                  </div>
                  {diagnostics.data.coreValidation && (
                    <div className="text-right">
                      <div className="text-3xl font-bold text-purple-400">
                        {diagnostics.data.coreValidation.verified ? 'VALIDADO' : 'PENDENTE'}
                      </div>
                      <div className="text-xs text-text-muted">Core Modules</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Subsystems Matrix */}
            {diagnostics?.ok && diagnostics.data?.subsystems && (
              <div className="card p-4 mb-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2">
                  <Server size={18} className="text-purple-400" /> Matriz de Subsistemas ({diagnostics.data.subsystems.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
                    <thead>
                      <tr className="text-text-muted border-b border-border-default">
                        <th className="text-left p-2">Subsistema</th>
                        <th className="text-left p-2">Status</th>
                        <th className="text-left p-2">Detalhe / Evidência</th>
                        <th className="text-left p-2">Testes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diagnostics.data.subsystems.map((s: any, i: number) => (
                        <tr key={i} className="border-b border-border-default/50 hover:bg-bg-elevated">
                          <td className="p-2 font-mono text-text-primary">{s.name}</td>
                          <td className="p-2">
                            <span className={`badge ${getStatusBadge(s.status)}`}>{s.status}</span>
                          </td>
                          <td className="p-2 text-text-muted max-w-md truncate">{s.detail}</td>
                          <td className="p-2">
                            {s.evidence?.tests ? (
                              <span className="text-xs font-mono">
                                {s.evidence.tests.filter((t: any) => t.verified).length}/{s.evidence.tests.length}
                                {s.evidence.verified && <span className="text-success ml-1">✓</span>}
                              </span>
                            ) : (
                              <span className="text-xs text-text-dim">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Core Validation Details */}
            {diagnostics?.ok && diagnostics.data?.coreValidation && (
              <div className="card p-4 mb-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2">
                  <Shield size={18} className="text-purple-400" /> Validação de Módulos Core (Evidência Real)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                  {Object.entries(diagnostics.data.coreValidation).map(([key, val]: [string, any]) => (
                    <div key={key} className="p-3 rounded-lg" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-text-primary capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                        <span className={`badge ${val.verified ? 'badge-success' : 'badge-error'}`}>
                          {val.verified ? 'Verificado' : 'Falhou'}
                        </span>
                      </div>
                      {val.tests && val.tests.length > 0 && (
                        <div className="space-y-1 text-xs">
                          {val.tests.map((t: any, idx: number) => (
                            <div key={idx} className="flex items-center justify-between text-text-muted">
                              <span>{t.test}</span>
                              <span className={t.verified ? 'text-success' : 'text-error'}>
                                {t.verified ? '✓' : '✗'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* System Resources */}
            {resources && (
              <div className="card p-4 mb-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2">
                  <Cpu size={18} className="text-purple-400" /> Recursos do Sistema
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="p-3 rounded-lg" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                    <small className="text-text-muted block mb-1">CPU</small>
                    <strong className="text-xl font-bold text-text-primary">{fmt(resources.cpu?.loadPct, '%')}</strong>
                    <p className="text-text-muted text-sm">{resources.cpu?.model || 'Não informado'}</p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                    <small className="text-text-muted block mb-1">RAM</small>
                    <strong className="text-xl font-bold text-text-primary">{fmt(resources.ram?.usedPct, '%')}</strong>
                    <p className="text-text-muted text-sm">{fmt(resources.ram?.totalGB)} GB total</p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                    <small className="text-text-muted block mb-1">VRAM</small>
                    <strong className="text-xl font-bold text-text-primary">{fmt(resources.vram?.vramMB ?? resources.gpu?.vramMB, ' MB')}</strong>
                    <p className="text-text-muted text-sm">{resources.gpu?.name || 'Não informado'}</p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                    <small className="text-text-muted block mb-1">Temp. GPU</small>
                    <strong className="text-xl font-bold text-text-primary">{fmt(resources.gpu?.temperature, ' °C')}</strong>
                    <p className="text-text-muted text-sm">Sensor do hardware</p>
                  </div>
                </div>
              </div>
            )}

            {/* Hardware Info */}
            {hardware && (
              <div className="card p-4 mb-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
                <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2">
                  <Monitor size={18} className="text-purple-400" /> Hardware Detectado
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                  <div><strong>CPU:</strong> {hardware.cpu?.model || hardware.cpuModel || 'N/D'} ({hardware.cpu?.threads || hardware.cpuThreads || 'N/D'} threads)</div>
                  <div><strong>RAM Total:</strong> {hardware.totalRamGB || 'N/D'} GB</div>
                  <div><strong>GPU:</strong> {hardware.gpu?.name || 'N/D'} ({hardware.gpu?.vramTotalMB || hardware.gpu?.vram || 'N/D'} MB VRAM)</div>
                </div>
              </div>
            )}

            {/* History */}
            <div className="card p-4" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-lg)' }}>
              <h3 className="font-semibold mb-3 text-text-primary flex items-center gap-2">
                <History size={18} className="text-purple-400" /> Histórico de Avaliações
              </h3>
              {history.length === 0 ? (
                <p className="text-text-muted text-sm">Nenhuma avaliação executada ainda. Clique em "Executar Validação Completa" para iniciar.</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-auto scrollbar-thin">
                  {history.map((h, i) => (
                    <div key={i} className="p-3 rounded-lg flex items-center justify-between" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)' }}>
                      <div className="flex items-center gap-3">
                        <span className={`badge ${h.status === 'success' ? 'badge-success' : h.status === 'warning' ? 'badge-warning' : 'badge-error'}`}>
                          {h.status === 'success' ? 'Sucesso' : h.status === 'warning' ? 'Atenção' : 'Falha'}
                        </span>
                        <div>
                          <div className="font-mono text-sm text-text-primary">{new Date(h.timestamp).toLocaleString('pt-BR')}</div>
                          <div className="text-xs text-text-muted">{h.error || `${Object.keys(h.details || {}).length} subsistemas verificados`}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-bold text-purple-400">{h.score || 0}/100</div>
                        <div className="text-xs text-text-muted">Pontuação</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================
// Game Engine View
// ============================================
export function GameEngineView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Package size={20} className="text-purple-400" /> Game Engine</h2>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)', margin: '1rem' }}>
        <Package size={48} className="opacity-30" />
        <p>Game Engine View - Em desenvolvimento</p>
        <p className="text-xs">Integração com engines de jogos</p>
      </div>
    </div>
  );
}

// ============================================
// Autonomous View
// ============================================
export function AutonomousView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><ZapIcon size={20} className="text-purple-400" /> Modo Autônomo</h2>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)', margin: '1rem' }}>
        <ZapIcon size={48} className="opacity-30" />
        <p>Modo Autônomo - Em desenvolvimento</p>
        <p className="text-xs">Execução autônoma de tarefas complexas</p>
      </div>
    </div>
  );
}

// ============================================
// Creative Studio View
// ============================================
export function CreativeStudioView() {
  return (
    <div className="h-full w-full flex flex-col bg-bg-deep">
      <div className="p-4 border-b border-border-default bg-bg-elevated shrink-0">
        <h2 className="font-bold text-text-primary flex items-center gap-2"><Sparkles size={20} className="text-purple-400" /> Creative Studio</h2>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-text-dim card" style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-default)', borderRadius: 'var(--radius-xl)', margin: '1rem' }}>
        <Sparkles size={48} className="opacity-30" />
        <p>Creative Studio - Em desenvolvimento</p>
        <p className="text-xs">Design 3D, assets, shaders e criativo</p>
      </div>
    </div>
  );
}