import { useEffect, useState, useCallback } from 'react';
import {
  Folder, FileText, ChevronUp, ChevronDown, ChevronRight, Search, Filter,
  RefreshCw, FolderOpen, Code, Image, Terminal, Settings, Database, Box, FilePlus
} from 'lucide-react';
import { api } from '../api';
import type { FsData, FsEntry } from '../types';

interface Props {
  onOpen: (path: string, name: string) => void;
  project?: string;
  width?: number;
}

const FILE_ICONS: Record<string, React.ReactNode> = {
  js: <Code size={13} className="text-yellow-400" />,
  ts: <Code size={13} className="text-blue-400" />,
  tsx: <Code size={13} className="text-blue-400" />,
  jsx: <Code size={13} className="text-yellow-400" />,
  py: <Code size={13} className="text-green-400" />,
  lua: <Code size={13} className="text-cyan-400" />,
  luau: <Code size={13} className="text-cyan-400" />,
  json: <Code size={13} className="text-amber-400" />,
  html: <Code size={13} className="text-orange-400" />,
  css: <Code size={13} className="text-pink-400" />,
  md: <FileText size={13} className="text-blue-400" />,
  png: <Image size={13} className="text-purple-400" />,
  jpg: <Image size={13} className="text-purple-400" />,
  jpeg: <Image size={13} className="text-purple-400" />,
  webp: <Image size={13} className="text-purple-400" />,
  svg: <Image size={13} className="text-purple-400" />,
  yaml: <Settings size={13} className="text-amber-400" />,
  yml: <Settings size={13} className="text-amber-400" />,
  sh: <Terminal size={13} className="text-green-400" />,
  ps1: <Terminal size={13} className="text-blue-400" />,
  sql: <Database size={13} className="text-orange-400" />,
  dockerfile: <Box size={13} className="text-blue-400" />,
};

function getFileIcon(name: string, isDir: boolean) {
  if (isDir) return <Folder size={13} className="text-amber-400 shrink-0" />;
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return FILE_ICONS[ext] || <FileText size={13} className="text-text-muted shrink-0" />;
}

export default function ExplorerView({ onOpen, project = 'default' }: Props) {
  const [path, setPath] = useState('');
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [childrenMap, setChildrenMap] = useState<Record<string, FsEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [viewMode, setViewMode] = useState<'flat' | 'tree'>('tree');

  const fetchDir = useCallback(async (dirPath: string): Promise<FsEntry[]> => {
    const q = `path=${encodeURIComponent(dirPath)}&project=${encodeURIComponent(project)}`;
    const data = await api<FsData>(`/api/fs?${q}`);
    if (data.error) throw new Error(data.error);
    return Array.isArray(data.entries) ? data.entries : [];
  }, [project]);

  const loadRoot = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchDir(path);
      setEntries(list);
      if (path === '') {
        setChildrenMap(prev => ({ ...prev, '': list }));
      }
      setErr('');
    } catch (e: any) {
      setErr(e?.message || 'Erro ao carregar arquivos');
    } finally {
      setLoading(false);
    }
  }, [fetchDir, path]);

  useEffect(() => {
    void loadRoot();
  }, [loadRoot]);

  const toggleExpand = async (dirPath: string) => {
    const next = new Set(expanded);
    if (next.has(dirPath)) {
      next.delete(dirPath);
      setExpanded(next);
      return;
    }
    next.add(dirPath);
    setExpanded(next);
    if (!childrenMap[dirPath]) {
      try {
        const sub = await fetchDir(dirPath);
        setChildrenMap(prev => ({ ...prev, [dirPath]: sub }));
      } catch (e: any) {
        setErr(e?.message || 'Erro ao abrir pasta');
      }
    }
  };

  const parent = useCallback(() => {
    setPath(p => p.split(/[\\/]/).slice(0, -1).join('/'));
  }, []);

  const createNewFile = async () => {
    const name = window.prompt('Nome do novo arquivo (relativo ao diretório atual):');
    if (!name || !name.trim()) return;
    const rel = path ? `${path}/${name.trim()}` : name.trim();
    try {
      const res = await api<{ ok?: boolean; success?: boolean; error?: string }>(
        `/api/fs/write?project=${encodeURIComponent(project)}`,
        { method: 'POST', body: JSON.stringify({ path: rel, content: '' }) }
      );
      if (res.ok === false || res.success === false) throw new Error(res.error || 'Permissão negada.');
      await loadRoot();
      onOpen(rel, name.trim().split('/').pop() || name.trim());
    } catch (e: any) {
      setErr(e?.message || 'Erro ao criar arquivo');
    }
  };

  const filterList = (list: FsEntry[]) =>
    list.filter(e =>
      (!filter || e.name.toLowerCase().includes(filter.toLowerCase())) &&
      (showHidden || !e.name.startsWith('.'))
    );

  const renderTreeNodes = (list: FsEntry[], depth = 0): React.ReactNode =>
    filterList(list).map(node => {
      const isExpanded = expanded.has(node.path);
      const kids = childrenMap[node.path] || [];
      if (node.dir) {
        return (
          <div key={node.path}>
            <button
              className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-xs text-left text-text-secondary hover:text-white hover:bg-bg-hover transition-colors"
              style={{ paddingLeft: `${8 + depth * 14}px` }}
              onClick={() => void toggleExpand(node.path)}
            >
              <span className="shrink-0 text-text-dim">
                {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              </span>
              {getFileIcon(node.name, true)}
              <span className="truncate flex-1">{node.name}</span>
            </button>
            {isExpanded && (
              <div>
                {kids.length > 0 ? renderTreeNodes(kids, depth + 1) : (
                  <div className="text-[10px] text-text-dim py-0.5" style={{ paddingLeft: `${26 + depth * 14}px` }}>(vazio)</div>
                )}
              </div>
            )}
          </div>
        );
      }
      return (
        <button
          key={node.path}
          className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-xs text-left text-text-muted hover:text-white hover:bg-bg-hover transition-colors"
          style={{ paddingLeft: `${22 + depth * 14}px` }}
          onClick={() => onOpen(node.path, node.name)}
        >
          {getFileIcon(node.name, false)}
          <span className="truncate flex-1">{node.name}</span>
        </button>
      );
    });

  const filteredFlat = filterList(entries);

  return (
    <div className="flex flex-col h-full w-full bg-bg-surface border-r border-border-default" style={{ minWidth: '240px' }}>
      <div className="flex items-center gap-1 px-2 h-9 border-b border-border-default bg-bg-elevated shrink-0">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <button onClick={parent} disabled={!path} title="Voltar" className="toolbar-btn"><ChevronUp size={12} /></button>
          <button onClick={() => void loadRoot()} disabled={loading} title="Atualizar" className="toolbar-btn"><RefreshCw size={12} className={loading ? 'animate-spin' : ''} /></button>
          <button onClick={() => void createNewFile()} title="Novo arquivo" className="toolbar-btn"><FilePlus size={12} /></button>
          <div className="divider-v h-4 mx-1" />
          <button onClick={() => setViewMode('flat')} className={`toolbar-btn ${viewMode === 'flat' ? 'active' : ''}`} title="Visualização plana"><FileText size={12} /></button>
          <button onClick={() => setViewMode('tree')} className={`toolbar-btn ${viewMode === 'tree' ? 'active' : ''}`} title="Visualização em árvore"><FolderOpen size={12} /></button>
        </div>
        <div className="flex items-center gap-1">
          <Search size={12} className="text-text-dim" />
          <input
            type="text"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder="Filtrar..."
            className="input-sm max-w-[110px]"
          />
          <button onClick={() => setShowHidden(!showHidden)} className={`toolbar-btn ${showHidden ? 'active' : ''}`} title="Mostrar ocultos"><Filter size={12} /></button>
        </div>
      </div>

      <div className="px-2 py-1.5 border-b border-border-default bg-bg-elevated/50 shrink-0">
        <div className="flex items-center gap-1 text-[10px] text-text-muted min-w-0">
          <button onClick={() => setPath('')} className="text-purple-400 hover:underline">/</button>
          {path.split('/').filter(Boolean).map((segment, i, arr) => (
            <span key={`${segment}-${i}`} className="flex items-center gap-1">
              <span className="text-border-strong">/</span>
              <button onClick={() => setPath(arr.slice(0, i + 1).join('/'))} className="hover:text-white text-text-muted truncate max-w-[80px]">{segment}</button>
            </span>
          ))}
          {!path && <span className="text-text-dim">workspace</span>}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-1 scrollbar-thin">
        {err && (
          <div className="p-3 text-xs text-error border-b border-border-default">
            Erro: {err}
            <button onClick={() => void loadRoot()} className="ml-2 text-purple-400 hover:underline text-xs">Tentar novamente</button>
          </div>
        )}
        {loading && entries.length === 0 ? (
          <div className="p-4 text-center text-text-dim text-sm">Carregando...</div>
        ) : viewMode === 'tree' ? (
          filteredFlat.length === 0 ? (
            <div className="px-3 py-8 text-center text-text-dim text-sm">Nenhum arquivo encontrado.</div>
          ) : (
            renderTreeNodes(entries)
          )
        ) : filteredFlat.length === 0 ? (
          <div className="px-3 py-8 text-center text-text-dim text-sm">(vazio)</div>
        ) : (
          filteredFlat.map(entry => (
            <button
              key={entry.path}
              onClick={() => entry.dir ? setPath(entry.path) : onOpen(entry.path, entry.name)}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left text-text-muted hover:bg-bg-hover hover:text-white transition-colors"
            >
              {getFileIcon(entry.name, entry.dir)}
              <span className="truncate flex-1">{entry.name}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}