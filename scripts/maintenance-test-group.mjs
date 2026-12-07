import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});
const TOKEN = process.env.TELEGRAM_TOKEN;
const CHAT_ID = '-5403191569';

// Anciennes annonces envoyées par erreur dans le groupe d'essai "Teste"
// (publication 02/11/2026, dates projetées à tort sur novembre 2027).
const TARGETS = [
  {
    announcementId: 101,
    messageId: 147,
    eventAt: '2026-11-03T08:30:00.000Z'
  },
  {
    announcementId: 102,
    messageId: 145,
    eventAt: '2026-11-02T08:30:00.000Z'
  }
];

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function q(sql, args = []) {
  return (await db.execute({ sql, args })).rows;
}

async function main() {
  console.log('=== AVANT ===');
  const before = await q(
    `SELECT d.chat_id, d.announcement_id, d.message_id, d.pinned, d.reminded,
            a.title, a.published_date,
            v.is_relevant, v.event_at
     FROM deliveries d
     JOIN announcements a ON a.id = d.announcement_id
     LEFT JOIN announcement_variants v
       ON v.hash = a.hash AND v.section = '1' AND v.groupe = '1'
     WHERE d.chat_id = ? AND d.announcement_id IN (101, 102)`,
    [CHAT_ID]
  );
  before.forEach((row) => console.log(JSON.stringify({ ...row })));

  for (const target of TARGETS) {
    const rows = await q('SELECT hash FROM announcements WHERE id = ?', [
      target.announcementId
    ]);
    const hash = rows[0]?.hash;
    if (!hash) {
      console.log(`Annonce ${target.announcementId} introuvable, ignorée.`);
      continue;
    }

    const deleted = await tg('deleteMessage', {
      chat_id: CHAT_ID,
      message_id: target.messageId
    });
    console.log(
      `Suppression message ${target.messageId} (annonce ${target.announcementId}) : ` +
        (deleted.ok
          ? 'OK'
          : `échec -> ${deleted.description || 'inconnu'}`)
    );

    await db.execute({
      sql: `UPDATE announcement_variants
            SET is_relevant = 0,
                event_at = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE hash = ? AND section = '1' AND groupe = '1'`,
      args: [target.eventAt, hash]
    });

    await db.execute({
      sql: `UPDATE deliveries
            SET message_id = NULL, pinned = 0, reminded = 1
            WHERE chat_id = ? AND announcement_id = ?`,
      args: [CHAT_ID, target.announcementId]
    });
  }

  console.log('=== APRÈS ===');
  const after = await q(
    `SELECT d.chat_id, d.announcement_id, d.message_id, d.pinned, d.reminded,
            a.title, a.published_date,
            v.is_relevant, v.event_at
     FROM deliveries d
     JOIN announcements a ON a.id = d.announcement_id
     LEFT JOIN announcement_variants v
       ON v.hash = a.hash AND v.section = '1' AND v.groupe = '1'
     WHERE d.chat_id = ? AND d.announcement_id IN (101, 102)`,
    [CHAT_ID]
  );
  after.forEach((row) => console.log(JSON.stringify({ ...row })));

  const pinned = await q(
    `SELECT COUNT(*) AS n FROM deliveries
     WHERE chat_id = ? AND pinned = 1`,
    [CHAT_ID]
  );
  console.log(`Messages encore épinglés dans le groupe d'essai : ${pinned[0]?.n}`);
}

main().catch((err) => {
  console.error('Erreur:', err);
  process.exit(1);
});
