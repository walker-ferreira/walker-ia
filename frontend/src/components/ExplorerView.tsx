import { useEffect, useState } from 'react';
import { Folder, FileText, ChevronUp } from 'lucide-react';
import { api } from '../api';
import type { FsData } from '../types';

interface Props { onOpen: (path: string, name: string) => void; project?: string; }

export default function ExplorerView({ onOpen, project }: Props) {
  const [path, setPath] = useState('');
  const [entries, setEntries] = useState<FsData['entries']>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    const query = path ? `?path=${encodeURIComponent(path)}` : '?';
    const projectParam = project ? `${query}project=${encodeURIComponent(project)}` : query;
    api<FsData>('/api/fs' + projectParam)
      .then(d => { if (alive) { setEntries(d.entries || []); setErr(''); } })
      .catch(e => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [path, project]);

  const parent = () => setPath(p => p.split(/[\\/]/).slice(0, -1).join('/'));

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-3 h-9 border-b border-border bg-bg-elev text-[11px] text-text-dim shrink-0">
        <span className="truncate">{path || 'workspace'}</span>
        {path && <button onClick={parent} title="Voltar" className="ml-auto hover:text-purple"><ChevronUp size={14} /></button>}
      </div>
      <div className="flex-1 overflow-auto py-1">
        {err && <div className="px-3 py-2 text-xs text-rose">{err}</div>}
        {entries.map(e => (
          <button key={e.path} onClick={() => e.dir ? setPath(e.path) : onOpen(e.path, e.name)}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-[12.5px] text-text-muted hover:bg-panel hover:text-text text-left">
            {e.dir ? <Folder size={14} className="text-amber shrink-0" /> : <FileText size={14} className="text-text-dim shrink-0" />}
            <span className="truncate">{e.name}</span>
          </button>
        ))}
        {!err && entries.length === 0 && <div className="px-3 py-2 text-xs text-text-dim">(vazio)</div>}
      </div>
    </div>
  );
}