const token = 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';

async function test() {
  try {
    const response = await fetch('http://127.0.0.1:3750/api/command', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Walker-Token': token
      },
      body: JSON.stringify({ command: 'status do projeto' })
    });
    const data = await response.json();
    console.log('Status:', response.status);
    console.log('Response:', JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error:', err);
  }
}

test();