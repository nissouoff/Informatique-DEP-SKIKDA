import { createClient } from '@libsql/client';

const TOKEN = process.env.TELEGRAM_TOKEN;
const OWNER = '6429054089';

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

const candidates = [
  { chat_id: '-1003924224071', base: 2645, label: 'groupe 4' },
  { chat_id: '-1005862366893', base: 24, label: 'Teste' }
];

for (const candidate of candidates) {
  for (const offset of [1, 2]) {
    const messageId = candidate.base + offset;
    const forward = await tg('forwardMessage', {
      chat_id: OWNER,
      from_chat_id: candidate.chat_id,
      message_id: messageId,
      disable_notification: true
    });

    if (!forward.ok) {
      console.log(
        `CANDIDAT ${candidate.label} #${messageId} : introuvable (${forward.description})`
      );
      continue;
    }

    const text = String(
      forward.result.text || forward.result.caption || ''
    );
    const isRecap =
      /Examen de POO1/i.test(text) ||
      (/POO/i.test(text) && /(annonce|envoy|scan|récap)/i.test(text));

    // On supprime toujours la copie transférée au propriétaire.
    await tg('deleteMessage', {
      chat_id: OWNER,
      message_id: forward.result.message_id
    });

    console.log(
      `CANDIDAT ${candidate.label} #${messageId} : ` +
        (isRecap ? `RECAP trouvé -> ${text.slice(0, 120)}` : 'autre message (conservé)')
    );

    if (isRecap) {
      const del = await tg('deleteMessage', {
        chat_id: candidate.chat_id,
        message_id: messageId
      });
      console.log(
        `RECAP ${candidate.label} #${messageId} : ` +
          (del.ok ? 'supprimé' : `échec (${del.description})`)
      );
    }
  }
}

// Verification finale : plus aucune annonce de test en base.
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});
const left = await db.execute(
  "SELECT COUNT(*) AS n FROM announcements WHERE hash LIKE 'selftest-%'"
);
console.log(`Annonces de test restantes : ${Number(left.rows[0].n)}`);
