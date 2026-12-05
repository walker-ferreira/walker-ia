import { useEffect,useRef,useState } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import { Plus,X,Terminal as TerminalIcon,Trash2,Copy,RotateCcw } from 'lucide-react';
import { getToken } from '../api';

type Tab={id:number;title:string};
let nextId=1;
export default function TerminalView(){
 const [tabs,setTabs]=useState<Tab[]>([{id:0,title:'Terminal 1'}]);
 const [active,setActive]=useState(0);
 const add=()=>{const id=nextId++;setTabs(t=>[...t,{id,title:'Terminal '+(id+1)}]);setActive(id)};
 const close=(id:number)=>{const remaining=tabs.filter(t=>t.id!==id);setTabs(remaining);if(active===id)setActive(remaining[remaining.length-1]?.id??-1)};
 return <div className="premium-terminal">
 <div className="premium-terminal-toolbar"><TerminalIcon size={15}/>{tabs.map(t=><div key={t.id} className={'flex items-center gap-1 rounded px-2 py-1 '+(active===t.id?'bg-purple-600/20 text-purple-300':'text-text-muted')}><button onClick={()=>setActive(t.id)}>{t.title}</button><button aria-label={'Fechar '+t.title} onClick={()=>close(t.id)}><X size={12}/></button></div>)}<button className="premium-icon" title="Nova sessão" onClick={add}><Plus size={14}/></button></div>
 <div className="flex-1 min-h-0 relative">{tabs.map(t=><div className="absolute inset-0" style={{display:t.id===active?'block':'none'}} key={t.id}><TerminalSession active={t.id===active}/></div>)}{tabs.length===0&&<p className="p-4 text-text-muted">Abra uma sessão para executar comandos locais.</p>}</div></div>;
}
function TerminalSession({active}:{active:boolean}){
 const mount=useRef<HTMLDivElement>(null);const terminal=useRef<Terminal|null>(null);const fit=useRef<FitAddon|null>(null);const socket=useRef<WebSocket|null>(null);
 const [connection,setConnection]=useState('Desconectado');const [generation,setGeneration]=useState(0);const [enabled,setEnabled]=useState(false);const [command,setCommand]=useState('');const [error,setError]=useState('');
 useEffect(()=>{
  if(!enabled||!mount.current)return;
  const term=new Terminal({convertEol:true,fontSize:12,fontFamily:'Consolas, monospace',scrollback:3000,theme:{background:'#0b0c12',foreground:'#d9dbea',cursor:'#a78bfa'},disableStdin:true});
  const addon=new FitAddon();term.loadAddon(addon);term.open(mount.current);terminal.current=term;fit.current=addon;
  const observer=new ResizeObserver(()=>{try{if(mount.current?.clientWidth)addon.fit()}catch{}});observer.observe(mount.current);
  let alive=true;
  setError('');setConnection('Conectando');
  const url=new URL('/api/terminal/ws',window.location.href);url.protocol=window.location.protocol==='https:'?'wss:':'ws:';url.searchParams.set('token',getToken());
  const ws=new WebSocket(url);socket.current=ws;
  ws.onopen=()=>{if(alive)setConnection('Conectado')};
  ws.onmessage=e=>{if(!alive)return;try{const m=JSON.parse(String(e.data));if((m.type==='output'||m.type==='error')&&typeof m.data==='string')term.write(m.data)}catch{term.writeln('[Resposta de terminal inválida]')}};
  ws.onerror=()=>{if(alive){setConnection('Falha de conexão');setError('Não foi possível conectar ao terminal. Verifique o servidor.')}};
  ws.onclose=()=>{if(alive){setConnection('Desconectado');term.writeln('\r\n[Sessão encerrada]')}};
  return()=>{alive=false;observer.disconnect();ws.onopen=null;ws.onmessage=null;ws.onerror=null;ws.onclose=null;ws.close();term.dispose();socket.current=null;terminal.current=null;fit.current=null};
 },[enabled,generation]);
 useEffect(()=>{if(active){try{fit.current?.fit()}catch{}}},[active]);
 const send=()=>{const ws=socket.current;if(!command.trim()||ws?.readyState!==WebSocket.OPEN)return;ws.send(JSON.stringify({type:'input',data:command+'\r\n'}));terminal.current?.writeln('> '+command);setCommand('')};
 return <div className="premium-terminal"><div className="premium-terminal-toolbar text-xs text-text-muted"><span>{connection}</span><span className="flex-1">Shell local · workspace padrão do servidor</span>{enabled?<><button className="premium-icon" title="Limpar saída" onClick={()=>terminal.current?.clear()}><Trash2 size={13}/></button><button className="premium-icon" title="Copiar seleção" onClick={()=>{const text=terminal.current?.getSelection();if(text)void navigator.clipboard.writeText(text).catch(()=>setError('Falha ao copiar.'))}}><Copy size={13}/></button><button className="premium-icon" title="Reconectar (encerra a sessão anterior)" onClick={()=>setGeneration(n=>n+1)}><RotateCcw size={13}/></button><button className="premium-icon" title="Encerrar sessão" onClick={()=>{setEnabled(false);setConnection('Desconectado')}}><X size={13}/></button></>:<button className="btn-primary" onClick={()=>setEnabled(true)}>Conectar shell</button>}</div>
 {error&&<p role="alert" className="px-3 py-1 text-xs text-rose-400">{error}</p>}
 {!enabled&&<p className="p-3 text-xs text-text-muted">O terminal executa comandos locais com as permissões do usuário do servidor. Conecte apenas quando precisar. Não é um terminal isolado do projeto.</p>}
 <div ref={mount} className="premium-terminal-body"/>
 {enabled&&<form className="premium-terminal-toolbar" onSubmit={e=>{e.preventDefault();send()}}><input aria-label="Comando do terminal" placeholder="Digite um comando" value={command} onChange={e=>setCommand(e.target.value)} disabled={connection!=='Conectado'}/><button className="btn-primary" disabled={!command.trim()||connection!=='Conectado'}>Executar</button></form>}
 </div>;
}
