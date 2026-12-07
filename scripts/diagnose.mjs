import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

function show(rows) {
  for (const r of rows) console.log(JSON.stringify(Object.fromEntries(Object.entries(r))));
}
async function q(sql, args = []) {
  return (await db.execute({ sql, args })).rows;
}

console.log('=== ALL TARGETS licence2/groupe4 ===');
show(await q(`SELECT * FROM targets WHERE annee='licence2' AND groupe='4' ORDER BY active DESC`));

console.log('=== ALL TARGETS (summary) ===');
show(await q(`SELECT chat_id, title, annee, section, groupe, active, bot_admin, lang, owner_user_id FROM targets ORDER BY chat_id`));

console.log('=== DELIVERIES PER LICENCE2/G4 CHAT (recent) ===');
show(await q(`
  SELECT d.chat_id, d.announcement_id, d.sent_at, d.message_id, d.reminded,
         a.published_date, a.title, a.event_at,
         v.groupe AS variant_groupe, v.is_relevant, v.lang AS variant_lang, v.source,
         v.ai_title, v.ai_message, v.event_at AS variant_event_at, v.updated_at
  FROM deliveries d
  JOIN announcements a ON a.id=d.announcement_id
  LEFT JOIN targets t ON t.chat_id=d.chat_id
  LEFT JOIN announcement_variants v
    ON v.hash=a.hash AND v.section=t.section AND v.groupe=t.groupe
  WHERE d.chat_id IN (SELECT chat_id FROM targets WHERE annee='licence2' AND groupe='4')
  ORDER BY d.sent_at DESC LIMIT 80
`));

console.log('=== VARIANT 1045 ALL GROUPS ===');
show(await q(`
  SELECT v.groupe, v.section, v.is_relevant, v.lang, v.source,
         v.ai_title, v.ai_message, v.event_at, v.updated_at
  FROM announcement_variants v
  JOIN announcements a ON a.hash=v.hash
  WHERE a.id=1045 ORDER BY v.groupe
`));

console.log('=== REMINDERS MARKED (all chats, licence2) ===');
show(await q(`
  SELECT d.chat_id, d.announcement_id, d.sent_at, d.reminded, a.title, a.event_at,
         v.event_at AS variant_event_at, v.ai_title, v.lang
  FROM deliveries d
  JOIN announcements a ON a.id=d.announcement_id
  LEFT JOIN targets t ON t.chat_id=d.chat_id
  LEFT JOIN announcement_variants v ON v.hash=a.hash AND v.section=t.section AND v.groupe=t.groupe
  WHERE d.reminded=1 AND a.annee='licence2'
  ORDER BY d.sent_at DESC LIMIT 40
`));
