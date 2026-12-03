import { useEffect, useState } from 'react';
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
      {src ? <iframe src={src} className="flex-1 w-full bg-white" /> : <div className="flex-1 flex items-center justify-center text-text-dim text-sm">Digite uma URL para navegar.</div>}
    </div>
  );
}

export function View3DView() {
  const [msg, setMsg] = useState('Visualizador 3D (Three.js) — carregue um modelo .glb/.obj');
  return <div className="h-full flex flex-col items-center justify-center gap-3 bg-bg"><div className="w-20 h-20 rounded-xl border border-border bg-panel flex items-center justify-center text-3xl text-purple">◇</div><p className="text-text-muted text-sm px-6 text-center">{msg}</p></div>;
}

export function StudioView() {
  return <div className="h-full flex flex-col items-center justify-center gap-2 bg-bg"><p className="text-text font-bold">Creative Studio</p><p className="text-text-muted text-sm">Imagens, texturas, modelos 3D, áudio e vídeo.</p></div>;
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