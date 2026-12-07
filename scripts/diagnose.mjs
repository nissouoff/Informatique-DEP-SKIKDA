import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const CHAT = '-1005660560193';

function q(sql, args = []) {
  return db.execute({ sql, args });
}

function show(rows) {
  for (const r of rows) {
    console.log(JSON.stringify(Object.fromEntries(Object.entries(r))));
  }
}

console.log('=== TARGET ===');
show((await q('SELECT * FROM targets WHERE chat_id = ?', [CHAT])).rows);

console.log('=== DELIVERIES (recent 25) ===');
show(
  (
    await q(
      `SELECT d.announcement_id, d.chat_id, d.sent_at, d.message_id, d.pinned, d.reminded,
              a.hash, a.annee, a.author, a.published_date, a.title, a.body,
              a.event_at, a.ai_message, a.is_relevant
       FROM deliveries d JOIN announcements a ON a.id = d.announcement_id
       WHERE d.chat_id = ?
       ORDER BY d.sent_at DESC LIMIT 25`,
      [CHAT]
    )
  ).rows
);

console.log('=== VARIANTS DELIVERED TO THIS CHAT ===');
show(
  (
    await q(
      `SELECT a.id, a.title, a.published_date, a.event_at,
              v.section, v.groupe, v.is_relevant, v.is_important,
              v.ai_title, v.ai_message, v.event_at AS v_event_at, v.updated_at
       FROM deliveries d
       JOIN announcements a ON a.id = d.announcement_id
       JOIN announcement_variants v ON v.hash = a.hash AND v.section = '1' AND v.groupe = '4'
       WHERE d.chat_id = ?
       ORDER BY d.sent_at DESC LIMIT 25`,
      [CHAT]
    )
  ).rows
);

console.log('=== CURRENTLY PENDING/RELEVANT VARIANTS G4 S1 LICENCE2 ===');
show(
  (
    await q(
      `SELECT a.id, a.title, a.published_date, a.event_at, v.is_relevant,
              v.ai_title, v.ai_message, v.event_at AS v_event_at,
              (SELECT 1 FROM deliveries d WHERE d.announcement_id = a.id AND d.chat_id = ?) AS delivered
       FROM announcements a
       JOIN announcement_variants v ON v.hash = a.hash AND v.section = '1' AND v.groupe = '4'
       WHERE a.annee = 'licence2' AND v.is_relevant = 1
       ORDER BY a.id DESC LIMIT 40`,
      [CHAT]
    )
  ).rows
);

console.log('=== ALL G4 VARIANTS MATCHING micro/quiz/08 decembre ===');
show(
  (
    await q(
      `SELECT a.id, a.title, a.published_date, v.groupe, v.is_relevant,
              v.ai_title, v.ai_message, v.event_at
       FROM announcements a
       JOIN announcement_variants v ON v.hash = a.hash
       WHERE a.annee = 'licence2'
         AND (lower(a.title) LIKE '%micro%' OR lower(a.title) LIKE '%quiz%'
              OR lower(v.ai_title) LIKE '%micro%' OR lower(v.ai_title) LIKE '%quiz%'
              OR lower(v.ai_message) LIKE '%micro%' OR lower(v.ai_message) LIKE '%quiz%')
       ORDER BY a.id DESC`
    )
  ).rows
);
