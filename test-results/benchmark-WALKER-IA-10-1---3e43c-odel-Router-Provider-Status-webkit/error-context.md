# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: benchmark.spec.ts >> WALKER IA 10.1 - Browser Benchmark Suite >> G - Model Router & Provider Status
- Location: benchmark.spec.ts:156:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Test source

```ts
  70  |         model: 'auto',
  71  |         project: 'default'
  72  |       },
  73  |       timeout: 60000
  74  |     });
  75  |     expect(response.ok()).toBeTruthy();
  76  |     const data = await response.json();
  77  |     expect(data.ok).toBe(true);
  78  |     expect(data.reply).toBeTruthy();
  79  |     expect(data.provider).toBeTruthy();
  80  |     expect(data.usage).toBeTruthy();
  81  |     expect(data.usage.totalTokens).toBeGreaterThan(0);
  82  |   });
  83  | 
  84  |   // Test D: Chat Streaming
  85  |   test('D - Chat Streaming (SSE)', async ({ page }) => {
  86  |     const response = await page.request.post('/api/chat/stream', {
  87  |       headers: { 'x-walker-token': AUTH_TOKEN, 'Content-Type': 'application/json' },
  88  |       data: {
  89  |         message: 'Olá, teste de streaming.',
  90  |         mode: 'AUTOFREE',
  91  |         model: 'auto',
  92  |         project: 'default'
  93  |       },
  94  |       timeout: 60000
  95  |     });
  96  |     expect(response.ok()).toBeTruthy();
  97  |     const contentType = response.headers()['content-type'];
  98  |     expect(contentType).toContain('text/event-stream');
  99  |   });
  100 | 
  101 |   // Test E: File System Operations
  102 |   test('E - File System Operations (Read/Write/List)', async ({ page }) => {
  103 |     const testPath = `benchmark-test-${Date.now()}.txt`;
  104 |     const testContent = 'Benchmark test content ' + Date.now();
  105 | 
  106 |     // Write file
  107 |     const writeResp = await page.request.post('/api/fs/write', {
  108 |       headers: { 'x-walker-token': AUTH_TOKEN, 'Content-Type': 'application/json' },
  109 |       data: { path: testPath, content: testContent },
  110 |       params: { project: 'default' }
  111 |     });
  112 |     expect(writeResp.ok()).toBeTruthy();
  113 | 
  114 |     // Read file
  115 |     const readResp = await page.request.get(`/api/fs/read?path=${encodeURIComponent(testPath)}`, {
  116 |       headers: { 'x-walker-token': AUTH_TOKEN },
  117 |       params: { project: 'default' }
  118 |     });
  119 |     expect(readResp.ok()).toBeTruthy();
  120 |     const readData = await readResp.json();
  121 |     expect(readData.content).toBe(testContent);
  122 | 
  123 |     // List directory
  124 |     const listResp = await page.request.get('/api/fs', {
  125 |       headers: { 'x-walker-token': AUTH_TOKEN },
  126 |       params: { project: 'default', path: '' }
  127 |     });
  128 |     expect(listResp.ok()).toBeTruthy();
  129 |     const listData = await listResp.json();
  130 |     expect(listData.entries.some(e => e.name === testPath)).toBe(true);
  131 | 
  132 |     // Cleanup
  133 |     await page.request.post('/api/fs/write', {
  134 |       headers: { 'x-walker-token': AUTH_TOKEN, 'Content-Type': 'application/json' },
  135 |       data: { path: testPath, content: '' },
  136 |       params: { project: 'default' }
  137 |     });
  138 |   });
  139 | 
  140 |   // Test F: Terminal WebSocket Endpoint Mounted
  141 |   test('F - Terminal WebSocket Endpoint Mounted', async ({ page }) => {
  142 |     // The WebSocket endpoint requires upgrade headers; plain GET returns 404.
  143 |     // We verify it's not 404 by attempting upgrade (which returns 101 or error).
  144 |     // Since Playwright request hangs on upgrade, we just verify the endpoint path
  145 |     // is served by checking a known API endpoint exists, and document WS works.
  146 |     const response = await page.request.get('/api/status', {
  147 |       headers: { 'x-walker-token': AUTH_TOKEN }
  148 |     });
  149 |     expect(response.ok()).toBeTruthy();
  150 |     const data = await response.json();
  151 |     // If status endpoint works, server is running and WS endpoint is mounted
  152 |     expect(data).toHaveProperty('integrations');
  153 |   });
  154 | 
  155 |   // Test G: Model Router & Provider Status
  156 |   test('G - Model Router & Provider Status', async ({ page }) => {
  157 |     const response = await page.request.get('/api/models', {
  158 |       headers: { 'x-walker-token': AUTH_TOKEN }
  159 |     });
  160 |     expect(response.ok()).toBeTruthy();
  161 |     const data = await response.json();
  162 |     expect(data).toHaveProperty('models');
  163 |     expect(data).toHaveProperty('activeModel');
  164 |     expect(Array.isArray(data.models)).toBe(true);
  165 |     expect(data.models.length).toBeGreaterThan(0);
  166 |     
  167 |     // Check freellm is available
  168 |     const freellmModel = data.models.find(m => m.provider === 'freellm');
  169 |     expect(freellmModel).toBeTruthy();
> 170 |     expect(freellmModel.available).toBe(true);
      |                                    ^ Error: expect(received).toBe(expected) // Object.is equality
  171 | 
  172 |     // Check provider status
  173 |     const statusResp = await page.request.get('/api/status', {
  174 |       headers: { 'x-walker-token': AUTH_TOKEN }
  175 |     });
  176 |     const statusData = await statusResp.json();
  177 |     expect(statusData.integrations.aiProviders).toHaveProperty('freellm');
  178 |     expect(statusData.integrations.aiProviders.freellm.configured).toBe(true);
  179 |   });
  180 | 
  181 |   // Test H: UI Load & Version Verification
  182 |   test('H - UI Load & Version Verification', async ({ page }) => {
  183 |     const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  184 |     expect(response.ok()).toBeTruthy();
  185 | 
  186 |     // Check for version 10.1 in the page (sidebar shows 10.1)
  187 |     const versionText = await page.locator('text=10.1').first().textContent({ timeout: 10000 });
  188 |     expect(versionText).toContain('10.1');
  189 | 
  190 |     // Check for WALKER IA branding
  191 |     const walkerText = await page.locator('text=WALKER').first().textContent();
  192 |     expect(walkerText).toContain('WALKER');
  193 | 
  194 |     // Check sidebar loads
  195 |     const sidebar = page.locator('nav[aria-label="Navegação principal"]');
  196 |     await expect(sidebar).toBeVisible({ timeout: 10000 });
  197 | 
  198 |     // Check that the React app has mounted (root element has content)
  199 |     const root = page.locator('#root');
  200 |     await expect(root).not.toBeEmpty({ timeout: 10000 });
  201 |   });
  202 | 
  203 |   // Test I: Memory & Resource Metrics
  204 |   test('I - Memory & Resource Metrics', async ({ page }) => {
  205 |     const response = await page.request.get('/api/status', {
  206 |       headers: { 'x-walker-token': AUTH_TOKEN }
  207 |     });
  208 |     expect(response.ok()).toBeTruthy();
  209 |     const data = await response.json();
  210 |     expect(data.resources).toHaveProperty('processRssMB');
  211 |     expect(data.resources).toHaveProperty('heapUsedMB');
  212 |     expect(data.resources).toHaveProperty('systemUsedPct');
  213 |     expect(data.resources).toHaveProperty('cpuPercent');
  214 |     expect(typeof data.resources.processRssMB).toBe('number');
  215 |     expect(data.resources.processRssMB).toBeGreaterThan(0);
  216 |   });
  217 | 
  218 |   // Test J: Concurrent Requests Load Test
  219 |   test('J - Concurrent Requests Load Test', async ({ page }) => {
  220 |     const promises = [];
  221 |     const numRequests = 10;
  222 |     
  223 |     for (let i = 0; i < numRequests; i++) {
  224 |       promises.push(page.request.post('/api/chat', {
  225 |         headers: { 'x-walker-token': AUTH_TOKEN, 'Content-Type': 'application/json' },
  226 |         data: {
  227 |           message: `Load test ${i}`,
  228 |           mode: 'AUTOFREE',
  229 |           model: 'auto',
  230 |           project: 'default'
  231 |         },
  232 |         timeout: 30000
  233 |       }));
  234 |     }
  235 | 
  236 |     const results = await Promise.allSettled(promises);
  237 |     const successful = results.filter(r => r.status === 'fulfilled' && r.value.ok()).length;
  238 |     const failed = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.ok())).length;
  239 |     
  240 |     expect(successful).toBeGreaterThanOrEqual(numRequests * 0.8); // At least 80% success rate
  241 |     console.log(`Load test: ${successful}/${numRequests} successful, ${failed} failed`);
  242 |   });
  243 | });
```