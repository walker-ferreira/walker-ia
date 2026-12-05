import { writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const token = 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';

async function testUpload() {
  try {
    // Create a test file
    const testContent = 'Hello, this is a test file for WALKER IA attachment upload!';
    const testFilePath = path.join(__dirname, 'test-upload.txt');
    writeFileSync(testFilePath, testContent);
    
    // Create form data
    const form = new FormData();
    form.append('message', 'Analise este arquivo de teste');
    form.append('mode', 'FAST');
    form.append('model', 'auto');
    form.append('project', 'default');
    const fileBlob = new Blob([testContent], { type: 'text/plain' });
    form.append('files', fileBlob, 'test-upload.txt');
    
    const response = await fetch('http://127.0.0.1:3750/api/upload', {
      method: 'POST',
      headers: {
        'X-Walker-Token': token
      },
      body: form
    });
    
    const data = await response.json();
    console.log('Upload Status:', response.status);
    console.log('Upload Response:', JSON.stringify(data, null, 2));
    
    // Clean up
    unlinkSync(testFilePath);
  } catch (err) {
    console.error('Error:', err);
  }
}

testUpload();