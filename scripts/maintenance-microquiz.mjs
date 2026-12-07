import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});
const TOKEN = process.env.TELEGRAM_TOKEN;
const HASH =
  '5582d0773c0575ee3e930a8139f762e84185a0ec0e2de22dc9219f8cc74cd611';

const targets = [
  { chat: '-1003924224071', message: 2424, label: 'groupe 4 section 1' },
  { chat: '-1005660560193', message: 45, label: 'Test' }
];

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
}

async function main() {
  console.log('=== 1. Correction de la variante G4 en base ===');
  const before = await db.execute({
    sql: `SELECT hash, section, groupe, is_relevant, event_at, updated_at
          FROM announcement_variants WHERE hash = ? AND section = '1' AND groupe = '4'`,
    args: [HASH]
  });
  console.log('avant:', JSON.stringify(before.rows.map((r) => ({ ...r }))));

  await db.execute({
    sql: `UPDATE announcement_variants
          SET is_relevant = 0,
              event_at = '2026-12-06T13:00:00.000Z',
              updated_at = CURRENT_TIMESTAMP
          WHERE hash = ? AND section = '1' AND groupe = '4'`,
    args: [HASH]
  });

  const after = await db.execute({
    sql: `SELECT hash, section, groupe, is_relevant, event_at, updated_at
          FROM announcement_variants WHERE hash = ? AND section = '1' AND groupe = '4'`,
    args: [HASH]
  });
  console.log('après:', JSON.stringify(after.rows.map((r) => ({ ...r }))));

  console.log('=== 2. Suppression des messages Telegram ===');
  for (const t of targets) {
    const result = await tg('deleteMessage', {
      chat_id: t.chat,
      message_id: t.message
    });
    console.log(
      `${t.label} (${t.chat}) message ${t.message} :`,
      result.ok ? 'supprimé' : `échec -> ${result.description}`
    );
    if (result.ok) {
      await db.execute({
        sql: `UPDATE deliveries
              SET message_id = NULL, pinned = 0, reminded = 1
              WHERE chat_id = ? AND announcement_id = (
                SELECT id FROM announcements WHERE hash = ?
              )`,
        args: [t.chat, HASH]
      });
    }
  }

  console.log('=== 3. État final des livraisons ===');
  const deliveries = await db.execute({
    sql: `SELECT d.chat_id, d.announcement_id, d.message_id, d.pinned, d.reminded,
                 a.title
          FROM deliveries d
          JOIN announcements a ON a.id = d.announcement_id
          WHERE a.hash = ? ORDER BY d.chat_id`,
    args: [HASH]
  });
  for (const row of deliveries.rows) console.log(JSON.stringify({ ...row }));
}

main().catch((err) => {
  console.error('Erreur:', err);
  process.exit(1);
});
