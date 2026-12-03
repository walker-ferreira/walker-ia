import { MessageSquare, FileCode, Globe, Aperture, Box, Brain, ScrollText, Settings, FolderTree, Users, ChevronLeft, ChevronRight } from 'lucide-react';

export type ViewId = 'chat' | 'editor' | 'browser' | 'studio' | 'view3d' | 'models' | 'audit' | 'settings';

const ITEMS: { id: ViewId; icon: React.ReactNode; label: string }[] = [
  { id: 'chat', icon: <MessageSquare size={19} />, label: 'Chat' },
  { id: 'editor', icon: <FileCode size={19} />, label: 'Editor' },
  { id: 'browser', icon: <Globe size={19} />, label: 'Navegador' },
  { id: 'studio', icon: <Aperture size={19} />, label: 'Creative Studio' },
  { id: 'view3d', icon: <Box size={19} />, label: 'Visualizador 3D' },
  { id: 'models', icon: <Brain size={19} />, label: 'Modelos / APIs' },
  { id: 'audit', icon: <ScrollText size={19} />, label: 'Auditoria' },
  { id: 'settings', icon: <Settings size={19} />, label: 'Configurações' }
];

interface Props {
  view: ViewId;
  onView: (v: ViewId) => void;
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ view, onView, collapsed, onToggle }: Props) {
  return (
    <nav className={`flex flex-col items-center gap-1 py-2 bg-bg-elev border-r border-border shrink-0 transition-all ${collapsed ? 'w-12' : 'w-14'}`}>
      {ITEMS.map(it => (
        <button key={it.id} onClick={() => onView(it.id)} title={it.label}
          className={`relative w-10 h-10 rounded-sm flex items-center justify-center transition-colors ${view === it.id ? 'text-purple bg-purple/10' : 'text-text-dim hover:text-text hover:bg-panel'}`}>
          {view === it.id && <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-purple rounded-r" />}
          {it.icon}
        </button>
      ))}
      <div className="flex-1" />
      <button onClick={onToggle} title={collapsed ? 'Expandir' : 'Recolher'} className="w-10 h-10 rounded-sm flex items-center justify-center text-text-dim hover:text-text hover:bg-panel">
        {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
      </button>
    </nav>
  );
}