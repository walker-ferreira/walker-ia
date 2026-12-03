import { useEffect, useRef } from 'react';
import { Terminal } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

export default function TerminalView() {
  const ref = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  useEffect(() => {
    if (!ref.current || termRef.current) return;
    const t = new Terminal({ convertEol: false, fontSize: 12, fontFamily: 'JetBrains Mono, Consolas, monospace', theme: { background: '#0a0a0f', foreground: '#c8d0e0', cursor: '#a855f7' } });
    const fit = new FitAddon();
    t.loadAddon(fit);
    t.open(ref.current);
    try { fit.fit(); } catch {}
    t.writeln('WALKER IA 8.1 - terminal integrado (xterm.js)');
    termRef.current = t;
    return () => { try { t.dispose(); } catch {} termRef.current = null; };
  }, []);
  return <div ref={ref} className="h-full w-full bg-bg p-1" />;
}