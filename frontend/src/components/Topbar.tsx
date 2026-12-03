import { useEffect, useState } from 'react';
import { Cpu, MemoryStick, CircuitBoard, Plug, Coins, Pause, Square, Bell, Settings, GitBranch } from 'lucide-react';
import { api } from '../api';
import type { ResourcesData, StatusData } from '../types';

interface Props {
  mode: string;
  model: string;
  onMode: (m: string) => void;
  onModel: (m: string) => void;
  onPause: () => void;
  onStop: () => void;
  onSettings: () => void;
}

const MODES = ['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'];

export default function Topbar({ mode, model, onMode, onModel, onPause, onStop, onSettings }: Props) {
  const [m, setM] = useState({ cpu: '0%', ram: '0%', gpu: '0MB', api: '0/0', tok: '0' });
  const [status, setStatus] = useState('Iniciando...');
  const [busy, setBusy] = useState(false);
  const [models, setModels] = useState<{ id: string; label?: string }[]>([]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await api<ResourcesData>('/api/resources');
        const s = r.snapshot || {};
        const cpu = s.cpu ? Math.min(100, Math.round((s.cpu.loadAvg || 0) / (s.cpu.cores || 1) * 100)) : 0;
        const ram = s.ram?.usedPct ?? 0;
        const vram = s.vram?.usableMB ?? s.gpu?.vramMB ?? 0;
        let apis = '0/0';
        try { const p: any = await api('/api/providers/optimized'); const ks = Object.keys(p.providers || {}); apis = `${ks.filter(k => p.providers[k].configured).length}/${ks.length}`; } catch {}
        let tok = '0';
        try { const st: any = await api('/api/status'); tok = String(st.aiUsage?.totalTokens ?? st.aiUsage?.total ?? 0); setStatus(st.running ? 'Executando...' : 'Pronto'); setBusy(st.running); } catch {}
        if (alive) setM({ cpu: cpu + '%', ram: Math.round(ram) + '%', gpu: Math.round(vram) + 'MB', api: apis, tok });
      } catch {}
    };
    tick();
    api<any>('/api/models').then(d => { if (alive) setModels(d.models || []); }).catch(() => {});
    const id = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <header className="flex items-center gap-3 h-12 px-3 bg-bg-elev border-b border-border shrink-0">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-md bg-gradient-to-br from-purple to-purple-2 flex items-center justify-center font-extrabold text-white text-sm shadow-lg">W</div>
        <div className="font-extrabold text-sm tracking-wide">WALKER <span className="text-purple">IA</span> <em className="text-[10px] text-purple not-italic">8.1</em></div>
      </div>
      <div className="w-px h-5 bg-border mx-1" />
      <div className="flex items-center gap-1 text-[11px] text-text-muted px-2 py-1 border border-border rounded-md bg-panel">
        <GitBranch size={13} /> <span>SKY-HATCH-LEGENDS</span>
      </div>
      <div className="flex-1" />
      <div className="hidden lg:flex items-center gap-1.5">
        <Metric icon={<Cpu size={13} />} v={m.cpu} t="CPU" />
        <Metric icon={<MemoryStick size={13} />} v={m.ram} t="RAM" />
        <Metric icon={<CircuitBoard size={13} />} v={m.gpu} t="GPU VRAM" />
        <Metric icon={<Plug size={13} />} v={m.api} t="APIs" />
        <Metric icon={<Coins size={13} />} v={m.tok} t="Tokens" />
      </div>
      <select value={mode} onChange={e => onMode(e.target.value)} className="bg-panel border border-border text-text rounded-sm px-2 py-1.5 text-xs cursor-pointer outline-none">
        {MODES.map(x => <option key={x} value={x}>Modo: {x.replace('AUTOFREE', 'AUTO FREE')}</option>)}
      </select>
      <select value={model} onChange={e => onModel(e.target.value)} className="bg-panel border border-border text-text rounded-sm px-2 py-1.5 text-xs cursor-pointer outline-none max-w-[160px]">
        <option value="auto">Modelo: Automático</option>
        {models.map(mm => <option key={mm.id} value={mm.id}>{mm.label || mm.id}</option>)}
      </select>
      <div className="flex items-center gap-1.5 text-[11.5px] text-text-muted px-2.5 py-1 border border-border rounded-full bg-panel">
        <span className={`w-2 h-2 rounded-full ${busy ? 'bg-amber' : 'bg-emerald'}`} />
        <span className="hidden xl:inline">{status}</span>
      </div>
      <button onClick={onPause} title="Pausar/Retomar" className="w-8 h-8 rounded-sm bg-panel border border-border text-text-muted hover:border-purple hover:text-purple flex items-center justify-center"><Pause size={15} /></button>
      <button onClick={onStop} title="Cancelar" className="w-8 h-8 rounded-sm bg-panel border border-border text-text-muted hover:border-rose hover:text-rose flex items-center justify-center"><Square size={14} /></button>
      <button onClick={onSettings} title="Configurações" className="w-8 h-8 rounded-sm bg-panel border border-border text-text-muted hover:border-purple hover:text-purple flex items-center justify-center"><Settings size={15} /></button>
    </header>
  );
}

function Metric({ icon, v, t }: { icon: React.ReactNode; v: string; t: string }) {
  return <div title={t} className="flex items-center gap-1 text-[11px] text-text-muted px-2 py-1 border border-border rounded-sm bg-panel tabular-nums"><span className="text-purple">{icon}</span>{v}</div>;
}