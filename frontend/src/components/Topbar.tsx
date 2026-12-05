import { useEffect, useState } from 'react';
import { Cpu, MemoryStick, CircuitBoard, Zap, Brain, Play, Pause, Square, Settings, RotateCcw, GitBranch, ChevronDown } from 'lucide-react';
import { api } from '../api';
import type { ResourcesData } from '../types';
interface Props { mode:string;model:string;onMode:(m:string)=>void;onModel:(m:string)=>void;onPause:()=>void;onStop:()=>void;onRun:()=>void;onSettings:()=>void;running:boolean;autonomy:string;project?:string;onProjectChange?:(p:string)=>void;connected?:boolean|null;paused?:boolean;onResume?:()=>void;onAutonomy?:(level:string)=>void }
const MODES=['AUTOFREE','AUTO','FAST','SMART','PRO','ULTRA','AUTONOMOUS','GAME_DEV','MULTI_AGENT'];
export default function Topbar({mode,model,onMode,onModel,onPause,onStop,onRun,onSettings,running,autonomy,project,onProjectChange,connected,paused,onResume,onAutonomy}:Props){
 const [snapshot,setSnapshot]=useState<ResourcesData['snapshot']>();
 const [models,setModels]=useState<{id:string;label?:string;free?:boolean;available?:boolean}[]>([]);
 const [metricsError,setMetricsError]=useState(false);
 useEffect(()=>{let live=true;let inFlight=false;const tick=async()=>{if(inFlight)return;inFlight=true;try{const d=await api<ResourcesData>('/api/resources');if(live){setSnapshot(d.snapshot);setMetricsError(false)}}catch{if(live){setSnapshot(undefined);setMetricsError(true)}}finally{inFlight=false}};
 void tick();const timer=setInterval(tick,8000);return()=>{live=false;clearInterval(timer)}},[]);
 useEffect(()=>{let live=true;api<{models:typeof models}>('/api/models').then(d=>{if(live)setModels(Array.isArray(d.models)?d.models:[])}).catch(()=>{});return()=>{live=false}},[mode]);
 const pct=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?Math.round(n)+'%':'—';
 const mb=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)?(n/1024).toFixed(1)+' GB':'—';
 const visibleModels=models.filter(m=>m.id&&m.id!=='auto'&&(mode!=='AUTOFREE'||m.free===true)&&m.available!==false);
 return <header className="premium-topbar">
 <div className="premium-brand"><div className="premium-mark">W</div><div><strong>WALKER<span> IA</span></strong><small>INTELLIGENCE STUDIO <b>9.0</b></small></div></div>
 <div className="premium-top-project"><GitBranch size={15}/><select aria-label="Projeto ativo" value={project||'default'} onChange={e=>onProjectChange?.(e.target.value)}><option value="walker-ferreira/SKY-HATCH-LEGENDS">SKY-HATCH-LEGENDS</option><option value="default">Projeto padrão</option></select></div>
 <div className="premium-top-metrics" title={metricsError?'Métricas temporariamente indisponíveis':'Recursos informados pelo backend'}>
 <span><Cpu size={14}/> CPU <b>{pct(snapshot?.cpu?.loadPct)}</b></span>
 <span><MemoryStick size={14}/> RAM <b>{pct(snapshot?.ram?.usedPct)}</b></span>
 <span><CircuitBoard size={14}/> VRAM <b>{mb(snapshot?.vram?.vramMB??snapshot?.gpu?.vramMB)}</b></span>
 </div>
 <div className="premium-top-controls">
 <label className="premium-select"><Zap size={14}/><select aria-label="Modo de execução" value={mode} onChange={e=>onMode(e.target.value)}>{MODES.map(m=><option key={m} value={m}>{m==='AUTOFREE'?'AUTO FREE':m}</option>)}</select></label>
 <label className="premium-select premium-model"><Brain size={14}/><select aria-label="Modelo de IA" value={model} onChange={e=>onModel(e.target.value)}><option value="auto">Automático</option>{model!=='auto'&&!visibleModels.some(m=>m.id===model)&&<option value={model}>{model}</option>}{visibleModels.map(m=><option key={m.id} value={m.id}>{m.label||m.id}</option>)}</select></label>
 <label className="premium-select premium-autonomy" title="Nível de autonomia"><select aria-label="Autonomia" value={autonomy} onChange={e=>onAutonomy?.(e.target.value)}>{!['restricted','balanced','high'].includes(autonomy)&&<option value={autonomy}>{autonomy}</option>}<option value="restricted">Restrita</option><option value="balanced">Equilibrada</option><option value="high">Alta</option></select></label>
 {running?<><button className="premium-icon" title={paused?'Retomar':'Pausar'} aria-label={paused?'Retomar':'Pausar'} onClick={paused?onResume:onPause}>{paused?<Play size={16}/>:<Pause size={16}/>}</button><button className="premium-icon danger" title="Parar execução" aria-label="Parar execução" onClick={onStop}><Square size={15}/></button></>:<button className="btn-primary premium-run" onClick={onRun}><Play size={14}/> <span>Nova tarefa</span></button>}
 <button className="premium-icon" title="Configurações" aria-label="Configurações" onClick={onSettings}><Settings size={17}/></button>
 <span className={'connection-dot '+(connected===true?'connected':connected===false?'disconnected':'')} title={connected===true?'Servidor conectado':connected===false?'Servidor indisponível':'Conectando'}/>
 </div></header>;
}
