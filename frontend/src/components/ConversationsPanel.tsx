import { useEffect, useState } from 'react';
import { Plus, Search, Trash2, Pencil, MessageSquare, Clock, Pin, PinOff, MoreVertical, Check, X } from 'lucide-react';
import { api } from '../api';

interface Session { id: string; title: string; updatedAt: string; messages: number; pinned?: boolean; }
interface Props { onLoad: (id: string) => void; activeId: string | null; }

export default function ConversationsPanel({ onLoad, activeId }: Props) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [q, setQ] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  const load = () => api<{ sessions: Session[] }>('/api/conversations/sessions').then(d => setSessions(d.sessions || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const newSession = async () => {
    await api('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) });
    await load();
  };
  const startRename = (s: Session) => { setRenaming(s.id); setRenameTitle(s.title); };
  const saveRename = async (id: string) => {
    await api('/api/conversations/session/rename', { method: 'POST', body: JSON.stringify({ id, title: renameTitle }) });
    setRenaming(null); setRenameTitle(''); await load();
  };
  const togglePin = async (id: string, pinned: boolean) => {
    // TODO: implement pin endpoint
  };
  const del = async (id: string) => {
    await api('/api/conversations/session/delete', { method: 'POST', body: JSON.stringify({ id }) });
    setConfirmDel(null); await load();
  };

  const filtered = sessions
    .sort((a, b) => (b.pinned === a.pinned ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() : (b.pinned ? -1 : 1)))
    .filter(s => (s.title || '').toLowerCase().includes(q.toLowerCase()));

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (days === 1) return 'Ontem';
    if (days < 7) return d.toLocaleDateString('pt-BR', { weekday: 'short' });
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  };

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 h-10 border-b border-border bg-bg-elev/50 shrink-0">
        <div className="flex items-center gap-1.5">
          <MessageSquare size={16} className="text-purple-400" />
          <span className="font-semibold text-sm text-text">Conversas</span>
        </div>
        <div className="flex-1" />
        <button onClick={newSession} title="Nova conversa (Ctrl+N)" className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-purple-400 hover:bg-panel transition-colors" aria-label="Nova conversa">
          <Plus size={16} />
        </button>
      </div>

      {/* Search */}
      <div className="px-2 py-2 border-b border-border shrink-0">
        <div className="relative">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-dim" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Pesquisar conversas..."
            className="w-full bg-panel border border-border rounded-lg px-8 py-1.5 text-sm text-text placeholder:text-text-dim outline-none focus:border-purple-500/50" />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto py-1 pr-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center">
            <MessageSquare size={32} className="text-text-dim/30 mb-3" />
            <p className="text-text-dim text-sm">Nenhuma conversa encontrada</p>
            <button onClick={newSession} className="btn-secondary mt-3 text-xs">Criar primeira conversa</button>
          </div>
        ) : (
          filtered.map(s => (
            <ConversationItem
              key={s.id}
              session={s}
              active={activeId === s.id}
              onLoad={() => onLoad(s.id)}
              onRename={startRename}
              onDelete={() => setConfirmDel(s.id)}
              onPin={() => togglePin(s.id, !s.pinned)}
              renaming={renaming === s.id}
              renameTitle={renameTitle}
              onRenameChange={setRenameTitle}
              onRenameSave={() => saveRename(s.id)}
              onRenameCancel={() => { setRenaming(null); setRenameTitle(''); }}
              confirmDel={confirmDel === s.id}
              onConfirmDel={() => del(s.id)}
              onCancelDel={() => setConfirmDel(null)}
              formatDate={formatDate}
            />
          ))
        )}
      </div>
    </div>
  );
}

function ConversationItem({
  session, active, onLoad, onRename, onDelete, onPin,
  renaming, renameTitle, onRenameChange, onRenameSave, onRenameCancel,
  confirmDel, onConfirmDel, onCancelDel, formatDate
}: {
  session: any; active: boolean; onLoad: () => void; onRename: (s: any) => void; onDelete: () => void; onPin: () => void;
  renaming: boolean; renameTitle: string; onRenameChange: (v: string) => void; onRenameSave: () => void; onRenameCancel: () => void;
  confirmDel: boolean; onConfirmDel: () => void; onCancelDel: () => void; formatDate: (iso: string) => string;
}) {
  return (
    <div className={`group relative px-2 py-1.5 rounded-lg transition-colors ${active ? 'bg-purple-600/10' : 'hover:bg-panel/50'}`}>
      {!renaming ? (
        <button onClick={onLoad} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left transition-colors">
          <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-purple-600/15 flex items-center justify-center">
            <MessageSquare size={14} className="text-purple-400" />
          </div>
          <div className="flex-1 min-w-0 flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-sm text-text">{session.title || 'Sem título'}</span>
              {session.pinned && <Pin size={11} className="text-amber-400" />}
            </div>
            <div className="flex items-center gap-2 text-[10px] text-text-dim">
              <span className="font-mono">{session.messages} msgs</span>
              <span>{formatDate(session.updatedAt)}</span>
            </div>
          </div>
          <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5">
            <button onClick={onRename} className="p-1 rounded hover:bg-panel text-text-muted hover:text-purple-400" title="Renomear"><Pencil size={12} /></button>
            <button onClick={onPin} className="p-1 rounded hover:bg-panel text-text-muted hover:text-amber-400" title={session.pinned ? 'Desafixar' : 'Fixar'}>
              {session.pinned ? <PinOff size={12} /> : <Pin size={12} />}
            </button>
            <button onClick={onDelete} className="p-1 rounded hover:bg-panel text-text-muted hover:text-rose-400" title="Excluir"><Trash2 size={12} /></button>
          </div>
        </button>
      ) : (
        <div className="flex items-center gap-2 px-2 py-1.5">
          <input
            value={renameTitle} onChange={e => onRenameChange(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && onRenameSave()}
            onBlur={onRenameCancel}
            autoFocus
            className="flex-1 input-sm text-sm"
            placeholder="Novo título"
          />
          <button onClick={onRenameSave} className="p-1.5 rounded hover:bg-panel text-purple-400" title="Salvar"><Check size={14} /></button>
          <button onClick={onRenameCancel} className="p-1.5 rounded hover:bg-panel text-text-muted" title="Cancelar"><X size={14} /></button>
        </div>
      )}
      {confirmDel && (
        <div className="absolute inset-0 bg-slate-900/90 backdrop-blur flex items-center justify-center rounded-lg animate-fade-in z-10">
          <div className="bg-card border border-border rounded-lg p-4 w-[280px] animate-slide-up">
            <p className="text-text mb-3">Excluir "<span className="font-medium">{session.title}</span>"?</p>
            <p className="text-text-dim text-sm mb-4">Esta ação não pode ser desfeita.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={onCancelDel} className="btn-secondary text-xs">Cancelar</button>
              <button onClick={onConfirmDel} className="btn-danger text-xs">Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}