import { useEffect, useState, useRef, useCallback } from 'react';
import { 
  Folder, FileText, ChevronUp, ChevronDown, Search, Filter, 
  RefreshCw, Plus, FolderOpen, File, Code, Image, Terminal,
  Globe, Settings, Download, MoreHorizontal, Copy, Trash2,
  Edit, FilePlus, FolderPlus, ExternalLink, Box, Database
} from 'lucide-react';
import { api } from '../api';
import type { FsData } from '../types';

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
  scss: <Code size={13} className="text-pink-400" />,
  sass: <Code size={13} className="text-pink-400" />,
  md: <FileText size={13} className="text-blue-400" />,
  txt: <FileText size={13} className="text-text-muted" />,
  log: <FileText size={13} className="text-text-muted" />,
  png: <Image size={13} className="text-purple-400" />,
  jpg: <Image size={13} className="text-purple-400" />,
  jpeg: <Image size={13} className="text-purple-400" />,
  webp: <Image size={13} className="text-purple-400" />,
  svg: <Image size={13} className="text-purple-400" />,
  yaml: <Settings size={13} className="text-amber-400" />,
  yml: <Settings size={13} className="text-amber-400" />,
  toml: <Settings size={13} className="text-amber-400" />,
  ini: <Settings size={13} className="text-amber-400" />,
  cfg: <Settings size={13} className="text-amber-400" />,
  conf: <Settings size={13} className="text-amber-400" />,
  sh: <Terminal size={13} className="text-green-400" />,
  bash: <Terminal size={13} className="text-green-400" />,
  zsh: <Terminal size={13} className="text-green-400" />,
  fish: <Terminal size={13} className="text-green-400" />,
  ps1: <Terminal size={13} className="text-blue-400" />,
  bat: <Terminal size={13} className="text-blue-400" />,
  cmd: <Terminal size={13} className="text-blue-400" />,
  dockerfile: <Box size={13} className="text-blue-400" />,
  sql: <Database size={13} className="text-orange-400" />,
  graphql: <Code size={13} className="text-pink-400" />,
  gql: <Code size={13} className="text-pink-400" />,
  rs: <Code size={13} className="text-orange-400" />,
  go: <Code size={13} className="text-cyan-400" />,
  java: <Code size={13} className="text-red-400" />,
  cs: <Code size={13} className="text-purple-400" />,
  php: <Code size={13} className="text-purple-400" />,
  rb: <Code size={13} className="text-red-400" />,
  vue: <Code size={13} className="text-green-400" />,
  svelte: <Code size={13} className="text-orange-400" />,
  astro: <Code size={13} className="text-purple-400" />,
  pdf: <FileText size={13} className="text-red-400" />,
  zip: <FileText size={13} className="text-amber-400" />,
  tar: <FileText size={13} className="text-amber-400" />,
  gz: <FileText size={13} className="text-amber-400" />,
};

function getFileIcon(name: string, isDir: boolean) {
  if (isDir) return <Folder size={13} className="text-amber-400" />;
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return FILE_ICONS[ext] || <FileText size={13} className="text-text-muted" />;
}

export default function ExplorerView({ onOpen, project, width }: Props) {
  const [path, setPath] = useState('');
  const [entries, setEntries] = useState<FsData['entries']>([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [treeData, setTreeData] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'flat' | 'tree'>('tree');

  const loadTree = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/fs/tree?project=${encodeURIComponent(project || 'default')}&depth=4`);
      if (res.ok) {
        const data = await res.json();
        setTreeData(data);
        setErr('');
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [project]);

  useEffect(() => {
    loadTree();
  }, [loadTree]);

  const parent = useCallback(() => setPath(p => p.split(/[\\/]/).slice(0, -1).join('/')), []);

  const toggleExpand = (path: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path); else next.add(path);
      return next;
    });
  };

  const filteredEntries = entries.filter(e => 
    (!filter || e.name.toLowerCase().includes(filter.toLowerCase())) &&
    (showHidden || !e.name.startsWith('.'))
  );

  return (
    <div className="flex flex-col h-full w-full bg-bg-surface border-r border-border-default" style={{ minWidth: '240px' }}>
      {/* Toolbar */}
      <div className="flex items-center gap-1 px-2 h-9 border-b border-border-default bg-bg-elevated shrink-0">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          <button onClick={parent} disabled={!path} title="Voltar" className="toolbar-btn"><ChevronUp size={12} /></button>
          <button onClick={loadTree} disabled={loading} title="Atualizar" className="toolbar-btn"><RefreshCw size={12} className={loading ? 'animate-spin' : ''} /></button>
          <button onClick={() => { /* new file */ }} title="Novo arquivo" className="toolbar-btn"><FilePlus size={12} /></button>
          <button onClick={() => { /* new folder */ }} title="Nova pasta" className="toolbar-btn"><FolderPlus size={12} /></button>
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
            className="input-sm max-w-[120px]"
          />
          <button onClick={() => setShowHidden(!showHidden)} className={`toolbar-btn ${showHidden ? 'active' : ''}`} title="Mostrar ocultos"><Filter size={12} /></button>
        </div>
      </div>

      {/* Path Bar */}
      <div className="px-2 py-1.5 border-b border-border-default bg-bg-elevated/50 shrink-0">
        <div className="flex items-center gap-1 text-[10px] text-text-muted min-w-0">
          <span className="text-purple-400">/</span>
          {path.split('/').filter(Boolean).map((segment, i, arr) => (
            <span key={segment} className="flex items-center gap-1">
              <span className="text-border-strong">/</span>
              <button onClick={() => setPath(arr.slice(0, i + 1).join('/'))} className="hover:text-white text-text-muted truncate max-w-[80px]">{segment}</button>
            </span>
          ))}
          {!path && <span className="text-text-dim">workspace</span>}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {err && (
          <div className="p-3 text-xs text-error border-b border-border-default">
            Erro: {err}
            <button onClick={loadTree} className="ml-2 text-purple-400 hover:underline text-xs">Tentar novamente</button>
          </div>
        )}

        {viewMode === 'tree' ? (
          <TreeView 
            tree={treeData} 
            expanded={expanded} 
            onToggle={toggleExpand}
            onOpen={onOpen}
            project={project}
            loading={loading}
          />
        ) : (
          <FlatView 
            entries={filteredEntries} 
            onOpen={onOpen}
            onNavigate={setPath}
            path={path}
            empty={!err && entries.length === 0 && !loading}
            loading={loading}
          />
        )}
      </div>
    </div>
  );
}

function TreeView({ 
  tree, expanded, onToggle, onOpen, project, loading 
}: { 
  tree: any; 
  expanded: Set<string>; 
  onToggle: (path: string) => void;
  onOpen: (path: string, name: string) => void;
  project: string | undefined;
  loading: boolean;
}) {
  if (loading) return <div className="p-4 text-center text-text-dim text-sm">Carregando...</div>;
  if (!tree) return <div className="p-4 text-center text-text-dim text-sm">Projeto não registrado</div>;

  const renderNode = (node: any, depth = 0): React.ReactNode => {
    const isDir = node.type === 'directory';
    const hasChildren = isDir && node.children && node.children.length > 0;
    const isExpanded = expanded.has(node.path);
    const indent = depth * 16;

    if (isDir) {
      return (
        <div key={node.path}>
          <button
            className="w-full flex items-center gap-1 px-1 py-1.5 rounded text-sm text-left hover:bg-bg-hover transition-colors"
            style={{ paddingLeft: `${8 + indent}px` }}
            onClick={() => hasChildren ? onToggle(node.path) : onOpen(node.path, node.name)}
          >
            {hasChildren && (
              <span className={`flex-shrink-0 text-text-dim transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}>
                <ChevronDown size={10} />
              </span>
            )}
            {!hasChildren && <span className="flex-shrink-0 w-4" />}
            <Folder size={13} className="text-amber-400 flex-shrink-0" />
            <span className="truncate flex-1">{node.name}</span>
          </button>
          {isExpanded && hasChildren && (
            <div>{node.children?.map((child: any) => renderNode(child, depth + 1))}</div>
          )}
        </div>
      );
    }
    return (
      <button
        key={node.path}
        className="w-full flex items-center gap-1 px-1 py-1.5 rounded text-sm text-left hover:bg-bg-hover transition-colors"
        style={{ paddingLeft: `${8 + indent}px` }}
        onClick={() => onOpen(node.path, node.name)}
      >
        <span className="flex-shrink-0 w-4" />
        {getFileIcon(node.name, false)}
        <span className="truncate flex-1">{node.name}</span>
      </button>
    );
  };

  return (
    <div className="p-1">
      {renderNode(tree)}
    </div>
  );
}

function FlatView({ 
  entries, onOpen, onNavigate, path, empty, loading 
}: { 
  entries: any[]; 
  onOpen: (path: string, name: string) => void;
  onNavigate: (path: string) => void;
  path: string;
  empty: boolean;
  loading: boolean;
}) {
  if (loading) return <div className="p-4 text-center text-text-dim text-sm">Carregando...</div>;

  return (
    <div className="p-1">
      {entries.length === 0 && empty && (
        <div className="px-3 py-8 text-center text-text-dim text-sm">(vazio)</div>
      )}
      {entries.map(entry => (
        <button
          key={entry.path}
          onClick={() => entry.dir ? onNavigate(entry.path) : onOpen(entry.path, entry.name)}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm text-left text-text-muted hover:bg-bg-hover hover:text-white transition-colors"
          style={{ borderRadius: '6px' }}
        >
          {getFileIcon(entry.name, entry.dir)}
          <span className="truncate flex-1">{entry.name}</span>
        </button>
      ))}
    </div>
  );
}