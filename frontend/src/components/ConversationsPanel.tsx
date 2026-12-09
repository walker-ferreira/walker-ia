import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Plus, Search, Trash2, Pencil, MessageSquare, Clock, Pin, PinOff,
  MoreVertical, Check, X, Archive, Download, RotateCcw, Filter,
  Loader2, Copy, ChevronRight, ChevronDown, CheckSquare, Square,
  Menu, ExternalLink, Flag, Trash
} from 'lucide-react';
import { api } from '../api';

interface Session {
  id: string;
  title: string;
  updatedAt: string;
  createdAt: string;
  messages: number;
  pinned?: boolean;
  archived?: boolean;
  project?: string;
  customTitle?: boolean;
}

interface Props {
  onLoad: (id: string) => void;
  activeId: string | null;
  project?: string;
}

type DateGroup = 'pinned' | 'today' | 'yesterday' | 'last7days' | 'older';

function groupSessions(sessions: Session[]): Record<DateGroup, Session[]> {
  const groups: Record<DateGroup, Session[]> = {
    pinned: [],
    today: [],
    yesterday: [],
    last7days: [],
    older: []
  };

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const weekAgo = todayStart - 7 * 86400000;

  for (const s of sessions) {
    if (s.pinned) {
      groups.pinned.push(s);
      continue;
    }
    const updated = new Date(s.updatedAt).getTime();
    if (updated >= todayStart) groups.today.push(s);
    else if (updated >= yesterdayStart) groups.yesterday.push(s);
    else if (updated >= weekAgo) groups.last7days.push(s);
    else groups.older.push(s);
  }

  return groups;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (days === 1) return 'Ontem';
  if (days < 7) return d.toLocaleDateString('pt-BR', { weekday: 'short' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatFullDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export default function ConversationsPanel({ onLoad, activeId, project = 'default' }: Props) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<'empty' | 'all' | null>(null);
  const [loading, setLoading] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const d = await api<{ sessions: Session[] }>(`/api/conversations/sessions?project=${encodeURIComponent(project)}`);
      setSessions(d.sessions || []);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [project]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const handleClick = () => setMenuOpen(null);
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(null); setRenaming(null); setConfirmDel(null); setSelectedIds(new Set()); setBulkConfirm(null); } };
    document.addEventListener('click', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('click', handleClick); window.removeEventListener('keydown', handleKey); };
  }, []);

  useEffect(() => {
    if (renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renaming]);

  const newSession = async () => {
    try {
      const res = await api<{ id: string; session?: Session }>('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Nova conversa', project, customTitle: false }) });
      if (!res?.id) throw new Error('Sessão inválida');
      await load();
      onLoad(res.id);
    } catch (e) { alert('Falha ao criar conversa: ' + (e instanceof Error ? e.message : String(e))); }
  };

  const startRename = (s: Session) => { setRenaming(s.id); setRenameTitle(s.title); setMenuOpen(null); };
  const saveRename = async (id: string) => {
    const t = renameTitle.trim();
    if (!t) return;
    try {
      await api('/api/conversations/session/rename', { method: 'POST', body: JSON.stringify({ id, title: t }) });
      setRenaming(null); setRenameTitle(''); await load();
    } catch (e) { alert('Falha ao renomear: ' + (e instanceof Error ? e.message : String(e))); }
  };
  const cancelRename = () => { setRenaming(null); setRenameTitle(''); };

  const togglePin = async (id: string, pinned: boolean) => {
    try { await api('/api/conversations/session/pin', { method: 'POST', body: JSON.stringify({ id, pinned }) }); await load(); } catch {}
    setMenuOpen(null);
  };
  const toggleArchive = async (id: string, archived: boolean) => {
    try { await api('/api/conversations/session/archive', { method: 'POST', body: JSON.stringify({ id, archived }) }); await load(); } catch {}
    setMenuOpen(null);
  };

  const del = async (id: string) => {
    try { await api('/api/conversations/session/delete', { method: 'POST', body: JSON.stringify({ id }) }); setConfirmDel(null); await load(); } catch {}
  };
  const bulkDelete = async (ids: string[]) => {
    try { await api('/api/conversations/sessions/delete-bulk', { method: 'POST', body: JSON.stringify({ ids }) }); setSelectedIds(new Set()); await load(); } catch {}
  };
  const deleteEmpty = async () => {
    try { await api('/api/conversations/sessions/delete-empty', { method: 'POST', body: JSON.stringify({ project }) }); setBulkConfirm(null); await load(); } catch {}
  };
  const clearAll = async () => {
    try { await api('/api/conversations/sessions/clear', { method: 'POST', body: JSON.stringify({ project, confirm: true }) }); setBulkConfirm(null); await load(); } catch {}
  };

  const exportSession = async (id: string) => {
    setExporting(id);
    try {
      const res = await api<{ messages: any[] }>(`/api/conversations/session/messages?id=${encodeURIComponent(id)}`);
      const data = { id, title: sessions.find(s => s.id === id)?.title, exportedAt: new Date().toISOString(), messages: res.messages };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `walker-conversation-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { alert('Falha ao exportar conversa'); }
    finally { setExporting(null); setMenuOpen(null); }
  };

  const duplicateSession = async (id: string) => {
    try {
      const res = await api<{ ok: boolean; id: string; session?: Session }>('/api/conversations/session/duplicate', { method: 'POST', body: JSON.stringify({ id }) });
      if (res?.ok && res.id) await load();
    } catch {}
    setMenuOpen(null);
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedIds(next);
  };
  const selectAll = (ids: string[]) => { setSelectedIds(new Set(ids)); };
  const clearSelection = () => { setSelectedIds(new Set()); };

  const filtered = sessions
    .filter(s => showArchived ? s.archived : !s.archived)
    .filter(s => (s.title || '').toLowerCase().includes(q.toLowerCase()));

  const groups = groupSessions(filtered);
  const totalFiltered = filtered.length;
  const hasSelection = selectedIds.size > 0;

  const openMenu = (id: string) => setMenuOpen(menuOpen === id ? null : id);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); saveRename(renaming!); }
    if (e.key === 'Escape') { cancelRename(); }
  };

  const groupLabels: Record<DateGroup, string> = {
    pinned: 'Fixadas',
    today: 'Hoje',
    yesterday: 'Ontem',
    last7days: 'Últimos 7 dias',
    older: 'Anteriores'
  };

  const groupOrder: DateGroup[] = ['pinned', 'today', 'yesterday', 'last7days', 'older'];

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 h-10 border-b border-border bg-bg-elev/50 shrink-0">
        <div className="flex items-center gap-1.5">
          <MessageSquare size={16} className="text-purple-400" />
          <span className="font-semibold text-sm text-text">Conversas</span>
          {totalFiltered > 0 && <span className="text-[10px] px-1.5 py-0.5 bg-panel border border-border rounded text-text-dim">{totalFiltered}</span>}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          {hasSelection && (
            <button onClick={clearSelection} className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-purple-400 hover:bg-panel transition-colors" title="Limpar seleção" aria-label="Limpar seleção">
              <X size={14} />
            </button>
          )}
          <button onClick={() => setShowArchived(!showArchived)} className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${showArchived ? 'bg-purple-600/20 text-purple-400' : 'text-text-muted hover:text-purple-400 hover:bg-panel'}`} title={showArchived ? 'Mostrar ativas' : 'Arquivadas'}>
            <Archive size={16} />
          </button>
          <button onClick={newSession} title="Nova conversa (Ctrl+N)" className="w-8 h-8 rounded-lg flex items-center justify-center text-text-muted hover:text-purple-400 hover:bg-panel transition-colors" aria-label="Nova conversa">
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="px-2 py-2 border-b border-border shrink-0">
        <div className="relative">
          <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-dim" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Pesquisar conversas..."
            className="w-full bg-panel border border-border rounded-lg px-8 py-1.5 text-sm text-text placeholder:text-text-dim outline-none focus:border-purple-500/50" />
        </div>
        <div className="flex items-center gap-2 mt-2 text-[11px] text-text-dim">
          {hasSelection && <span>{selectedIds.size} selecionada(s)</span>}
          {!hasSelection && <span>{totalFiltered} conversa(s)</span>}
          {showArchived && <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-[10px]">Modo arquivado</span>}
        </div>

        {/* Bulk actions */}
        {hasSelection && (
          <div className="flex items-center gap-2 mt-2">
            <button onClick={() => bulkDelete(Array.from(selectedIds))} className="btn-danger btn-sm" disabled={loading}>
              <Trash size={12} className="mr-1" /> Excluir selecionadas ({selectedIds.size})
            </button>
            <button onClick={() => clearSelection()} className="btn-secondary btn-sm">Cancelar</button>
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto py-1 pr-1">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 size={24} className="text-purple-400 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center">
            <MessageSquare size={32} className="text-text-dim/30 mb-3" />
            <p className="text-text-dim text-sm">{showArchived ? 'Nenhuma conversa arquivada' : q ? 'Nenhuma conversa encontrada' : 'Nenhuma conversa ainda'}</p>
            {!showArchived && !q && <button onClick={newSession} className="btn-secondary mt-3 text-xs">Criar primeira conversa</button>}
          </div>
        ) : (
          <>
            {groupOrder.map(groupKey => {
              const groupSessionsList = groups[groupKey];
              if (!groupSessionsList.length) return null;
              return (
                <div key={groupKey} className="px-2">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                    {groupKey === 'pinned' && <Pin size={11} className="text-amber-400" />}
                    <span>{groupLabels[groupKey]}</span>
                    <span className="flex-1" />
                    <span className="text-[10px] px-1.5 py-0.5 bg-panel border border-border rounded text-text-dim">{groupSessionsList.length}</span>
                  </div>
                  {groupSessionsList.map(s => (
                    <ConversationItem
                      key={s.id}
                      session={s}
                      active={activeId === s.id}
                      selected={selectedIds.has(s.id)}
                      onLoad={() => { if (!hasSelection) onLoad(s.id); }}
                      onClick={hasSelection ? () => toggleSelect(s.id) : undefined}
                      onRename={startRename}
                      onDelete={() => setConfirmDel(s.id)}
                      onPin={() => togglePin(s.id, !s.pinned)}
                      onArchive={() => toggleArchive(s.id, !s.archived)}
                      onExport={() => exportSession(s.id)}
                      onDuplicate={() => duplicateSession(s.id)}
                      onMenuClick={() => openMenu(s.id)}
                      menuOpen={menuOpen === s.id}
                      renaming={renaming === s.id}
                      renameTitle={renameTitle}
                      onRenameChange={setRenameTitle}
                      onRenameSave={() => saveRename(s.id)}
                      onRenameCancel={cancelRename}
                      onKeyDown={handleKeyDown}
                      confirmDel={confirmDel === s.id}
                      onConfirmDel={() => del(s.id)}
                      onCancelDel={() => setConfirmDel(null)}
                      exporting={exporting === s.id}
                      formatDate={formatDate}
                      formatFullDate={formatFullDate}
                      renameInputRef={renameInputRef}
                    />
                  ))}
                </div>
              );
            })}

            {/* Bulk actions footer */}
            {!hasSelection && totalFiltered > 0 && (
              <div className="px-2 pt-4 border-t border-border/50">
                <div className="flex items-center gap-2 text-[11px] text-text-dim">
                  <span>Ações em massa:</span>
                  <button onClick={() => setBulkConfirm('empty')} className="btn-secondary btn-sm">Excluir vazias</button>
                  <button onClick={() => setBulkConfirm('all')} className="btn-danger btn-sm">Limpar tudo</button>
                </div>
                {bulkConfirm === 'empty' && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-sm text-text-dim">Excluir todas as conversas sem mensagens?</span>
                    <button onClick={deleteEmpty} className="btn-danger btn-sm" disabled={loading}>Confirmar</button>
                    <button onClick={() => setBulkConfirm(null)} className="btn-secondary btn-sm">Cancelar</button>
                  </div>
                )}
                {bulkConfirm === 'all' && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-sm text-text-dim text-rose-400">⚠ Esta ação é irreversível. Todas as conversas serão excluídas.</span>
                    <button onClick={clearAll} className="btn-danger btn-sm" disabled={loading}>Confirmar limpeza total</button>
                    <button onClick={() => setBulkConfirm(null)} className="btn-secondary btn-sm">Cancelar</button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ConversationItem({
  session, active, selected, onLoad, onClick, onRename, onDelete, onPin, onArchive, onExport, onDuplicate, onMenuClick,
  menuOpen, renaming, renameTitle, onRenameChange, onRenameSave, onRenameCancel, onKeyDown,
  confirmDel, onConfirmDel, onCancelDel, exporting, formatDate, formatFullDate, renameInputRef
}: any) {
  const isMenuOpen = menuOpen;

  return (
    <div className={`group relative px-1 ${selected ? 'bg-purple-600/10' : active ? 'bg-purple-600/5' : 'hover:bg-panel/50'} rounded-lg transition-colors`}>
      <React.Fragment>
        {(!renaming ? (
          <div>
            <button
              onClick={onLoad}
              onClickCapture={e => { if (onClick) { e.preventDefault(); onClick(); } }}
              className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-left transition-colors ${selected ? 'bg-purple-600/10 ring-1 ring-purple-500/30' : ''}`}
            >
              <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-purple-600/15 flex items-center justify-center">
                <MessageSquare size={14} className="text-purple-400" />
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-sm text-text" title={session.title}>{session.title || 'Sem título'}</span>
                  {session.customTitle && <span title="Título personalizado"><Flag size={10} className="text-purple-400 flex-shrink-0" /></span>}
                  {session.pinned && <span title="Fixada"><Pin size={11} className="text-amber-400 flex-shrink-0" /></span>}
                  {session.archived && <span title="Arquivada"><Archive size={11} className="text-text-dim flex-shrink-0" /></span>}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-text-dim">
                  <span className="font-mono">{session.messages} msgs</span>
                  <span>{formatDate(session.updatedAt)}</span>
                  <span className="truncate max-w-[120px] opacity-50" title={formatFullDate(session.createdAt)}>criada: {formatDate(session.createdAt)}</span>
                </div>
              </div>
              <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5">
                <button onClick={onMenuClick} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-purple-400" title="Mais opções" aria-label="Mais opções">
                  <Menu size={14} />
                </button>
              </div>
            </button>

            {/* Dropdown Menu */}
            {isMenuOpen && (
              <div className="absolute right-1 top-full z-10 mt-1 dropdown animate-slide-down" style={{ minWidth: '180px' }}>
                <div className="bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                  <button onClick={() => { onRename(session); }} className="dropdown-item w-full flex items-center gap-2">
                    <Pencil size={14} /> Renomear
                  </button>
                  <button onClick={() => { onPin(); }} className="dropdown-item w-full flex items-center gap-2">
                    {session.pinned ? <PinOff size={14} /> : <Pin size={14} />}
                    {session.pinned ? 'Desafixar' : 'Fixar'}
                  </button>
                  <button onClick={() => { onArchive(); }} className="dropdown-item w-full flex items-center gap-2">
                    {session.archived ? <RotateCcw size={14} /> : <Archive size={14} />}
                    {session.archived ? 'Desarquivar' : 'Arquivar'}
                  </button>
                  <button onClick={() => { onDuplicate(); }} className="dropdown-item w-full flex items-center gap-2">
                    <Copy size={14} /> Duplicar
                  </button>
                  <button onClick={() => { onExport(); }} disabled={exporting} className="dropdown-item w-full flex items-center gap-2">
                    {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    Exportar JSON
                  </button>
                  <div className="border-t border-border" />
                  <button onClick={() => { onDelete(); }} className="dropdown-item w-full flex items-center gap-2 text-rose-400">
                    <Trash2 size={14} /> Excluir
                  </button>
                </div>
              </div>
            )}

          </div>
        ) : (
          <div className="flex items-center gap-2 px-2 py-2">
            <input
              ref={renameInputRef}
              value={renameTitle} onChange={e => onRenameChange(e.target.value)}
              onKeyDown={onKeyDown}
              onBlur={e => { setTimeout(() => onRenameCancel(), 100); }}
              autoFocus
              className="flex-1 input-sm text-sm"
              placeholder="Novo título"
            />
            <button onClick={onRenameSave} className="p-1.5 rounded hover:bg-panel text-purple-400" title="Salvar (Enter)"><Check size={14} /></button>
            <button onClick={onRenameCancel} className="p-1.5 rounded hover:bg-panel text-text-muted" title="Cancelar (Esc)"><X size={14} /></button>
          </div>
        ))}
        {confirmDel && (
          <div className="absolute inset-0 bg-slate-900/90 backdrop-blur flex items-center justify-center rounded-lg animate-fade-in z-20">
            <div className="bg-card border border-border rounded-lg p-4 w-[300px] animate-slide-up">
              <p className="text-text mb-3">Excluir "<span className="font-medium">{session.title}</span>"?</p>
              <p className="text-text-dim text-sm mb-4">Esta ação não pode ser desfeita. A conversa e suas mensagens serão removidas permanentemente.</p>
              <div className="flex gap-2 justify-end">
                <button onClick={onCancelDel} className="btn-secondary text-xs">Cancelar</button>
                <button onClick={onConfirmDel} className="btn-danger text-xs">Excluir definitivamente</button>
              </div>
            </div>
          </div>
        )}
      </React.Fragment>
    </div>
  );
}