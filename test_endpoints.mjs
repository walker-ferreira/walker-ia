const token = 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';

const endpoints = [
  '/api/audit?limit=10',
  '/api/agents/pool',
  '/api/shared-memory',
  '/api/tasks/recovery',
  '/api/stop'
];

for (const ep of endpoints) {
  const method = ep === '/api/stop' ? 'POST' : 'GET';
  const res = await fetch('http://127.0.0.1:3750' + ep, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Walker-Token': token },
    body: method === 'POST' ? JSON.stringify({}) : undefined
  });
  console.log('===', ep, '===');
  console.log('Status:', res.status);
  console.log(await res.text());
  console.log('');
}