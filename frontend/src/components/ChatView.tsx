import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  Send, Paperclip, Mic, History, Copy, Check, X, FileText, Image, ChevronDown,
  Zap, Brain, MessageSquare, Sparkles, Maximize2, Minimize2, Paperclip as PaperclipIcon,
  Loader2, Trash2, ChevronUp, ChevronLeft, ChevronRight, Download, Code, Terminal,
  ArrowUpLeft, ArrowDownRight, Search, Filter, MoreHorizontal, Settings, Save,
  RotateCcw, Flag, Archive, ExternalLink, Plus, Mic2,
  Wrench, Terminal as TerminalIcon, FolderOpen, GitBranch, Globe, Database,
  Play, Pause, Square, AlertTriangle, CheckCircle, Info, Eye, EyeOff,
  Zap as ZapIcon, Layers, Box, Clock, FlaskConical as TestTube, ArrowRight,
  Minimize2 as MinimizeIcon
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { api, streamChat } from '../api';
import type { ChatMessage, ConversationMessage } from '../types';

interface Props { 
  mode: string; 
  model: string; 
  onNewSession?: () => Promise<string | undefined>; 
  onOpenProject?: () => void; 
  initialPrompt?: string; 
  onInitialPromptConsumed?: () => void; 
  project?: string; 
  onModeChange?: (mode: string) => void; 
  onModelChange?: (model: string) => void; 
  loadSessionId?: string | null; 
  loadNonce?: number; 
  composerSettings?: { fontSize: number; lineHeight: number; tabSize: number; wordWrap: boolean; minimap: boolean; autoSave: boolean }; 
}

const SUGGESTIONS = [
  { icon: <MessageSquare size={18} />, label: 'Criar aplicação', desc: 'Web, mobile, desktop, CLI', prompt: 'Crie uma aplicação completa com frontend, backend e testes.' },
  { icon: <Zap size={18} />, label: 'Desenvolver jogo', desc: 'Roblox, Unity, Godot', prompt: 'Desenvolva um sistema de inventário em Luau para Roblox.' },
  { icon: <Brain size={18} />, label: 'Analisar projeto', desc: 'Arquitetura, código, dependências', prompt: 'Analise a arquitetura do projeto SKY-HATCH-LEGENDS.' },
  { icon: <Sparkles size={18} />, label: 'Criar 3D', desc: 'Modelos, texturas, materiais', prompt: 'Gere um modelo 3D de um dragão e exporte em OBJ.' },
  { icon: <FileText size={18} />, label: 'Corrigir bugs', desc: 'Testes, lint, tipo, runtime', prompt: 'Corrija os testes que estão falhando.' },
  { icon: <Image size={18} />, label: 'Gerar imagem', desc: 'Texturas, ícones, conceitos', prompt: 'Crie uma textura PBR de pedra para jogo.' },
];

const ALLOWED_ATTACHMENT_TYPES = [
  'image/', 'text/', 'application/json', 'application/javascript',
  'application/typescript', 'application/x-python', 'text/x-lua',
  'text/x-luau', 'text/html', 'text/css', 'text/markdown',
  'application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
];

const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

let seq = 0;
const uid = () => `m${Date.now()}_${seq++}`;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isAllowedFileType(file: File): boolean {
  return ALLOWED_ATTACHMENT_TYPES.some(type => file.type.startsWith(type)) ||
    ['.txt', '.js', '.ts', '.py', '.lua', '.luau', '.json', '.html', '.css', '.md', '.log', '.csv', '.pdf', '.xlsx', '.png', '.jpg', '.jpeg', '.webp'].some(ext => file.name.toLowerCase().endsWith(ext));
}

export default function ChatView({ 
  mode, model, loadSessionId, loadNonce, composerSettings, 
  onNewSession, onOpenProject, initialPrompt, onInitialPromptConsumed, 
  project, onModeChange, onModelChange 
}: Props) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const draftKey = `walker:draft:${project || 'default'}:${loadSessionId || 'new'}`;
  const [input, setInput] = useState(() => {
    if (initialPrompt) return initialPrompt;
    try { return JSON.parse(localStorage.getItem(draftKey) || '{}').input || ''; } catch { return ''; }
  });
  const initialSent = useRef(false);
  const [busy, setBusy] = useState(false);
  const [streamMeta, setStreamMeta] = useState<string>('');
  const [showModelSelect, setShowModelSelect] = useState(false);
  const [showModeSelect, setShowModeSelect] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [composing, setComposing] = useState(false);
  const [showExpandedEditor, setShowExpandedEditor] = useState(false);
  const [expandedInput, setExpandedInput] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const expandedInputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<any>(null);
  const micRef = useRef<HTMLButtonElement>(null);

  const scrollToBottom = useCallback(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, []);

  useEffect(() => { scrollToBottom(); }, [msgs, scrollToBottom]);

  useEffect(() => {
    if (!loadSessionId || initialSent.current || initialPrompt) return;
    let active = true;
    api<{ messages: ConversationMessage[] }>(`/api/conversations/session/messages?id=${encodeURIComponent(loadSessionId)}`)
      .then(d => { if (active) setMsgs((d.messages || []).map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined }))); })
      .catch(e => { if (active) setMsgs([{ id: uid(), role: 'assistant', text: 'Falha ao carregar conversa: ' + friendly(e) }]); });
    return () => { active = false; };
  }, [loadSessionId, loadNonce]);

  useEffect(() => {
    try { localStorage.setItem(draftKey, JSON.stringify({ input: showExpandedEditor ? expandedInput : input })); } catch {}
  }, [draftKey, input, expandedInput, showExpandedEditor]);

  const [streamProgress, setStreamProgress] = useState<any>(null);
  
  const send = useCallback(async (preset?: string) => {
    const draft = (typeof preset === 'string' ? preset : (showExpandedEditor ? expandedInput : input)).trim();
    const text = draft || (attachments.length ? 'Analise os arquivos anexados.' : '');
    if (!text && attachments.length === 0) return;
    if (busy) return;

    if (abortRef.current) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setStreamProgress(null);

    try {
      let total = 0;
      for (const file of attachments) {
        if (!isAllowedFileType(file)) throw new Error(`Tipo de arquivo não suportado: ${file.name}`);
        if (/^\.env(?:\.|$)/i.test(file.name)) throw new Error('Não envie arquivos de credenciais.');
        total += file.size;
        if (total > 50 * 1024 * 1024) throw new Error('Os anexos excedem 50 MB no total.');
      }
      if (ac.signal.aborted) throw new Error('Envio cancelado.');
    } catch (err) {
      setMsgs(m => [...m, { id: uid(), role: 'assistant', text: friendly(err) }]);
      setBusy(false);
      abortRef.current = null;
      return;
    }

    setInput('');
    setExpandedInput('');
    setShowExpandedEditor(false);
    const asstId = uid();
    setMsgs(m => [...m, { id: uid(), role: 'user', text: text + (attachments.length ? '\n\nAnexos: ' + attachments.map(f=>f.name).join(', ') : '') }, { id: asstId, role: 'assistant', text: '', streaming: true }]);
    setAttachments([]);
    setBusy(true);
    setStreamMeta('Preparando provedor...');
    let acc = '';
    const t0 = Date.now();
    try {
      await streamChat(text, mode, model, (e) => {
        if (e.event === 'progress') {
          setStreamMeta(e.data.message);
          setStreamProgress(e.data);
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, meta: e.data.message } : x));
        } else if (e.event === 'tool') {
          setMsgs(m => m.map(x => {
            if (x.id !== asstId) return x;
            const tools = [...(x.tools || [])];
            const idx = tools.findIndex(t => t.name === e.data.name && t.status === 'running');
            if (idx >= 0) tools[idx] = e.data; else tools.push(e.data);
            return { ...x, tools };
          }));
        } else if (e.event === 'chunk') {
          acc += e.data.text;
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, text: acc, meta: `${((Date.now() - t0) / 1000).toFixed(1)}s` } : x));
        } else if (e.event === 'done') {
          setMsgs(m => m.map(x => x.id === asstId ? { ...x, text: e.data.full || acc, streaming: false, meta: `${e.data.provider}/${e.data.model} • ${((Date.now() - t0) / 1000).toFixed(1)}s` } : x));
        } else if (e.event === 'error') {
          throw new Error(e.data.message);
        }
      }, ac.signal, { project, sessionId: loadSessionId }, attachments.map(f => ({ file: f })));
      setMsgs(m => m.map(x => x.id === asstId ? { ...x, streaming: false } : x));
    } catch (err: any) {
      const msg = ac.signal.aborted ? 'Geração cancelada.' : friendly(err);
      setMsgs(m => m.map(x => x.id === asstId ? { ...x, text: x.text || `⚠ ${msg}`, streaming: false, meta: msg } : x));
    } finally {
      setBusy(false);
      abortRef.current = null;
      setStreamMeta('');
      setStreamProgress(null);
    }
  }, [input, expandedInput, showExpandedEditor, attachments, busy, mode, model, project, loadSessionId]);

  useEffect(() => {
    if (!initialPrompt || initialSent.current) return;
    initialSent.current = true;
    onInitialPromptConsumed?.();
    void send(initialPrompt);
  }, [initialPrompt, onInitialPromptConsumed, send]);

  const cancel = useCallback(() => { abortRef.current?.abort(); }, []);

  const handleFiles = useCallback((files: FileList | File[]) => {
    const validFiles = Array.from(files).filter(f => {
      if (/^\.env(?:\.|$)/i.test(f.name)) { alert('Não envie arquivos de credenciais.'); return false; }
      if (!isAllowedFileType(f)) { alert(`Tipo de arquivo não suportado: ${f.name}`); return false; }
      if (f.size > MAX_ATTACHMENT_SIZE) { alert(`Arquivo muito grande: ${f.name} (máx 10MB)`); return false; }
      return true;
    });
    if (files.length === 0) { setAttachments([]); return; }
    setAttachments(prev => { const next = [...prev, ...validFiles]; if(next.reduce((n,f)=>n+f.size,0)>50*1024*1024){alert('Os anexos excedem 50 MB no total.');return prev;} return next; });
  }, []);

  const removeAttachment = useCallback((index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  }, []);

  const toggleMic = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert('Reconhecimento de voz não suportado. Use Chrome/Edge.'); return; }
    if (micOn) { recRef.current?.stop(); return; }
    const rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = true;
    rec.onresult = (e: any) => {
      const transcript = Array.from(e.results).map((r: any) => r[0].transcript).join('');
      if (showExpandedEditor) setExpandedInput(transcript); else setInput(transcript);
    };
    rec.onend = () => setMicOn(false);
    rec.onerror = () => setMicOn(false);
    recRef.current = rec; setMicOn(true); rec.start();
  }, [micOn, showExpandedEditor]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !composing && !e.nativeEvent.isComposing && !showExpandedEditor) {
      e.preventDefault();
      send();
    }
  }, [send, composing, showExpandedEditor]);

  const handleCompositionStart = () => setComposing(true);
  const handleCompositionEnd = () => setComposing(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const ta = inputRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 320) + 'px'; }
  };

  const handleExpandedInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setExpandedInput(e.target.value);
    const ta = expandedInputRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 600) + 'px'; }
  };

  const loadHistory = useCallback(async () => {
    try {
      const d = await api<{ history: ConversationMessage[] }>('/api/ai/history?limit=30');
      if (!d.history.length) { setMsgs([{ id: uid(), role: 'assistant', text: 'Sem histórico salvo ainda.' }]); return; }
      setMsgs(d.history.map(h => ({ id: uid(), role: h.role === 'assistant' ? 'assistant' : 'user', text: h.text, meta: h.model ? `Modelo: ${h.model}` : undefined })));
    } catch (e: any) { setMsgs(m => [...m, { id: uid(), role: 'assistant', text: 'Erro ao carregar histórico: ' + e.message }]); }
  }, []);

  const MODES = ['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'];

  const newSession = async () => {
    const res = await api<{ id: string }>('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Nova conversa' }) });
    return res?.id;
  };

  const attachmentPreviews = useMemo(() => attachments.map((file, idx) => ({
    file,
    idx,
    isImage: file.type.startsWith('image/'),
    preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null
  })), [attachments]);

  useEffect(() => () => { attachmentPreviews.forEach(p => { if (p.preview) URL.revokeObjectURL(p.preview); }); }, [attachmentPreviews]);

  const charCount = (showExpandedEditor ? expandedInput : input).length;
  const lineCount = (showExpandedEditor ? expandedInput : input).split('\n').length;

  return (
    <div className="premium-chat flex flex-col h-full w-full bg-bg-deep">
      {/* Messages */}
      <div ref={boxRef} className="premium-messages flex-1 overflow-auto px-4 py-4 space-y-4 min-h-0" style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
        {msgs.length === 0 ? (
          <WelcomeScreen onPick={send} onNewSession={() => { if (!busy) { if (onNewSession) void onNewSession(); else void newSession().then(() => setMsgs([])).catch(e => setMsgs([{ id: uid(), role: 'assistant', text: friendly(e) }])); } }} onOpenProject={onOpenProject} />
        ) : (
          msgs.map(m => <Bubble key={m.id} msg={m} onRetry={() => { const previous=msgs.slice(0,msgs.findIndex(x=>x.id===m.id)).reverse().find(x=>x.role==='user'); if(previous) setInput(previous.text); inputRef.current?.focus(); }} />)
        )}
        {busy && <StreamingIndicator meta={streamMeta} progress={streamProgress} />}
      </div>

      {/* Composer */}
      <div className="premium-composer-wrap"><Composer
        input={input}
        setInput={setInput}
        expandedInput={expandedInput}
        setExpandedInput={setExpandedInput}
        showExpandedEditor={showExpandedEditor}
        setShowExpandedEditor={setShowExpandedEditor}
        attachments={attachments}
        attachmentPreviews={attachmentPreviews}
        removeAttachment={removeAttachment}
        handleFiles={handleFiles}
        dragActive={dragActive}
        setDragActive={setDragActive}
        micOn={micOn}
        toggleMic={toggleMic}
        busy={busy}
        cancel={cancel}
        send={() => { void send(); }}
        onModeChange={onModeChange}
        onModelChange={onModelChange}
        mode={mode}
        model={model}
        showModelSelect={showModelSelect}
        setShowModelSelect={setShowModelSelect}
        showModeSelect={showModeSelect}
        setShowModeSelect={setShowModeSelect}
        loadHistory={loadHistory}
        charCount={charCount}
        lineCount={lineCount}
        streamMeta={streamMeta}
        progress={streamProgress}
        MODES={MODES}
        onKeyDown={handleKeyDown}
        handleInputChange={handleInputChange}
        handleExpandedInputChange={handleExpandedInputChange}
        handleCompositionStart={handleCompositionStart}
        handleCompositionEnd={handleCompositionEnd}
        inputRef={inputRef}
        expandedInputRef={expandedInputRef}
        micRef={micRef}
        composerSettings={composerSettings}
      /></div>
    </div>
  );
}

function WelcomeScreen({ onPick, onNewSession, onOpenProject }: { onPick: (s: string) => void; onNewSession: () => void; onOpenProject?: () => void }) {
  return (
    <div className="premium-home min-h-full flex flex-col items-center justify-center gap-6 p-6" style={{ maxWidth: '900px', width: '100%' }}>
      <div className="logo-tech" style={{ width: '72px', height: '72px', borderRadius: 'var(--radius-xl)' }} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: '44px', height: '44px' }}>
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      </div>
      
      <div className="text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-pure" style={{ letterSpacing: '-0.045em' }}>Como posso ajudar?</h1>
        <p className="text-lg text-text-secondary mt-2 max-w-xl">Assistente de inteligência artificial autônoma para desenvolvimento, criação e automação.</p>
      </div>

      <div className="flex flex-wrap gap-3 justify-center max-w-xl w-full">
        <button className="btn-primary px-6 py-3 text-base" onClick={onNewSession}><Plus size={18} className="mr-2" /> Nova Conversa</button>
        <button className="btn-secondary px-6 py-3 text-base" onClick={onOpenProject} disabled={!onOpenProject}><FileText size={18} className="mr-2" /> Abrir Projeto</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-3xl">
        {SUGGESTIONS.map((item, i) => (
          <button key={i} onClick={() => onPick(item.prompt)} className="card-hover p-5 text-left group border border-border-default/50" style={{ background: 'var(--bg-panel)' }}>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl flex-center group-hover:scale-110 transition-transform" style={{ background: 'rgba(139, 92, 246, 0.15)', color: 'var(--purple-400)' }}>{item.icon}</div>
              <div className="flex-1 text-left">
                <div className="font-semibold text-text-primary">{item.label}</div>
                <div className="text-[12px] text-text-muted">{item.desc}</div>
              </div>
            </div>
          </button>
        ))}
      </div>

      <div className="mt-4 text-text-dim text-sm flex-gap-2">
        <span>v10.2</span><span className="text-border-strong">·</span><span className="badge badge-purple">AUTO FREE</span><span className="text-border-strong">·</span><span>Autonomous Intelligence Studio</span>
      </div>
    </div>
  );
}

function StreamingIndicator({ meta, progress }: { meta: string; progress?: any }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = progress?.elapsedMs ? Date.now() - progress.elapsedMs : Date.now();
    const interval = setInterval(() => setElapsed(Date.now() - start), 1000);
    return () => clearInterval(interval);
  }, [progress?.elapsedMs]);
  
  return (
    <div className="animate-slide-up px-4 py-3" style={{ background: 'rgba(139, 92, 246, 0.08)', borderTop: '1px solid rgba(139, 92, 246, 0.2)' }}>
      <div className="flex items-center gap-3 text-sm text-text-muted">
        <div className="think-dots"><span></span><span></span><span></span></div>
        <span className="text-purple-400 font-mono">{meta || 'Processando...'}</span>
        {progress && (
          <>
            {progress.currentTool && (
              <span className="text-amber-400 font-mono">[{progress.currentTool}]</span>
            )}
            {progress.stepIndex !== undefined && progress.totalSteps && (
              <span className="text-text-dim font-mono">({progress.stepIndex}/{progress.totalSteps})</span>
            )}
            {progress.agent && (
              <span className="text-text-dim">• {progress.agent}</span>
            )}
            <span className="text-text-dim font-mono ml-auto">{(elapsed / 1000).toFixed(1)}s</span>
          </>
        )}
      </div>
    </div>
  );
}

interface ToolCall {
  name: string;
  args: Record<string, any>;
  result?: any;
  status: 'pending' | 'running' | 'success' | 'error';
  duration?: number;
}

function ToolCard({ tool }: { tool: ToolCall }) {
  const [expanded, setExpanded] = useState(false);
  const statusColors = {
    pending: 'text-text-dim border-border-default/50 bg-bg-elevated/50',
    running: 'text-amber-400 border-amber-500/30 bg-amber-500/10 animate-pulse',
    success: 'text-success border-success/30 bg-success/10',
    error: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
  };
  const statusIcons = {
    pending: <Clock size={14} />,
    running: <Loader2 size={14} className="animate-spin" />,
    success: <CheckCircle size={14} />,
    error: <AlertTriangle size={14} />,
  };
  const toolIcons: Record<string, React.ReactNode> = {
    shell: <TerminalIcon size={14} />,
    file_read: <FileText size={14} />,
    file_write: <FileText size={14} />,
    file_edit: <FileText size={14} />,
    glob: <FolderOpen size={14} />,
    grep: <Search size={14} />,
    task: <Layers size={14} />,
    web_search: <Globe size={14} />,
    web_fetch: <Globe size={14} />,
    todo_write: <CheckCircle size={14} />,
    todo_read: <CheckCircle size={14} />,
    lsp: <Code size={14} />,
    patch: <Wrench size={14} />,
    read_file: <FileText size={14} />,
    write_file: <FileText size={14} />,
    edit_file: <FileText size={14} />,
    list_directory: <FolderOpen size={14} />,
    search_code: <Search size={14} />,
    run_command: <TerminalIcon size={14} />,
    run_tests: <TestTube size={14} />,
    git_status: <GitBranch size={14} />,
    git_diff: <GitBranch size={14} />,
    git_log: <GitBranch size={14} />,
    git_branch: <GitBranch size={14} />,
    git_commit: <GitBranch size={14} />,
    find_files: <Search size={14} />,
    read_json: <FileText size={14} />,
    write_json: <FileText size={14} />,
    apply_patch: <Wrench size={14} />,
    file_exists: <FileText size={14} />,
    file_info: <Info size={14} />,
    copy_file: <Copy size={14} />,
    move_file: <ArrowRight size={14} />,
    delete_file: <Trash2 size={14} />,
    mkdir: <FolderOpen size={14} />,
  };

  const Icon = toolIcons[tool.name] || <Box size={14} />;
  const baseClass = statusColors[tool.status];

  return (
    <div className={`tool-card ${baseClass} border rounded-lg p-3 my-2 transition-all`} style={{ borderRadius: 'var(--radius-md)' }}>
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center bg-bg-elevated border border-border-default/50">
          {Icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm font-mono">{tool.name}</span>
            {statusIcons[tool.status]}
            {tool.duration && <span className="text-[10px] text-text-dim font-mono ml-auto">{tool.duration.toFixed(1)}s</span>}
          </div>
          <div className="mt-1 text-[11px] text-text-muted font-mono truncate">
            {JSON.stringify(tool.args || {}).slice(0, 120)}{JSON.stringify(tool.args || {}).length > 120 ? '...' : ''}
          </div>
          {expanded && tool.result !== undefined && (
            <div className="mt-2 pt-2 border-t border-border-default/50">
              <div className="text-[10px] text-text-dim mb-1">Resultado:</div>
              <pre className="text-[10px] bg-bg-deep p-2 rounded overflow-auto max-h-40 font-mono text-text-muted">
                {typeof tool.result === 'string' ? tool.result : JSON.stringify(tool.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-text-dim hover:text-white p-1 flex-shrink-0"
          title={expanded ? 'Recolher' : 'Expandir'}
        >
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>
    </div>
  );
}

function Bubble({ msg, onRetry }: { msg: ChatMessage; onRetry: (preset?: string) => void }) {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === 'user';
  const tools = msg.tools || [];

  return (
    <div className={`flex animate-in ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`message-bubble ${isUser ? 'user' : 'assistant'} max-w-[85%] lg:max-w-[70%] xl:max-w-[60%] `} style={{ borderRadius: 'var(--radius-xl)' }}>
        <div className="studio-message-label">
          <span className="studio-message-avatar" style={{ 
            background: isUser ? 'linear-gradient(145deg, #4a405b, #3a304b)' : 'linear-gradient(145deg, #a65af3, #6424b8)'
          }}>
            {isUser ? 'U' : 'W'}
          </span>
          <strong>{isUser ? 'Você' : 'WALKER IA'}</strong>
        </div>
        {!isUser && msg.streaming && !msg.text ? (
          <div className="flex items-center gap-2 text-text-muted text-sm px-1">
            <div className="think-dots"><span></span><span></span><span></span></div>
            <span>{msg.meta || 'Preparando provedor...'}</span>
          </div>
        ) : (
          <>
            <div className="md-body px-1">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code: ({ node, children, ...props }: any) => {
                      const isInline = (node as any).parent?.type !== 'pre';
                      if (isInline) {
                        return <code {...props} className="inline-code">{String(children || '')}</code>;
                      }
                      const lang = (node as any).lang || 'text';
                      const codeStr = Array.isArray(children) ? children.join('') : String(children || '').replace(/\n$/, '');
                      return (
                        <div className="code-block my-2" {...props}>
                          <div className="code-block-header">
                            <span className="code-block-lang">{lang || 'text'}</span>
                            <div className="code-block-actions">
                              <button onClick={() => { navigator.clipboard.writeText(codeStr); setCopied(true); setTimeout(() => setCopied(false), 2000); }} title="Copiar">
                                <Copy size={13} /> {copied ? 'Copiado!' : 'Copiar'}
                              </button>
                              <button className="btn-ghost btn-sm" title="Expandir"><Maximize2 size={13} /></button>
                              <button className="btn-ghost btn-sm" title="Abrir no Editor"><Code size={13} /></button>
                            </div>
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
          </>
        )}
        {tools.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-border-default/50 pt-3">
                <div className="flex items-center gap-2 text-[11px] text-text-dim">
                  <ZapIcon size={13} className="text-purple-400" />
                  <span className="font-medium">Ferramentas executadas ({tools.length})</span>
                </div>
                {tools.map((t, i) => <ToolCard key={i} tool={t} />)}
              </div>
            )}
        {!isUser && msg.text && (
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border-default/50">
            <span className="text-[11px] text-text-dim font-mono">{msg.meta || ''}</span>
            <div className="flex items-center gap-2">
              <button onClick={() => { navigator.clipboard.writeText(msg.text); }} className="text-text-dim hover:text-purple-400 flex items-center gap-1 text-[11px] transition-colors" title="Copiar resposta">
                <Copy size={12} /> Copiar
              </button>
              <button onClick={() => onRetry()} className="text-text-dim hover:text-purple-400 flex items-center gap-1 text-[11px] transition-colors" title="Editar a mensagem anterior">
                <RotateCcw size={12} /> Editar pedido
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ComposerProps {
  onModeChange?: (mode: string) => void; onModelChange?: (model: string) => void;
  input: string; setInput: (v: string) => void;
  expandedInput: string; setExpandedInput: (v: string) => void;
  showExpandedEditor: boolean; setShowExpandedEditor: (v: boolean) => void;
  attachments: File[]; attachmentPreviews: any[]; removeAttachment: (idx: number) => void;
  handleFiles: (files: FileList | File[]) => void;
  dragActive: boolean; setDragActive: (v: boolean) => void;
  micOn: boolean; toggleMic: () => void;
  busy: boolean; cancel: () => void; send: () => void;
  mode: string; model: string;
  showModelSelect: boolean; setShowModelSelect: (v: boolean) => void;
  showModeSelect: boolean; setShowModeSelect: (v: boolean) => void;
  loadHistory: () => void;
  charCount: number; lineCount: number;
  streamMeta: string;
  progress: any;
  MODES: string[];
  onKeyDown: (e: React.KeyboardEvent) => void;
  handleInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handleExpandedInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handleCompositionStart: () => void; handleCompositionEnd: (e: React.CompositionEvent) => void;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  expandedInputRef: React.RefObject<HTMLTextAreaElement>;
  micRef: React.RefObject<HTMLButtonElement>;
  composerSettings?: { fontSize: number; lineHeight: number; tabSize: number; wordWrap: boolean; minimap: boolean; autoSave: boolean };
}

function Composer({
  input, setInput, expandedInput, setExpandedInput, showExpandedEditor, setShowExpandedEditor,
  attachments, attachmentPreviews, removeAttachment, handleFiles, dragActive, setDragActive,
  micOn, toggleMic, busy, cancel, send, mode, model, showModelSelect, setShowModelSelect,
  showModeSelect, setShowModeSelect, loadHistory, charCount, lineCount, streamMeta,
  MODES, onModeChange, onModelChange, onKeyDown, handleInputChange, handleExpandedInputChange, handleCompositionStart,
  handleCompositionEnd, inputRef, expandedInputRef, micRef, composerSettings
}: ComposerProps) {
  const activeInput = showExpandedEditor ? expandedInput : input;
  const [elapsedTime, setElapsedTime] = useState(0);
  const [progress, setProgress] = useState<any>(null);

  useEffect(() => {
    if (busy) {
      const start = Date.now();
      const interval = setInterval(() => setElapsedTime(Date.now() - start), 1000);
      return () => clearInterval(interval);
    } else {
      setElapsedTime(0);
    }
  }, [busy]);

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setDragActive(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setDragActive(false); };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setDragActive(false); if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files); };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (e.clipboardData.files.length) { e.preventDefault(); handleFiles(e.clipboardData.files); }
  };

  if (showExpandedEditor) {
    return (
      <div className="composer-expanded" onKeyDown={(e) => { if (e.key === 'Escape') (setInput(expandedInput), setShowExpandedEditor(false)); if (e.ctrlKey && e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-border-default bg-bg-elevated/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button onClick={() => (setInput(expandedInput), setShowExpandedEditor(false))} className="btn-ghost btn-sm" title="Fechar (Esc)"><MinimizeIcon size={16} /> Fechar Editor</button>
            <div className="flex items-center gap-2 text-text-muted text-sm">
              <span className="font-mono">{charCount} chars</span>
              <span className="divider-v h-5"></span>
              <span className="font-mono">{lineCount} linhas</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button onClick={() => setShowModelSelect(!showModelSelect)} className="flex items-center gap-1.5 px-3 py-2 bg-panel border border-border-default rounded-lg text-sm text-text-muted hover:border-purple-500/50 hover:text-white transition-colors" style={{ borderRadius: 'var(--radius-md)' }}>
                <Brain size={14} className="text-purple-400" />
                <span className="font-medium max-w-[140px] truncate">{model === 'auto' ? 'Automático' : model}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModelSelect && <ModelDropdown model={model} onSelect={(m) => { onModelChange?.(m); setShowModelSelect(false); }} />}
            </div>
            <div className="relative">
              <button onClick={() => setShowModeSelect(!showModeSelect)} className="flex items-center gap-1.5 px-3 py-2 bg-panel border border-border-default rounded-lg text-sm text-text-muted hover:border-purple-500/50 hover:text-white transition-colors" style={{ borderRadius: 'var(--radius-md)' }}>
                <Zap size={14} className="text-amber-400" />
                <span className="hidden sm:inline font-medium max-w-[100px] truncate">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModeSelect && <ModeDropdown mode={mode} onSelect={(m) => { onModeChange?.(m); setShowModeSelect(false); }} />}
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col p-4 overflow-hidden">
          {attachments.length > 0 && (
            <div className="mb-3 p-3 bg-bg-elevated/50 border border-border-default rounded-lg max-h-40 overflow-auto" style={{ borderRadius: 'var(--radius-md)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-text-primary">Anexos ({attachments.length})</span>
                <button onClick={() => handleFiles([])} className="text-text-dim hover:text-rose-400 text-sm">Limpar todos</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {attachmentPreviews.map(({ file, idx, isImage, preview }) => (
                  <div key={idx} className="flex items-center gap-2 px-3 py-2 bg-panel border border-border-default rounded-lg" style={{ borderRadius: 'var(--radius-md)' }}>
                    {isImage ? <img src={preview} alt={file.name} className="w-10 h-10 rounded object-cover" /> : <FileText size={16} className="text-text-dim" />}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{file.name}</div>
                      <div className="text-[11px] text-text-muted">{formatFileSize(file.size)} • {file.type || 'arquivo'}</div>
                    </div>
                    <button onClick={() => removeAttachment(idx)} className="text-text-dim hover:text-rose-400 p-1"><Trash2 size={14} /></button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <textarea
            ref={expandedInputRef}
            value={expandedInput}
            onChange={handleExpandedInputChange}
            onKeyDown={onKeyDown}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            onPaste={handlePaste}
            placeholder="Editor expandido — Ctrl+Enter para enviar, Esc para fechar sem perder conteúdo"
            className="flex-1 input-lg resize-none bg-bg-base/80 placeholder:text-text-dim font-mono text-base" style={{ minHeight: '300px', maxHeight: '600px', fontSize: composerSettings?.fontSize || 14, lineHeight: composerSettings?.lineHeight || 1.6 }}
            spellCheck={false}
            aria-label="Prompt expandido"
          />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t border-border-default bg-bg-elevated/80 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <button onClick={toggleMic} className={`btn-ghost ${micOn ? 'active text-rose-400 animate-pulse' : ''}`} title={micOn ? 'Parar ditado' : 'Ditar (pt-BR)'}><Mic2 size={18} /></button>
            <label className="btn-ghost" title="Anexar arquivos"><PaperclipIcon size={18} /><input type="file" multiple className="hidden" onChange={e => e.target.files && handleFiles(e.target.files)} /></label>
          </div>
          <div className="flex items-center gap-3">
            {busy ? (
              <button onClick={cancel} className="btn-danger px-6 gap-2" style={{ minHeight: '36px' }}><X size={16} /> <span>Cancelar</span></button>
            ) : (
              <button onClick={() => send()} className="btn-primary px-6 gap-2" style={{ minHeight: '36px' }}><Send size={16} /> <span>Enviar (Ctrl+Enter)</span></button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`composer ${dragActive ? 'border-purple-500/50 bg-purple-500/5' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onPaste={handlePaste}
    >
      {attachments.length > 0 && (
        <div className="px-4 py-2 border-b border-border-default/50 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] text-text-muted font-medium shrink-0">Anexos:</span>
          {attachmentPreviews.map(({ file, idx, isImage, preview }) => (
            <div key={idx} className="flex items-center gap-1.5 px-2 py-1 bg-panel border border-border-default rounded-lg shrink-0" style={{ borderRadius: 'var(--radius-md)' }}>
              {isImage ? <img src={preview} alt={file.name} className="w-6 h-6 rounded object-cover" /> : <FileText size={12} className="text-text-dim" />}
              <span className="text-[11px] truncate max-w-[150px]">{file.name}</span>
              <span className="text-[10px] text-text-dim">{formatFileSize(file.size)}</span>
              <button onClick={() => removeAttachment(idx)} className="text-text-dim hover:text-rose-400 p-0.5"><Trash2 size={12} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col p-3">
        <div className="studio-composer-input flex items-end gap-2">
          <div className="flex-1 min-w-0 relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={onKeyDown}
              onCompositionStart={handleCompositionStart}
              onCompositionEnd={handleCompositionEnd}
              onPaste={handlePaste}
              placeholder="Converse com o WALKER IA... (Enter envia, Shift+Enter quebra linha, clique no ícone de expandir para editor maior)"
              className="input resize-none bg-transparent placeholder:text-text-dim font-sans text-base w-full" style={{ minHeight: '44px', maxHeight: '160px', fontSize: composerSettings?.fontSize || 14, lineHeight: composerSettings?.lineHeight || 1.6, borderRadius: 'var(--radius-md)', padding: '10px 12px' }}
              spellCheck={false}
              aria-label="Mensagem"
              rows={1}
            />
            {dragActive && (
              <div className="absolute inset-0 bg-purple-500/10 border-2 border-dashed border-purple-500/50 rounded-xl flex items-center justify-center pointer-events-none animate-pulse" style={{ borderRadius: 'var(--radius-xl)' }}>
                <span className="text-purple-400 font-medium">Solte os arquivos aqui</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => (setExpandedInput(input), setShowExpandedEditor(true))} className="btn-ghost p-2" title="Expandir editor (para prompts longos)"><Maximize2 size={18} /></button>
            <button onClick={toggleMic} ref={micRef} className={`btn-ghost p-2 ${micOn ? 'active text-rose-400 animate-pulse' : ''}`} title={micOn ? 'Parar ditado' : 'Ditar (pt-BR)'}><Mic2 size={18} /></button>
            <label className="btn-ghost p-2" title="Anexar arquivos"><PaperclipIcon size={18} /><input type="file" multiple accept="image/*,.txt,.js,.ts,.py,.lua,.luau,.json,.html,.css,.md,.log" className="hidden" onChange={e => e.target.files && handleFiles(e.target.files)} /></label>
          </div>
        </div>

        <div className="flex items-center justify-between mt-2 pt-2 border-t border-border-default/50">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <button onClick={() => setShowModeSelect(!showModeSelect)} className="flex items-center gap-1.5 px-3 py-2 bg-panel border border-border-default rounded-lg text-sm text-text-muted hover:border-purple-500/50 hover:text-white transition-colors" style={{ borderRadius: 'var(--radius-md)' }}>
                <Zap size={14} className="text-amber-400" />
                <span className="hidden sm:inline font-medium max-w-[100px] truncate">{mode === 'AUTOFREE' ? 'AUTO FREE' : mode}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModeSelect && <ModeDropdown mode={mode} onSelect={(m) => { onModeChange?.(m); setShowModeSelect(false); }} />}
            </div>
            <div className="relative hidden md:block">
              <button onClick={() => setShowModelSelect(!showModelSelect)} className="flex items-center gap-1.5 px-3 py-2 bg-panel border border-border-default rounded-lg text-sm text-text-muted hover:border-purple-500/50 hover:text-white transition-colors" style={{ borderRadius: 'var(--radius-md)' }}>
                <Brain size={14} className="text-purple-400" />
                <span className="font-medium max-w-[140px] truncate">{model === 'auto' ? 'Automático' : model}</span>
                <ChevronDown size={12} className="text-text-dim" />
              </button>
              {showModelSelect && <ModelDropdown model={model} onSelect={(m) => { onModelChange?.(m); setShowModelSelect(false); }} />}
            </div>
            <button onClick={loadHistory} className="btn-ghost p-2" title="Histórico de conversas"><History size={18} /></button>
            <span className="text-[11px] text-text-dim font-mono hidden sm:block">{charCount} chars · {lineCount} linhas</span>
          </div>

          <div className="flex items-center gap-2">
            {busy ? (
              <button onClick={cancel} className="btn-danger px-5 gap-2" style={{ minHeight: '36px' }}><X size={15} /> <span className="hidden sm:inline">Parar</span></button>
            ) : (
              <button onClick={() => send()} className="btn-primary px-5 gap-2" style={{ minHeight: '36px' }}><Send size={15} /> <span className="hidden sm:inline">Enviar</span></button>
            )}
          </div>
        </div>

        {busy && (
          <div className="mt-2 px-1 animate-slide-down">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <div className="think-dots"><span></span><span></span><span></span></div>
              <span className="text-purple-400 font-mono">{streamMeta || 'Processando...'}</span>
              {progress?.currentTool && (
                <span className="text-amber-400 font-mono">[{progress.currentTool}]</span>
              )}
              {progress?.stepIndex !== undefined && progress?.totalSteps && (
                <span className="text-text-dim font-mono">({progress.stepIndex}/{progress.totalSteps})</span>
              )}
              {progress?.agent && (
                <span className="text-text-dim">• {progress.agent}</span>
              )}
              <span className="text-text-dim font-mono ml-auto">{(elapsedTime / 1000).toFixed(1)}s</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ModeDropdown({ mode, onSelect }: { mode: string; onSelect: (m: string) => void }) {
  return (
    <div className="absolute bottom-full left-0 mb-1.5 w-[180px] dropdown animate-slide-up" style={{ borderRadius: 'var(--radius-md)' }}>
      {['AUTOFREE', 'AUTO', 'FAST', 'SMART', 'PRO', 'ULTRA', 'AUTONOMOUS', 'GAME_DEV', 'MULTI_AGENT'].map(m => (
        <button key={m} onClick={() => onSelect(m)} className={`dropdown-item ${mode === m ? 'bg-purple-600/10 text-purple-300' : ''}`}>
          {m === 'AUTOFREE' ? 'AUTO FREE' : m}
        </button>
      ))}
    </div>
  );
}

function ModelDropdown({ model, onSelect }: { model: string; onSelect: (m: string) => void }) {
  return (
    <div className="absolute bottom-full right-0 mb-1.5 w-[220px] dropdown animate-slide-up" style={{ borderRadius: 'var(--radius-md)' }}>
      <button onClick={() => onSelect('auto')} className={`dropdown-item ${model === 'auto' ? 'bg-purple-600/10 text-purple-300' : ''}`}>Automático</button>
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