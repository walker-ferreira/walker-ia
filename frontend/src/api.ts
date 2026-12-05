const TOKEN = (document.querySelector('meta[name="walker-token"]')?.getAttribute('content') || '').trim();

export function getToken() { return TOKEN; }

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'X-Walker-Token': TOKEN, ...(options.headers as any) };
  if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export type ChatEvent =
  | { event: 'progress'; data: { stage: string; message: string } }
  | { event: 'chunk'; data: { text: string } }
  | { event: 'done'; data: { model: string; provider: string; full: string } }
  | { event: 'tool'; data: { name: string; args: Record<string, any>; status: 'running' | 'success' | 'error'; result?: any } }
  | { event: 'error'; data: { message: string } };

export async function streamChat(
  message: string,
  mode: string,
  model: string,
  onEvent: (e: ChatEvent) => void,
  signal?: AbortSignal,
  context?: { project?: string; sessionId?: string | null }
): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Walker-Token': TOKEN },
    body: JSON.stringify({ message, mode, model, ...context }),
    signal
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split('\n\n');
    buf = parts.pop() || '';
    for (const part of parts) {
      const ev = (part.match(/event: (.*)/) || [])[1] as ChatEvent['event'];
      const dm = part.match(/data: (.*)/);
      if (!dm) continue;
      let data: any;
      try { data = JSON.parse(dm[1]); } catch { continue; }
      if (ev) onEvent({ event: ev, data } as ChatEvent);
    }
  }
}