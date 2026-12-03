import { useEffect, useRef, useState } from 'react';
import { Send, Paperclip, Mic, History, Copy, Check, Square } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, streamChat } from '../api';
import type { ChatMessage, ConversationMessage } from '../types';

interface Props { mode: string; model: string; loadSessionId?: string | null; loadNonce?: number; }

const SUGGESTIONS = [
  'Crie um sistema de inventário em Luau para Roblox',
  'Analise a arquitetura do projeto SKY-HATCH-LEGENDS',
  'Gere um modelo 3D de um dragão e exporte em OBJ',
  'Corrija os testes que estão falhando'
];

let seq = 0;
const uid = () => `m${Date.now()}_${seq++}`;

export default function ChatView({ mode, model, loadSessionId, loadNonce }: Props) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [micOn, setMicOn] = useState(false);
  const recRef = useRef<any>(null);

  useEffect(() => { if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight; }, [msgs]);

  useEffect(() => {
    if (!loadSessionId) return;
    api<{ messages: ConversationMessage[] }>(`/api/conversations/session/messages?id=${encodeURIComponent(loadSessionId)}`)
      .then(d => setMsgs((d.messages || []).map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined }))))
      .catch(() => {});
  }, [loadSessionId, loadNonce]);

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const asstId = uid();
    setMsgs(m => [...m, { id: uid(), role: 'user', text }, { id: asstId, role: 'assistant', text: '', streaming: true }]);
    setBusy(true);
    const ac = new AbortController();
    abortRef.current = ac;
    let acc = '';
    const t0 = Date.now();
    try {
      await streamChat(text, mode, model, (e) => {
        if (e.event === 'progress') {
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, meta: e.data.message } : x));
        } else if (e.event === 'chunk') {
          acc += e.data.text;
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, text: acc, meta: `${((Date.now() - t0) / 1000).toFixed(1)}s` } : x));
        } else if (e.event === 'done') {
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, streaming: false, meta: `${e.data.provider}/${e.data.model} • ${((Date.now() - t0) / 1000).toFixed(1)}s` } : x));
        } else if (e.event === 'error') {
          throw new Error(e.data.message);
        }
      }, ac.signal);
      setMsgs(m => m.map(x => x.id === asstId ? { ...x, streaming: false } : x));
    } catch (err: any) {
      const msg = ac.signal.aborted ? 'Geração cancelada.' : friendly(err);
      setMsgs(m => m.map(x => x.id === asstId ? { ...x, text: x.text || `⚠ ${msg}`, streaming: false, meta: msg } : x));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const cancel = () => { abortRef.current?.abort(); };

  const attach = async (f: File) => {
    const txt = await f.text();
    setInput(v => (v ? v + '\n' : '') + `[Arquivo: ${f.name}]\n` + txt.slice(0, 4000));
  };

  const toggleMic = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setMsgs(m => [...m, { id: uid(), role: 'assistant', text: 'Reconhecimento de voz não suportado. Use Chrome/Edge.' }]); return; }
    if (micOn) { recRef.current?.stop(); return; }
    const rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = false;
    rec.onresult = (e: any) => setInput(v => (v ? v + ' ' : '') + e.results[0][0].transcript);
    rec.onend = () => setMicOn(false);
    rec.onerror = () => setMicOn(false);
    recRef.current = rec; setMicOn(true); rec.start();
  };

  const loadHistory = async () => {
    try {
      const d = await api<{ history: ConversationMessage[] }>('/api/ai/history?limit=30');
      if (!d.history.length) { setMsgs([{ id: uid(), role: 'assistant', text: 'Sem histórico salvo ainda.' }]); return; }
      setMsgs(d.history.map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined })));
    } catch (e: any) { setMsgs(m => [...m, { id: uid(), role: 'assistant', text: 'Erro ao carregar histórico: ' + e.message }]); }
  };

  return (
    <div className="flex flex-col h-full bg-bg">
      <div ref={boxRef} className="flex-1 overflow-auto px-4 py-4">
        {msgs.length === 0 ? (
          <Welcome onPick={send} />
        ) : msgs.map(m => (
          <Bubble key={m.id} msg={m} />
        ))}
      </div>
      <div className="flex items-center gap-2 p-3 border-t border-border bg-bg-elev shrink-0">
        <button onClick={loadHistory} title="Histórico" className="w-9 h-9 rounded-sm bg-panel border border-border text-text-muted hover:border-purple hover:text-purple flex items-center justify-center"><History size={16} /></button>
        <button onClick={() => fileRef.current?.click()} title="Anexar" className="w-9 h-9 rounded-sm bg-panel border border-border text-text-muted hover:border-purple hover:text-purple flex items-center justify-center"><Paperclip size={16} /></button>
        <input ref={fileRef} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) attach(f); e.target.value = ''; }} />
        <button onClick={toggleMic} title="Ditar" className={`w-9 h-9 rounded-sm bg-panel border flex items-center justify-center ${micOn ? 'border-rose text-rose' : 'border-border text-text-muted hover:border-purple hover:text-purple'}`}><Mic size={16} /></button>
        <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Converse com o WALKER IA... (Enter envia, Shift+Enter quebra linha)"
          className="flex-1 bg-panel border border-border text-text rounded-sm px-3 py-2 text-[13px] resize-none outline-none focus:border-purple max-h-32"
          rows={1} />
        {busy
          ? <button onClick={cancel} className="px-4 py-2 rounded-sm bg-rose text-white text-[12.5px] font-semibold flex items-center gap-1"><Square size={13} /> Parar</button>
          : <button onClick={() => send()} className="px-4 py-2 rounded-sm bg-gradient-to-br from-purple to-purple-2 text-white text-[12.5px] font-semibold flex items-center gap-1"><Send size={14} /> Enviar</button>}
      </div>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple to-purple-2 flex items-center justify-center font-extrabold text-white text-3xl shadow-2xl mb-5">W</div>
      <h1 className="text-2xl font-extrabold mb-2">WALKER <span className="text-purple">IA</span></h1>
      <p className="text-text-muted text-sm mb-6">Plataforma autônoma multiagente. O que vamos construir?</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
        {SUGGESTIONS.map(s => (
          <button key={s} onClick={() => onPick(s)} className="text-left text-[13px] text-text-muted bg-panel border border-border rounded-md px-4 py-3 hover:border-purple hover:text-text transition-colors">{s}</button>
        ))}
      </div>
    </div>
  );
}

function Bubble({ msg }: { msg: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === 'user';
  return (
    <div className={`flex mb-4 ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[80%] rounded-lg px-4 py-2.5 ${isUser ? 'bg-purple/20 border border-purple/30' : 'bg-panel border border-border'}`}>
        {!isUser && msg.streaming && !msg.text
          ? <div className="flex items-center gap-2 text-text-muted text-xs"><div className="think-dots"><span></span><span></span><span></span></div><span>{msg.meta || 'Preparando provedor...'}</span></div>
          : <div className="md-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown></div>}
        {!isUser && msg.text && (
          <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-border/50">
            <span className="text-[10px] text-text-dim">{msg.meta || ''}</span>
            <button onClick={() => { navigator.clipboard.writeText(msg.text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="text-text-dim hover:text-purple flex items-center gap-1 text-[10px]">
              {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function friendly(err: any): string {
  const m = String(err?.message || err || '');
  if (/429|rate limit|too many/i.test(m)) return 'Limite de requisições atingido. Tente AUTO FREE.';
  if (/insufficient_quota|credit|billing|402/i.test(m)) return 'Crédito/quota esgotado. Use AUTO FREE.';
  if (/401|403|unauthorized|invalid.*key/i.test(m)) return 'Chave de API inválida. Configure em Modelos.';
  if (/timeout|ETIMEDOUT/i.test(m)) return 'Provedor demorou demais. Tente AUTO FREE.';
  if (/fetch failed|ECONNREFUSED|network/i.test(m)) return 'Falha de rede ao contatar o provedor.';
  return m || 'Não foi possível obter resposta. Tente AUTO FREE.';
}