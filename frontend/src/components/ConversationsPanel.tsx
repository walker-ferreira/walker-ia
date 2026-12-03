import { useEffect, useState } from 'react';
import { Plus, Search, Trash2, Pencil, MessageSquare } from 'lucide-react';
import { api } from '../api';

interface Session { id: string; title: string; updatedAt: string; messages: number; }
interface Props { onLoad: (id: string) => void; activeId: string | null; }

export default function ConversationsPanel({ onLoad, activeId }: Props) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [q, setQ] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  const load = () => api<{ sessions: Session[] }>('/api/conversations/sessions').then(d => setSessions(d.sessions || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const newSession = async () => {
    await api('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) });
    await load();
  };
  const rename = async (s: Session) => {
    const title = prompt('Novo título:', s.title);
    if (title == null) return;
    await api('/api/conversations/session/rename', { method: 'POST', body: JSON.stringify({ id: s.id, title }) });
    await load();
  };
  const del = async (id: string) => {
    await api('/api/conversations/session/delete', { method: 'POST', body: JSON.stringify({ id }) });
    setConfirmDel(null);
    await load();
  };

  const filtered = sessions.filter(s => (s.title || '').toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex flex-col h-full bg-bg">
      <div className="flex items-center gap-1 px-2 h-9 border-b border-border bg-bg-elev shrink-0">
        <span className="text-[11px] font-bold text-text-muted">CONVERSA</span>
        <button onClick={newSession} title="Nova conversa" className="ml-auto w-7 h-7 rounded-sm hover:bg-panel text-text-muted hover:text-purple flex items-center justify-center"><Plus size={15} /></button>
      </div>
      <div className="px-2 py-1.5 border-b border-border shrink-0">
        <div className="flex items-center gap-1.5 bg-panel border border-border rounded-sm px-2 py-1">
          <Search size={13} className="text-text-dim" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Pesquisar..." className="flex-1 bg-transparent outline-none text-[11.5px] text-text" />
        </div>
      </div>
      <div className="flex-1 overflow-auto py-1">
        {filtered.map(s => (
          <div key={s.id} className={`group flex items-center gap-1 px-2 py-1.5 hover:bg-panel ${activeId === s.id ? 'bg-purple/10' : ''}`}>
            <button onClick={() => onLoad(s.id)} className="flex items-center gap-1.5 flex-1 min-w-0 text-left">
              <MessageSquare size={13} className="text-text-dim shrink-0" />
              <span className="truncate text-[12px] text-text-muted">{s.title || 'Sem título'}</span>
            </button>
            <span className="text-[9.5px] text-text-dim opacity-0 group-hover:opacity-100 flex gap-0.5">
              <button onClick={() => rename(s)} title="Renomear" className="hover:text-purple p-0.5"><Pencil size={12} /></button>
              {confirmDel === s.id
                ? <button onClick={() => del(s.id)} title="Confirmar exclusão" className="text-rose p-0.5">?</button>
                : <button onClick={() => setConfirmDel(s.id)} title="Excluir" className="hover:text-rose p-0.5"><Trash2 size={12} /></button>}
            </span>
          </div>
        ))}
        {filtered.length === 0 && <div className="px-3 py-2 text-[11px] text-text-dim">Nenhuma conversa.</div>}
      </div>
    </div>
  );
}