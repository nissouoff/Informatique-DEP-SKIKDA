const TOKEN = process.env.TELEGRAM_TOKEN;
const CHAT_ID = '-5403191569';

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

const me = await tg('getMe', {});
console.log('BOT', JSON.stringify(me.result));

const chat = await tg('getChat', { chat_id: CHAT_ID });
console.log(
  'CHAT',
  JSON.stringify({
    id: chat.result?.id,
    title: chat.result?.title,
    type: chat.result?.type,
    is_forum: chat.result?.is_forum,
    permissions: chat.result?.permissions
  })
);

const member = await tg('getChatMember', {
  chat_id: CHAT_ID,
  user_id: me.result?.id
});
console.log(
  'BOT_MEMBER',
  JSON.stringify({
    status: member.result?.status,
    can_manage_topics: member.result?.can_manage_topics,
    can_pin_messages: member.result?.can_pin_messages,
    can_send_messages: member.result?.can_send_messages,
    can_delete_messages: member.result?.can_delete_messages
  })
);
