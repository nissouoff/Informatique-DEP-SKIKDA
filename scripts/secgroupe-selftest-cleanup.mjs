import { readFileSync } from 'node:fs';

const TOKEN = process.env.TELEGRAM_TOKEN;
const info = JSON.parse(readFileSync('/tmp/secgroupe-selftest.json', 'utf8'));

const res = await fetch(`https://api.telegram.org/bot${TOKEN}/deleteMessage`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ chat_id: info.chat_id, message_id: info.message_id })
});
const data = await res.json();
console.log('CLEANUP', data.ok ? 'ok' : data.description);
