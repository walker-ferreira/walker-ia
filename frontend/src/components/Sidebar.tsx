import { Home, MessageSquare, FolderTree, FileCode, Code, Users, Zap, Terminal, Globe, Aperture, Monitor, Cpu, GitBranch, Brain, Network, ScrollText, Settings, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

export type ViewId = 'home' | 'chat' | 'projects' | 'files' | 'editor' | 'agents' | 'tasks' | 'terminal' | 'browser' | 'studio' | 'game' | 'computer' | 'github' | 'models' | 'dashboard' | 'audit' | 'settings' | 'autonomous';
const groups: { title: string; items: { id: ViewId; label: string; icon: ReactNode }[] }[] = [
 { title: 'WORKSPACE', items: [
 {id:'home',label:'Visão geral',icon:<Home size={17}/>},{id:'chat',label:'Conversas',icon:<MessageSquare size={17}/>},{id:'projects',label:'Projetos',icon:<FolderTree size={17}/>},{id:'files',label:'Arquivos',icon:<FileCode size={17}/>},{id:'editor',label:'Editor',icon:<Code size={17}/>}
 ]},
 { title: 'INTELIGÊNCIA', items: [
 {id:'agents',label:'Agentes',icon:<Users size={17}/>},{id:'tasks',label:'Tarefas',icon:<Zap size={17}/>},{id:'autonomous',label:'Autonomia',icon:<Brain size={17}/>},{id:'models',label:'Modelos e APIs',icon:<Network size={17}/>},{id:'dashboard',label:'Monitoramento',icon:<Cpu size={17}/>}
 ]},
 { title: 'DESENVOLVIMENTO', items: [
 {id:'terminal',label:'Terminal',icon:<Terminal size={17}/>},{id:'game',label:'Game Studio',icon:<Monitor size={17}/>},{id:'studio',label:'Creative Studio',icon:<Aperture size={17}/>},{id:'browser',label:'Navegador',icon:<Globe size={17}/>},{id:'computer',label:'Computer Use',icon:<Cpu size={17}/>},{id:'github',label:'GitHub',icon:<GitBranch size={17}/>},{id:'audit',label:'Auditoria',icon:<ScrollText size={17}/>},{id:'settings',label:'Configurações',icon:<Settings size={17}/>}
 ]}
];
interface Props { view: ViewId; onView:(v:ViewId)=>void; collapsed:boolean; onToggle:()=>void; connected?:boolean|null }
export default function Sidebar({view,onView,collapsed,onToggle,connected}:Props){
 return <nav className={'premium-nav '+(collapsed?'is-collapsed':'')} aria-label="Navegação principal">
 <div className="premium-nav-heading">{!collapsed&&<span>STUDIO / 09</span>}<button onClick={onToggle} title={collapsed?'Expandir navegação':'Recolher navegação'} aria-label={collapsed?'Expandir navegação':'Recolher navegação'}>{collapsed?<ChevronRight size={17}/>:<ChevronLeft size={17}/>}</button></div>
 <div className="premium-nav-scroll">{groups.map(g=><section key={g.title}>{!collapsed&&<h2>{g.title}</h2>}{g.items.map(i=><button key={i.id} title={i.label} aria-label={i.label} aria-current={view===i.id?'page':undefined} className={'premium-nav-item '+(view===i.id?'active':'')} onClick={()=>onView(i.id)}>{i.icon}{!collapsed&&<span>{i.label}</span>}</button>)}</section>)}</div>
 <div className="premium-nav-footer"><span className={'connection-dot '+(connected===true?'connected':connected===false?'disconnected':'')}/>{!collapsed&&<span>{connected===true?'Conectado':connected===false?'Sem conexão':'Conectando'} · v9.0</span>}</div>
 </nav>;
}
