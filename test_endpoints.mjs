import fs from 'fs';
import http from 'http';

const token = fs.readFileSync('data/.walker_token', 'utf-8').trim();

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const options = {
      hostname: '127.0.0.1',
      port: 3750,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-Walker-Token': token,
        'Content-Length': Buffer.byteLength(data)
      }
    };
    const req = http.request(options, (res) => {
      let chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString()) });
        } catch (e) {
          resolve({ status: res.statusCode, data: Buffer.concat(chunks).toString() });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function test() {
  // Test luau-analyze validation
  console.log('Testing luau-analyze validation...');
  const r1 = await request('POST', '/api/game/validate', {
    code: '--!strict\nlocal function test()\n\tprint("hello")\nend\nreturn test'
  });
  console.log('Validation result:', JSON.stringify(r1, null, 2));

  // Test game engines
  console.log('\nTesting game engines...');
  const r2 = await request('GET', '/api/game/engines');
  console.log('Engines:', JSON.stringify(r2, null, 2));

  // Test creative tools
  console.log('\nTesting creative tools...');
  const r3 = await request('GET', '/api/creative/tools');
  console.log('Tools:', JSON.stringify(r3, null, 2));

  // Test PBR texture
  console.log('\nTesting PBR texture...');
  const r4 = await request('POST', '/api/creative/process-image', { op: 'pbr_texture', type: 'metal', size: 256, seed: 42 });
  console.log('PBR:', JSON.stringify(r4, null, 2));

  // Test 3D model
  console.log('\nTesting 3D model...');
  const r5 = await request('POST', '/api/creative/3d', { shape: 'cube' });
  console.log('3D:', JSON.stringify(r5, null, 2));

  // Test assets list
  console.log('\nTesting assets list...');
  const r6 = await request('GET', '/api/creative/assets');
  console.log('Assets:', JSON.stringify(r6, null, 2));
}

test().catch(console.error);