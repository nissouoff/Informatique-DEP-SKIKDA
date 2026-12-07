import { readFileSync, writeFileSync } from 'node:fs';

const TOKEN = process.env.TELEGRAM_TOKEN;
const OWNER_ID = process.env.OWNER_CHAT_ID || '6429054089';
const GROUP_ID = '-1005862366893';
const IMAGE_PATH = '/tmp/timetable-selftest.png';

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

async function sendPhoto(chatId) {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('caption', 'Test automatique /secgroupe (image temporaire)');
  form.append(
    'photo',
    new Blob([readFileSync(IMAGE_PATH)], { type: 'image/png' }),
    'emploi-du-temps.png'
  );
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, {
    method: 'POST',
    body: form
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`sendPhoto: ${data.description}`);
  return data.result;
}

let message;
let chatId;
try {
  chatId = OWNER_ID;
  message = await sendPhoto(OWNER_ID);
  console.log('Photo de test envoyee en prive au proprietaire.');
} catch (err) {
  console.warn(`Envoi prive impossible (${err.message}), essai dans le groupe de test.`);
  chatId = GROUP_ID;
  message = await sendPhoto(GROUP_ID);
  console.log('Photo de test envoyee dans le groupe de test.');
}

const photo = message.photo[message.photo.length - 1];
const info = {
  chat_id: String(chatId),
  message_id: message.message_id,
  file_id: photo.file_id
};
writeFileSync('/tmp/secgroupe-selftest.json', JSON.stringify(info, null, 2));
console.log('SELFTEST_INFO', JSON.stringify(info));
