import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});
const key = process.env.ORCAROUTER_API_KEY;
const base = 'https://api.orcarouter.ai/v1';
const model = 'z-ai/glm-5.3-flash-free';

async function call(body) {
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify(body)
  });
  return { status: res.status, text: await res.text() };
}
async function q(sql, args = []) {
  return (await db.execute({ sql, args })).rows;
}
function show(rows) {
  for (const r of rows) console.log(JSON.stringify(Object.fromEntries(Object.entries(r))));
}

console.log('=== ORCA TEXT ===');
const text = await call({
  model,
  messages: [{ role: 'user', content: 'Réponds uniquement par le mot OK.' }],
  max_tokens: 20
});
console.log(text.status, text.text.slice(0, 400));

console.log('=== ORCA VISION ===');
const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const vision = await call({
  model,
  messages: [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Décris cette image en un mot.' },
        {
          type: 'image_url',
          image_url: { url: `data:image/png;base64,${png}` }
        }
      ]
    }
  ],
  max_tokens: 20
});
console.log(vision.status, vision.text.slice(0, 400));

console.log('=== TARGETS ===');
show(await q('SELECT chat_id,title,annee,section,groupe,active,bot_admin,lang,owner_user_id FROM targets ORDER BY chat_id'));

console.log('=== GESTPROJETS ANNOUNCEMENTS ===');
show(
  await q(
    `SELECT id,hash,author,published_date,title,body,event_at,ai_message,is_relevant
     FROM announcements WHERE lower(title) LIKE '%gestprojets%'
     ORDER BY id DESC`
  )
);

console.log('=== GESTPROJETS VARIANTS ===');
show(
  await q(
    `SELECT v.hash,v.annee,v.section,v.groupe,v.is_relevant,v.event_at,v.ai_title,v.ai_message,v.updated_at
     FROM announcement_variants v
     JOIN announcements a ON a.hash=v.hash
     WHERE lower(a.title) LIKE '%gestprojets%'
     ORDER BY v.groupe`
  )
);

console.log('=== TEST GROUP DELIVERIES ===');
show(
  await q(
    `SELECT d.chat_id,d.announcement_id,d.sent_at,d.message_id,d.pinned,d.reminded,
            a.title,a.published_date,a.event_at
     FROM deliveries d JOIN announcements a ON a.id=d.announcement_id
     WHERE d.chat_id='-5403191569' ORDER BY d.sent_at DESC LIMIT 30`
  )
);

console.log('=== SUSPECT FUTURE VARIANTS ON OLD PUBLICATIONS ===');
show(
  await q(
    `SELECT a.id,a.title,a.published_date,a.event_at,v.groupe,v.is_relevant,v.event_at AS v_event_at,v.ai_title
     FROM announcements a
     JOIN announcement_variants v ON v.hash=a.hash
     WHERE v.is_relevant=1
       AND date(a.published_date) < date('now','-20 days')
     ORDER BY a.id DESC LIMIT 40`
  )
);
