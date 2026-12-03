import fs from 'node:fs';
const tok = fs.readFileSync('data/.walker_token', 'utf8').trim();
const H = { 'X-Walker-Token': tok };
const r = await fetch('http://127.0.0.1:3750/', { headers: H });
const html = await r.text();
console.log('INDEX status', r.status, 'len', html.length);
console.log('hasRoot', html.includes('id="root"'));
console.log('scriptSrc', (html.match(/src="([^"]+)"/) || [])[1]);
console.log('tokenMeta', html.includes('walker-token'));
const src = (html.match(/src="([^"]+)"/) || [])[1];
if (src) {
  const a = await fetch('http://127.0.0.1:3750' + src, { headers: H });
  const body = await a.text();
  console.log('ASSET', src, 'status', a.status, 'ctype', a.headers.get('content-type'), 'len', body.length, 'isHTML', body.trim().startsWith('<'));
}