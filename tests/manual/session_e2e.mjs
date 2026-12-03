import fs from 'node:fs';
const tok = fs.readFileSync('data/.walker_token', 'utf8').trim();
const H = { 'Content-Type': 'application/json', 'X-Walker-Token': tok };
const B = 'http://127.0.0.1:3750';
const j = async (p, o) => { const r = await fetch(B + p, { headers: H, ...o }); return r.json(); };

const created = await j('/api/conversations/session/new', { method: 'POST', body: JSON.stringify({ title: 'Teste Noturno' }) });
console.log('criou sessao:', created.id ? 'OK' : 'FALHA', created.id);
const id = created.id;

// envia mensagem via stream (registra conversa)
const r = await fetch(B + '/api/chat/stream', { method: 'POST', headers: H, body: JSON.stringify({ message: 'Responda so: teste sessao', mode: 'AUTOFREE' }) });
const rd = r.body.getReader(); const dec = new TextDecoder();
while (true) { const { done, value } = await rd.read(); if (done) break; }
console.log('stream concluido');

const msgs = await j('/api/conversations/session/messages?id=' + id);
console.log('mensagens na sessao:', (msgs.messages || []).length);

const list = await j('/api/conversations/sessions');
const found = (list.sessions || []).find(s => s.id === id);
console.log('sessao listada:', found ? 'OK' : 'FALHA', found?.title, 'msgs=' + found?.messages);

const ren = await j('/api/conversations/session/rename', { method: 'POST', body: JSON.stringify({ id, title: 'Renomeada' }) });
console.log('renomeou:', ren.ok ? 'OK' : 'FALHA');

const del = await j('/api/conversations/session/delete', { method: 'POST', body: JSON.stringify({ id }) });
console.log('excluiu:', del.ok ? 'OK' : 'FALHA');

const after = await j('/api/conversations/sessions');
console.log('sessao removida:', (after.sessions || []).find(s => s.id === id) ? 'AINDA EXISTE' : 'OK');