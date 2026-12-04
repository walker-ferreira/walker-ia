import { useEffect, useRef, useState, useCallback } from 'react';
import { Send, Paperclip, Mic, History, Copy, Check, Square, X, FileText, Image, ChevronDown, Zap, Brain, MessageSquare, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api, streamChat } from '../api';
import type { ChatMessage, ConversationMessage } from '../types';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';

interface Props { mode: string; model: string; loadSessionId?: string | null; loadNonce?: number; }

const SUGGESTIONS = [
  { icon: <MessageSquare size={18} />, label: 'Criar aplicação', desc: 'Web, mobile, desktop, CLI', prompt: 'Crie uma aplicação completa com frontend, backend e testes.' },
  { icon: <Zap size={18} />, label: 'Desenvolver jogo', desc: 'Roblox, Unity, Godot', prompt: 'Desenvolva um sistema de inventário em Luau para Roblox.' },
  { icon: <Brain size={18} />, label: 'Analisar projeto', desc: 'Arquitetura, código, dependências', prompt: 'Analise a arquitetura do projeto SKY-HATCH-LEGENDS.' },
  { icon: <Sparkles size={18} />, label: 'Criar 3D', desc: 'Modelos, texturas, materiais', prompt: 'Gere um modelo 3D de um dragão e exporte em OBJ.' },
  { icon: <FileText size={18} />, label: 'Corrigir bugs', desc: 'Testes, lint, tipo, runtime', prompt: 'Corrija os testes que estão falhando.' },
  { icon: <Image size={18} />, label: 'Gerar imagem', desc: 'Texturas, ícones, conceitos', prompt: 'Crie uma textura PBR de pedra para jogo.' },
];

let seq = 0;
const uid = () => `m${Date.now()}_${seq++}`;

export default function ChatView({ mode, model, loadSessionId, loadNonce }: Props) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamMeta, setStreamMeta] = useState<string>('');
  const [showModelSelect, setShowModelSelect] = useState(false);
  const [showModeSelect, setShowModeSelect] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [composing, setComposing] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<any>(null);
  const micRef = useRef<HTMLButtonElement>(null);

  const scrollToBottom = useCallback(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, []);

  useEffect(() => { scrollToBottom(); }, [msgs, scrollToBottom]);

  useEffect(() => {
    if (!loadSessionId) return;
    api<{ messages: ConversationMessage[] }>(`/api/conversations/session/messages?id=${encodeURIComponent(loadSessionId)}`)
      .then(d => setMsgs((d.messages || []).map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined }))))
      .catch(() => {});
  }, [loadSessionId, loadNonce]);

  const send = useCallback(async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const asstId = uid();
    setMsgs(m => [...m, { id: uid(), role: 'user', text }, { id: asstId, role: 'assistant', text: '', streaming: true }]);
    setBusy(true);
    setStreamMeta('Preparando provedor...');
    const ac = new AbortController();
    abortRef.current = ac;
    let acc = '';
    const t0 = Date.now();
    try {
      await streamChat(text, mode, model, (e) => {
        if (e.event === 'progress') {
          setStreamMeta(e.data.message);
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
      setStreamMeta('');
    }
  }, [input, busy, mode, model]);

  const cancel = useCallback(() => { abortRef.current?.abort(); }, []);

  const attach = useCallback(async (f: File) => {
    if (f.type.startsWith('image/')) {
      // TODO: handle image upload
      setInput(v => (v ? v + '\n' : '') + `[Imagem: ${f.name}]\n`);
    } else {
      const txt = await f.text();
      setInput(v => (v ? v + '\n' : '') + `[Arquivo: ${f.name}]\n` + txt.slice(0, 4000));
    }
  }, []);

  const toggleMic = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert('Reconhecimento de voz não suportado. Use Chrome/Edge.'); return; }
    if (micOn) { recRef.current?.stop(); return; }
    const rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = true;
    rec.onresult = (e: any) => {
      const transcript = Array.from(e.results).map((r: any) => r[0].transcript).join('');
      setInput(transcript);
    };
    rec.onend = () => setMicOn(false);
    rec.onerror = () => setMicOn(false);
    recRef.current = rec; setMicOn(true); rec.start();
  }, [micOn]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !composing) {
      e.preventDefault();
      send();
    }
  }, [send]);

  const handleCompositionStart = () => setComposing(true);
  const handleCompositionEnd = (e: React.CompositionEvent) => {
    setComposing(false);
    if (e.data) setInput(prev => prev + e.data);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    // Auto-resize
    const ta = inputRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 180) + 'px'; }
  };

  const loadHistory = useCallback(async () => {
    try {
      const d = await api<{ history: ConversationMessage[] }>('/api/ai/history?limit=30');
      if (!d.history.length) { setMsgs([{ id: uid(), role: 'assistant', text: 'Sem histórico salvo ainda.' }]); return; }
      setMsgs(d.history.map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined })));
    } catch (e: any) { setMsgs(m => [...m, { id: uid(), role: 'assistant', text: 'Erro ao carregar histórico: ' + e.message }]); }
  }, []);

  const MODES = ['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'];

  return (
    <div className="flex flex-col h-full bg-bg">
      {/* Messages */}
      <div ref={boxRef} className="flex-1 overflow-auto px-4 py-4 space-y-4">
          {msgs.length === 0 ? (
            <WelcomeScreen onPick={send} />
        ) : (
          msgs.map(m => <Bubble key={m.id} msg={m} />)
        )}
        {busy && <StreamingIndicator meta={streamMeta} />}
      </div>

      {/* Input Area */}
      <div className="border-t border-border bg-bg-elev/50 shrink-0">
        <div className="flex items-center gap-2 p-3">
          {/* Left: History, Attach, Mic */}
          <div className="flex items-center gap-1">
            <button onClick={loadHistory} title="Histórico de conversas" className="toolbar-btn" aria-label="Histórico">
              <History size={18} />
            </button>
            <div className="relative">
              <button onClick={() => setShowAttachMenu(!showAttachMenu)} className="toolbar-btn" aria-label="Anexar arquivo">
                <Paperclip size={18} />
              </button>
              {showAttachMenu && (
                <div className="absolute bottom-full left-0 mb-2 w-48 dropdown animate-slide-up">
                  <button className="dropdown-item flex items-center gap-2" onClick={() => { document.getElementById('file-input')?.click(); setShowAttachMenu(false); }}>
                    <FileText size={18} /> Arquivo
                  </button>
                  <button className="dropdown-item flex items-center gap-2" onClick={() => { document.getElementById('image-input')?.click(); setShowAttachMenu(false); }}>
                    <Image size={18} /> Imagem
                  </button>
                </div>
              )}
              <input id="file-input" type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) attach(f); e.target.value = ''; }} />
              <input id="image-input" type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) attach(f); e.target.value = ''; }} />
            </div>
            <button ref={micRef} onClick={toggleMic} title={micOn ? 'Parar ditado' : 'Ditar (pt-BR)'} className={`toolbar-btn ${micOn ? 'active text-rose-400 animate-pulse' : ''}`} aria-label={micOn ? 'Parar ditado' : 'Ditar'}>
              <Mic size={18} />
            </button>
          </div>

          {/* Center: Model/Mode selectors + Input */}
          <div className="flex-1 flex items-center gap-2 min-w-0">
            <div className="relative">
              <button onClick={() => setShowModeSelect(!showModeSelect)} className="flex items-center gap-1.5 px-2 py-1.5 bg-panel border border-border rounded-lg text-xs text-text-muted hover:border-purple-500/50 hover:text-white transition-colors">
                <Zap size={13} className="text-amber-400" />
                <span className="hidden sm:inline font-medium max-w-[100px] truncate">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModeSelect && (
                <div className="absolute bottom-full left-0 mb-1.5 w-[180px] dropdown animate-slide-up">
                  {['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'].map(m => (
                    <button key={m} onClick={() => { /* onMode(m) */ setShowModeSelect(false); }} className="dropdown-item">{m === 'AUTOFREE' ? 'AUTO FREE' : m}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative hidden sm:block">
              <button onClick={() => setShowModelSelect(!showModelSelect)} className="flex items-center gap-1.5 px-2 py-1.5 bg-panel border border-border rounded-lg text-xs text-text-muted hover:border-purple-500/50 hover:text-white transition-colors">
                <Brain size={13} className="text-purple-400" />
                <span className="font-medium max-w-[120px] truncate">{model === 'auto' ? 'Auto' : model}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModelSelect && (
                <div className="absolute bottom-full right-0 mb-1.5 w-[220px] dropdown animate-slide-up">
                  <button className="dropdown-item">Automático</button>
                  {/* models loaded dynamically */}
                </div>
              )}
            </div>

            <textarea
              ref={inputRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={handleCompositionEnd}
              placeholder="Converse com o WALKER IA... (Enter envia, Shift+Enter quebra linha)"
              className="flex-1 input resize-none bg-panel/80 placeholder:text-text-dim max-h-32 min-h-[44px]"
              rows={1}
              spellCheck={false}
              aria-label="Mensagem"
            />
          </div>

          {/* Right: Send / Cancel */}
          <div className="flex items-center gap-2">
            {false /* showModelSelect && <button className="toolbar-btn" onClick={() => setShowModelSelect(false)}><X size={16} /></button> */}
            {busy ? (
              <button onClick={cancel} className="btn-danger px-4 gap-2" aria-label="Cancelar geração">
                <Square size={15} /> <span className="hidden sm:inline">Parar</span>
              </button>
            ) : (
              <button onClick={() => send()} className="btn-primary px-5 gap-2" aria-label="Enviar mensagem">
                <Send size={15} /> <span className="hidden sm:inline">Enviar</span>
              </button>
            )}
          </div>
        </div>

        {/* Streaming status bar */}
        {busy && (
          <div className="px-3 pb-2 animate-slide-down">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <div className="think-dots"><span></span><span></span><span></span></div>
              <span className="text-purple-400 font-mono">{streamMeta || 'Processando...'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Welcome Screen */
function WelcomeScreen({ onPick }: { onPick: (s: string) => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-6 p-8 text-center max-w-3xl mx-auto animate-in">
      <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-purple-600 to-purple-700 flex items-center justify-center font-extrabold text-white text-4xl shadow-glow-lg">W</div>
      <div className="text-center">
        <h1 className="text-4xl font-extrabold bg-gradient-to-r from-white to-purple-300 bg-clip-text text-transparent">WALKER IA</h1>
        <p className="text-lg text-text-muted mt-2">Autonomous Intelligence Studio</p>
      </div>
      <div className="flex flex-wrap gap-2 justify-center max-w-xl">
        <button className="btn-primary px-5" onClick={() => { /* navigate */ }}>Nova Conversa</button>
        <button className="btn-secondary px-5" onClick={() => { /* navigate */ }}>Abrir Projeto</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-2xl mt-2">
        {SUGGESTIONS.map((item, i) => (
          <button key={i} onClick={() => onPick(item.prompt)} className="card-hover p-4 text-left group">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600/20 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">{item.icon}</div>
              <div className="flex-1 text-left">
                <div className="font-semibold text-text">{item.label}</div>
                <div className="text-[11px] text-text-muted">{item.desc}</div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* Streaming Indicator */
function StreamingIndicator({ meta }: { meta: string }) {
  return (
    <div className="animate-slide-up px-4 py-2 bg-purple-600/10 border-t border-purple-500/20">
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <div className="think-dots"><span></span><span></span><span></span></div>
        <span className="text-purple-400 font-mono">{meta || 'Processando...'}</span>
      </div>
    </div>
  );
}

/* Message Bubble */
function Bubble({ msg }: { msg: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === 'user';

  return (
    <div className={`flex animate-in ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-xl px-4 py-3 ${isUser ? 'bg-gradient-to-r from-purple-600/20 to-purple-700/20 border border-purple-500/30' : 'bg-card border border-border shadow-card'}`}>
        {!isUser && msg.streaming && !msg.text ? (
          <div className="flex items-center gap-2 text-text-muted text-sm">
            <div className="think-dots"><span></span><span></span><span></span></div>
            <span>{msg.meta || 'Preparando provedor...'}</span>
          </div>
        ) : (
          <div className="md-body">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code: ({ node, children, ...props }: any) => {
                  const lang = (node as any).lang || 'text';
                  const codeStr = Array.isArray(children) ? children.join('') : String(children || '').replace(/\n$/, '');
                  return (
                    <div className="relative group my-2" {...props}>
                      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/80 border-b border-border text-xs text-text-dim">
                        <span>{lang || 'text'}</span>
                        <button
                          onClick={() => { navigator.clipboard.writeText(codeStr); }}
                          className="opacity-0 group-hover:opacity-100 text-text-dim hover:text-purple-400 transition-opacity p-1"
                          title="Copiar"
                        >
                          <Copy size={13} />
                        </button>
                      </div>
                      <SyntaxHighlighter language={lang} style={oneDark} showLineNumbers={true} wrapLines={true} customStyle={{ margin: 0, borderRadius: '0 0 8px 8px' }}>
                        {codeStr}
                      </SyntaxHighlighter>
                    </div>
                  );
                },
                pre: ({ children, ...props }: any) => <div {...props} className="my-2">{children}</div>,
              }}
            >{msg.text}</ReactMarkdown>
          </div>
        )}
        {!isUser && msg.text && (
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/50">
            <span className="text-[10px] text-text-dim font-mono">{msg.meta || ''}</span>
            <button
              onClick={() => { navigator.clipboard.writeText(msg.text); }}
              className="text-text-dim hover:text-purple-400 flex items-center gap-1 text-[10px] transition-colors"
            >
              <Copy size={12} /> Copiar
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