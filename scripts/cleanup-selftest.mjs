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

async function loadLeftovers() {
  const announcements = await db.execute(
    "SELECT id, hash, title, body FROM announcements WHERE hash LIKE 'selftest-routing-%'"
  );
  const ids = announcements.rows.map((row) => Number(row.id));
  let deliveries = [];
  let variants = [];
  if (ids.length) {
    const placeholders = ids.map(() => '?').join(',');
    const d = await db.execute({
      sql: `SELECT announcement_id, chat_id, message_id, pinned
            FROM deliveries WHERE announcement_id IN (${placeholders})`,
      args: ids
    });
    deliveries = d.rows.map((row) => ({ ...row }));
    const v = await db.execute({
      sql: `SELECT hash, annee, section, groupe FROM announcement_variants
            WHERE hash LIKE 'selftest-routing-%'`,
      args: []
    });
    variants = v.rows.map((row) => ({ ...row }));
  }
  return {
    announcements: announcements.rows.map((row) => ({ ...row })),
    deliveries,
    variants
  };
}

const before = await loadLeftovers();
console.log('AVANT', JSON.stringify(before));

// Supprimer d'abord les messages Telegram envoyés par erreur.
const deleted = new Set();
for (const delivery of before.deliveries) {
  if (!delivery.message_id) continue;
  const key = `${delivery.chat_id}:${delivery.message_id}`;
  if (deleted.has(key)) continue;
  deleted.add(key);
  try {
    if (Number(delivery.pinned) === 1) {
      await tg('unpinChatMessage', {
        chat_id: delivery.chat_id,
        message_id: delivery.message_id
      });
    }
    const result = await tg('deleteMessage', {
      chat_id: delivery.chat_id,
      message_id: delivery.message_id
    });
    console.log(
      'MESSAGE',
      key,
      result.ok ? 'supprime' : `echec: ${result.description}`
    );
  } catch (err) {
    console.log('MESSAGE', key, `erreur: ${err.message}`);
  }
}

for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    const ids = before.announcements.map((row) => Number(row.id));
    if (ids.length) {
      const placeholders = ids.map(() => '?').join(',');
      await db.execute({
        sql: `DELETE FROM deliveries WHERE announcement_id IN (${placeholders})`,
        args: ids
      });
    }
    await db.execute(
      "DELETE FROM announcement_variants WHERE hash LIKE 'selftest-routing-%'"
    );
    await db.execute(
      "DELETE FROM announcements WHERE hash LIKE 'selftest-routing-%'"
    );
    const left = await loadLeftovers();
    console.log(
      `Essai ${attempt} : ${left.announcements.length} annonce(s), ` +
        `${left.variants.length} variante(s), ${left.deliveries.length} livraison(s) restante(s)`
    );
    if (
      left.announcements.length === 0 &&
      left.variants.length === 0 &&
      left.deliveries.length === 0
    ) {
      process.exit(0);
    }
  } catch (err) {
    console.log(`Essai ${attempt} echoue : ${err.message}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
}

console.error('Nettoyage impossible : donnees de test encore presentes.');
process.exit(1);
