import { t, LANGUAGES } from '../i18n.js';
import { createClient } from '@libsql/client';

const TOKEN = process.env.TELEGRAM_TOKEN;
const CHAT_ID = Number('-1005862366893');
const OLD_CHAT_ID = '-5403191569';
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

async function tg(method, body) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!data.ok) throw new Error(`${method}: ${data.description}`);
      return data.result;
    } catch (err) {
      lastError = err;
      console.warn(`Essai ${attempt + 1} ${method} echoue: ${err.message}`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
  throw lastError;
}

for (const lang of LANGUAGES) {
  const commands = [
    { command: 'depinfoski', description: t(lang, 'command_depinfoski_desc') },
    { command: 'stopdepinfo', description: t(lang, 'command_stopdepinfo_desc') },
    { command: 'askdepinfo', description: t(lang, 'command_ask_desc') },
    { command: 'secgroupe', description: t(lang, 'command_secgroupe_desc') }
  ];
  await tg('setMyCommands', {
    commands,
    scope: { type: 'chat', chat_id: CHAT_ID, language_code: lang }
  });
  console.log(`Commandes ${lang} definies pour ${CHAT_ID}`);
}

const commands = await tg('getMyCommands', {
  scope: { type: 'chat', chat_id: CHAT_ID }
});
console.log('COMMANDES', JSON.stringify(commands));

const chat = await tg('getChat', { chat_id: CHAT_ID });
console.log('CHAT', JSON.stringify({ id: chat.id, title: chat.title, is_forum: chat.is_forum }));

await db.execute({
  sql: 'UPDATE targets SET active = 0, bot_admin = 0 WHERE chat_id = ?',
  args: [OLD_CHAT_ID]
});
console.log(`Ancienne cible ${OLD_CHAT_ID} desactivee`);

const targets = await db.execute(
  'SELECT chat_id,title,active,bot_admin,lang FROM targets ORDER BY chat_id'
);
for (const row of targets.rows) console.log('TARGET', JSON.stringify({ ...row }));

const topics = await db.execute(
  'SELECT chat_id,topic_id,name FROM group_topics ORDER BY chat_id,topic_id'
);
for (const row of topics.rows) console.log('TOPIC', JSON.stringify({ ...row }));

