const token = 'e0bf6a9a85bbfde3fb52c83c4a82ab3e36a8606ca801b832539e334897fa67b9';
const res = await fetch('http://127.0.0.1:3750/api/game/validate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Walker-Token': token },
  body: JSON.stringify({ code: 'print("hello")\n' })
});
console.log('Status:', res.status);
console.log(await res.text());