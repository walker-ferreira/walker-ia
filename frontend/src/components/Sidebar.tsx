import { useState, useRef, useEffect } from 'react';
import {
  Home, MessageSquare, FileCode, FolderTree, Globe, Aperture, Box, Brain,
  ScrollText, Settings, Users, Terminal, Zap, Network, Monitor,
  GitBranch, Cpu, HardDrive, ChevronLeft, ChevronRight, MoreHorizontal,
  Zap as ZapIcon
} from 'lucide-react';

export type ViewId =
  | 'home' | 'chat' | 'projects' | 'files' | 'editor' | 'agents' | 'tasks'
  | 'terminal' | 'browser' | 'studio' | 'game' | 'computer' | 'github'
  | 'models' | 'dashboard' | 'audit' | 'settings' | 'autonomous';

interface NavItem {
  id: ViewId;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  badgeColor?: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', icon: <Home size={20} />, label: 'Início' },
  { id: 'chat', icon: <MessageSquare size={20} />, label: 'Chat' },
  { id: 'projects', icon: <FolderTree size={20} />, label: 'Projetos' },
  { id: 'files', icon: <FileCode size={20} />, label: 'Arquivos' },
  { id: 'editor', icon: <FileCode size={20} />, label: 'Editor' },
  { id: 'agents', icon: <Users size={20} />, label: 'Agentes', badge: '3', badgeColor: 'text-purple-400' },
  { id: 'tasks', icon: <Zap size={20} />, label: 'Tarefas', badge: '2', badgeColor: 'text-amber-400' },
  { id: 'terminal', icon: <Terminal size={20} />, label: 'Terminal' },
  { id: 'browser', icon: <Globe size={20} />, label: 'Navegador' },
  { id: 'studio', icon: <Aperture size={20} />, label: 'Creative Studio' },
  { id: 'game', icon: <Monitor size={20} />, label: 'Game Engine' },
  { id: 'computer', icon: <Cpu size={20} />, label: 'Computer Use' },
  { id: 'github', icon: <GitBranch size={20} />, label: 'GitHub' },
  { id: 'models', icon: <Brain size={20} />, label: 'Modelos / APIs' },
  { id: 'dashboard', icon: <Network size={20} />, label: 'Dashboard' },
  { id: 'autonomous', icon: <ZapIcon size={20} />, label: 'Autonomia' },
  { id: 'audit', icon: <ScrollText size={20} />, label: 'Auditoria' },
  { id: 'settings', icon: <Settings size={20} />, label: 'Configurações' },
];

interface Props {
  view: ViewId;
  onView: (v: ViewId) => void;
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ view, onView, collapsed, onToggle }: Props) {
  const [hovered, setHovered] = useState<ViewId | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  // Auto-expand on hover when collapsed
  useEffect(() => {
    if (collapsed) {
      const el = sidebarRef.current;
      if (!el) return;
      const handleMouseEnter = () => setHovered(view);
      const handleMouseLeave = () => setHovered(null);
      el.addEventListener('mouseenter', handleMouseEnter);
      el.addEventListener('mouseleave', handleMouseLeave);
      return () => { el.removeEventListener('mouseenter', handleMouseEnter); el.removeEventListener('mouseleave', handleMouseLeave); };
    }
  }, [collapsed, view]);

  const isActive = (id: ViewId) => view === id;
  const showLabel = !collapsed || hovered !== null;

  return (
    <nav
      ref={sidebarRef}
      className={`relative flex flex-col bg-bg-elev/80 backdrop-blur-sm border-r border-border shrink-0 transition-all duration-300 ease-out
        ${collapsed ? 'w-16' : 'w-64'}`}
      onMouseEnter={() => setHovered(view)}
      onMouseLeave={() => setHovered(null)}
    >
      {/* Top: Logo + Toggle */}
      <div className="flex items-center justify-between h-14 px-3 border-b border-border">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center font-extrabold text-white text-lg shadow-glow">
              W
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-sm tracking-tight bg-gradient-to-r from-white to-purple-300 bg-clip-text text-transparent">
                WALKER IA
              </span>
              <span className="text-[10px] text-text-dim">Autonomous Intelligence Studio</span>
            </div>
          </div>
        )}
        <button
          onClick={onToggle}
          className={`w-9 h-9 rounded-lg flex items-center justify-center text-text-muted hover:text-white hover:bg-panel transition-colors ${collapsed ? 'rotate-180' : ''}`}
          title={collapsed ? 'Expandir sidebar' : 'Recolher sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft size={18} />
        </button>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {NAV_ITEMS.map((item) => (
          <NavButton
            key={item.id}
            item={item}
            active={isActive(item.id)}
            collapsed={collapsed}
            showLabel={showLabel}
            onClick={() => onView(item.id)}
          />
        ))}

        {/* Bottom: More actions */}
        {!collapsed && (
          <div className="pt-2 border-t border-border/50">
            <button
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-text-muted hover:text-white hover:bg-panel transition-colors"
              title="Mais opções"
            >
              <MoreHorizontal size={18} />
              <span className="font-medium">Mais opções</span>
            </button>
          </div>
        )}
      </div>

      {/* Footer: Version + Status */}
      <div className="p-3 border-t border-border">
        {!collapsed ? (
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-text-dim">v8.1 · AUTO FREE</span>
            <span className="flex items-center gap-1.5 text-success">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              <span className="font-medium">Online</span>
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1.5 text-success">
            <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
            <span className="text-[10px] font-medium">Online</span>
          </div>
        )}
      </div>
    </nav>
  );
}

function NavButton({
  item,
  active,
  collapsed,
  showLabel,
  onClick
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  showLabel: boolean;
  onClick: () => void;
}) {
  const badgeColor = item.badgeColor || 'text-text-dim';

  return (
    <button
      onClick={onClick}
      className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 group
        ${active
          ? 'bg-purple-600/15 text-purple-300 border border-purple-500/30 shadow-glow-sm'
          : 'text-text-muted hover:text-white hover:bg-panel/80'}
      `}
      title={collapsed && !showLabel ? item.label : undefined}
      aria-label={item.label}
      style={{ minWidth: collapsed ? '40px' : undefined }}
    >
      <span className={`flex-shrink-0 w-5 h-5 flex items-center justify-center ${active ? 'text-purple-300' : 'text-text-muted group-hover:text-white'}`}>
        {item.icon}
      </span>

      {showLabel && (
        <span className={`flex-1 text-left font-medium text-sm truncate transition-opacity ${collapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          {item.label}
          {item.badge && (
            <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${badgeColor}`}>
              {item.badge}
            </span>
          )}
        </span>
      )}

      {/* Active indicator */}
      {active && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-gradient-to-b from-purple-400 to-purple-600 rounded-r-lg" />
      )}
    </button>
  );
}