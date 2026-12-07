import { createClient } from '@libsql/client';

const TOKEN = process.env.TELEGRAM_TOKEN;
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

const me = await tg('getMe', {});
console.log('BOT_ID', me.result?.id);

for (const id of ['-1005862366893', '-5403191569']) {
  const chat = await tg('getChat', { chat_id: id });
  if (chat.ok) {
    console.log(
      'CHAT',
      id,
      JSON.stringify({
        id: chat.result.id,
        title: chat.result.title,
        type: chat.result.type,
        is_forum: chat.result.is_forum,
        permissions: chat.result.permissions
      })
    );
    const member = await tg('getChatMember', {
      chat_id: id,
      user_id: me.result?.id
    });
    console.log(
      'MEMBER',
      id,
      JSON.stringify({
        status: member.result?.status,
        can_manage_topics: member.result?.can_manage_topics,
        can_pin_messages: member.result?.can_pin_messages
      })
    );
  } else {
    console.log(
      'CHAT',
      id,
      'ERREUR',
      JSON.stringify({
        description: chat.description,
        parameters: chat.parameters
      })
    );
  }
}

const targets = await db.execute(
  "SELECT chat_id,title,annee,section,groupe,active,bot_admin,lang FROM targets ORDER BY chat_id"
);
for (const row of targets.rows) console.log('TARGET', JSON.stringify({ ...row }));
