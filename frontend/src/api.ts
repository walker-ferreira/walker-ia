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

export type Attachment = {
  file: File;
  preview?: string;
  base64?: string;
};

export async function streamChat(
  message: string,
  mode: string,
  model: string,
  onEvent: (e: ChatEvent) => void,
  signal?: AbortSignal,
  context?: { project?: string; sessionId?: string | null },
  attachments?: Attachment[]
): Promise<void> {
  const isMultipart = attachments && attachments.length > 0;
  const body = isMultipart ? createFormData(message, mode, model, context, attachments) : JSON.stringify({ message, mode, model, ...context });
  const headers: Record<string, string> = { 'X-Walker-Token': TOKEN };
  if (!isMultipart) headers['Content-Type'] = 'application/json';
  
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    headers,
    body,
    signal
  });
  if (!res.ok || !res.body) { const error = await res.json().catch(() => ({})); throw new Error(error.error || `HTTP ${res.status}`); }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let completed = false;
  try {
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    buf = buf.replace(/\r\n/g, '\n');
    const parts = buf.split('\n\n');
    buf = parts.pop() || '';
    for (const part of parts) {
      const ev = (part.match(/event: (.*)/) || [])[1] as ChatEvent['event'];
      const dm = part.match(/data: (.*)/);
      if (!dm) continue;
      let data: any;
      try { data = JSON.parse(dm[1]); } catch { continue; }
      if (ev === 'done') completed = true;
      if (ev === 'error') throw new Error(data.message || 'Falha na execução');
      if (ev) onEvent({ event: ev, data } as ChatEvent);
    }
  }
  if (!completed) throw new Error('Conexão encerrada antes da conclusão. Confira os logs antes de reenviar.');
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

function createFormData(message: string, mode: string, model: string, context: any, attachments: Attachment[]): FormData {
  const form = new FormData();
  form.append('message', message);
  form.append('mode', mode);
  form.append('model', model);
  if (context?.project) form.append('project', context.project);
  if (context?.sessionId) form.append('sessionId', context.sessionId);
  for (const att of attachments) {
    form.append('files', att.file, att.file.name);
  }
  return form;
}
