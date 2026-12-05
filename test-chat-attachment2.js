import { writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const token = 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';

async function testChatWithAttachment() {
  try {
    // Create a test file
    const testContent = 'function hello() { return "Hello, World!"; }\nfunction add(a, b) { return a + b; }';
    const testFilePath = path.join(__dirname, 'test-code.js');
    writeFileSync(testFilePath, testContent);
    
    // Create form data for chat/stream
    const form = new FormData();
    form.append('message', 'Explique o que este código JavaScript faz. O arquivo está anexado.');
    form.append('mode', 'FAST');
    form.append('model', 'auto');
    form.append('project', 'default');
    const fileBlob = new Blob([testContent], { type: 'application/javascript' });
    form.append('files', fileBlob, 'test-code.js');
    
    const response = await fetch('http://127.0.0.1:3750/api/chat/stream', {
      method: 'POST',
      headers: {
        'X-Walker-Token': token
      },
      body: form
    });
    
    if (!response.ok) {
      const error = await response.json();
      console.error('Error:', error);
      return;
    }
    
    console.log('Streaming response...');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() || '';
      
      for (const part of parts) {
        const evMatch = part.match(/event: (.*)/);
        const dataMatch = part.match(/data: (.*)/);
        if (dataMatch) {
          try {
            const data = JSON.parse(dataMatch[1]);
            if (evMatch) {
              console.log(`[${evMatch[1]}]`, JSON.stringify(data).slice(0, 300));
            } else {
              console.log('[data]', JSON.stringify(data).slice(0, 300));
            }
          } catch (e) {
            console.log('[raw]', part.slice(0, 300));
          }
        }
      }
    }
    
    // Clean up
    unlinkSync(testFilePath);
    console.log('\nDone!');
  } catch (err) {
    console.error('Error:', err);
  }
}

testChatWithAttachment();