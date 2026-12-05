import { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import { Plus, X, Minimize2, Maximize2, Terminal as TerminalIcon, Trash2, Copy, Search, ChevronLeft, ChevronRight, RotateCcw, Settings, MoreVertical, ChevronUp } from 'lucide-react';

interface TerminalTab {
  id: string;
  title: string;
  term: Terminal;
  fit: FitAddon;
  ref: HTMLDivElement | null;
  history: string[];
  cwd: string;
}

export default function TerminalView() {
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  // Create a new terminal tab
  const createTab = useCallback((title = 'Terminal') => {
    const id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const newTab: TerminalTab = {
      id,
      title,
      term: new Terminal({
        convertEol: false,
        fontSize: 12,
        fontFamily: 'JetBrains Mono, Consolas, monospace',
        theme: { background: '#0a0a0f', foreground: '#c8d0e0', cursor: '#a855f7' },
        cursorBlink: true,
        scrollback: 10000,
        allowTransparency: true,
      }),
      fit: new FitAddon(),
      ref: null,
      history: [],
      cwd: typeof window !== 'undefined' ? window.location.pathname : '/',
    };
    setTabs(prev => [...prev, newTab]);
    setActiveTabId(id);
    return newTab;
  }, []);

  // Initialize first tab on mount
  useEffect(() => {
    if (tabs.length === 0) {
      createTab('Terminal 1');
    }
  }, [tabs.length, createTab]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      tabs.forEach(t => {
        try { t.term.dispose(); } catch {}
      });
    };
  }, [tabs]);

  // Handle terminal initialization when ref is ready
  useEffect(() => {
    const activeTab = tabs.find(t => t.id === activeTabId);
    if (!activeTab || activeTab.ref || !containerRef.current) return;

    const mountPoint = containerRef.current.querySelector(`[data-tab-id="${activeTabId}"]`);
    if (!mountPoint) return;

    activeTab.ref = mountPoint as HTMLDivElement;
    activeTab.term.loadAddon(activeTab.fit);
    activeTab.term.open(mountPoint as HTMLDivElement);
    try { activeTab.fit.fit(); } catch {}

    // Capture output for history/search
    const originalWrite = activeTab.term.write.bind(activeTab.term);
    activeTab.term.write = (data: string) => {
      activeTab.history.push(data);
      if (activeTab.history.length > 5000) activeTab.history.shift();
      return originalWrite(data);
    };

    activeTab.term.writeln(`\x1b[90mWALKER IA 8.1 - Terminal integrado (xterm.js)\x1b[0m`);
    activeTab.term.writeln(`\x1b[90mCWD: ${activeTab.cwd}\x1b[0m`);
    activeTab.term.writeln('');

    return () => {
      try { activeTab.term.dispose(); } catch {}
      activeTab.ref = null;
    };
  }, [activeTabId, tabs]);

  // Handle resize
  useEffect(() => {
    const activeTab = tabs.find(t => t.id === activeTabId);
    if (activeTab?.fit) {
      try { activeTab.fit.fit(); } catch {}
    }
  }, [activeTabId, tabs]);

  const closeTab = (id: string) => {
    setTabs(prev => {
      const tab = prev.find(t => t.id === id);
      if (tab) {
        try { tab.term.dispose(); } catch {}
      }
      const next = prev.filter(t => t.id !== id);
      if (activeTabId === id) {
        setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  };

  const renameTab = (id: string, title: string) => {
    setTabs(prev => prev.map(t => t.id === id ? { ...t, title } : t));
  };

  const clearTab = (id: string) => {
    const tab = tabs.find(t => t.id === id);
    if (tab) {
      tab.term.clear();
      tab.history = [];
    }
  };

  const copySelection = (id: string) => {
    const tab = tabs.find(t => t.id === id);
    if (tab) {
      const selection = tab.term.getSelection();
      if (selection) {
        navigator.clipboard.writeText(selection);
      }
    }
  };

  const sendToTerminal = (id: string, text: string) => {
    const tab = tabs.find(t => t.id === id);
    if (tab) {
      tab.term.write(text + '\r');
    }
  };

  const activeTab = tabs.find(t => t.id === activeTabId);

  if (collapsed) {
    return (
      <div className="flex flex-col h-full bg-bg border-t border-border">
        <button
          onClick={() => setCollapsed(false)}
          className="flex items-center gap-2 px-3 py-2 bg-bg-elev border-b border-border text-text-muted hover:text-white transition-colors"
        >
          <TerminalIcon size={16} />
          <span>Terminal ({tabs.length})</span>
          <span className="ml-auto text-[10px] text-text-dim">{activeTab?.title || '—'}</span>
          <ChevronUp size={14} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-bg border-l border-border">
      {/* Toolbar */}
      <div className="flex items-center gap-1 px-2 h-9 bg-bg-elev border-b border-border shrink-0">
        <button onClick={() => setCollapsed(true)} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white" title="Recolher terminal"><Minimize2 size={14} /></button>
        <div className="divider-v h-5 mx-1" />
        <button onClick={() => createTab(`Terminal ${tabs.length + 1}`)} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white" title="Nova aba (Ctrl+T)"><Plus size={14} /></button>
        <div className="flex-1 overflow-x-auto flex gap-0.5">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              className={`flex items-center gap-1.5 px-2 py-1 rounded text-sm shrink-0 transition-colors ${
                activeTabId === tab.id
                  ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                  : 'text-text-muted hover:text-white hover:bg-panel'
              }`}
            >
              <TerminalIcon size={12} className={tab.term.hasSelection() ? 'text-amber' : ''} />
              <span className="truncate max-w-[120px]">{tab.title}</span>
              {tab.term.hasSelection() && <Copy size={10} className="text-amber" />}
              <button
                onClick={e => { e.stopPropagation(); closeTab(tab.id); }}
                className="p-0.5 rounded hover:bg-rose-500/20 text-text-dim hover:text-rose-400"
                title="Fechar aba"
              >
                <X size={10} />
              </button>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => clearTab(activeTabId!)} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white" title="Limpar terminal (Ctrl+K)"><Trash2 size={14} /></button>
          <button onClick={() => copySelection(activeTabId!)} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white" title="Copiar seleção"><Copy size={14} /></button>
          <button onClick={() => setShowSearch(!showSearch)} className={`p-1.5 rounded hover:bg-panel ${showSearch ? 'bg-purple-600/20 text-purple-300' : 'text-text-muted hover:text-white'}`} title="Buscar"><Search size={14} /></button>
          <button className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white" title="Configurações"><Settings size={14} /></button>
        </div>
      </div>

      {/* Search Bar */}
      {showSearch && (
        <div className="flex items-center gap-2 px-2 py-1 bg-bg-elev border-b border-border shrink-0">
          <Search size={14} className="text-text-dim" />
          <input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Buscar no terminal..."
            className="flex-1 bg-panel border border-border rounded px-2 py-1 text-sm text-text outline-none focus:border-purple-500/50"
          />
          <button onClick={() => setShowSearch(false)} className="p-1.5 rounded hover:bg-panel text-text-muted hover:text-white"><X size={14} /></button>
        </div>
      )}

      {/* Terminal Content */}
      <div className="flex-1 overflow-hidden relative">
        {tabs.map(tab => (
          <div
            key={tab.id}
            data-tab-id={tab.id}
            className={`absolute inset-0 ${activeTabId === tab.id ? '' : 'hidden'}`}
            ref={el => { if (tab.id === activeTabId) tab.ref = el; }}
          />
        ))}
      </div>

      {/* Search Results Overlay */}
      {showSearch && searchQuery && activeTab && (
        <div className="absolute bottom-10 right-2 bg-panel border border-border rounded-lg p-2 shadow-lg z-10 min-w-[200px]">
          <div className="text-xs text-text-dim mb-1">Resultados: {activeTab.history.filter(h => h.toLowerCase().includes(searchQuery.toLowerCase())).length}</div>
          <button onClick={() => {
            const matches = activeTab.history.filter(h => h.toLowerCase().includes(searchQuery.toLowerCase()));
            if (matches.length > 0) {
              activeTab.term.write('\r\n\x1b[90m--- Busca: ' + searchQuery + ' ---\x1b[0m\r\n');
              matches.slice(-10).forEach(m => activeTab.term.write(m));
            }
          }} className="btn-sm btn-secondary">Mostrar últimas correspondências</button>
        </div>
      )}

      {/* Status Bar */}
      <div className="flex items-center gap-3 px-2 h-7 bg-bg-elev border-t border-border shrink-0 text-[10px] text-text-muted">
        <span>{activeTab?.cwd || '—'}</span>
        <div className="flex-1" />
        <span>Linha 1, Col 1</span>
        <span className="px-1.5 py-0.5 rounded bg-purple/15 text-purple">UTF-8</span>
      </div>
    </div>
  );
}