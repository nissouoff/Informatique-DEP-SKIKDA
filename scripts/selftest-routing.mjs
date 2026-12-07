import { spawnSync } from 'node:child_process';
import { createClient } from '@libsql/client';

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const hash = `selftest-routing-${Date.now()}`;
const today = new Date().toISOString().slice(0, 10);

try {
  await db.execute({
    sql: `INSERT INTO announcements
            (hash, annee, published_date, title, body, priority_score,
             badge_urgence, ai_message, is_relevant, is_important, event_at)
          VALUES (?, 'licence2', ?, ?, ?, 90, '🚨 URGENT', ?, 1, 1, ?)`,
    args: [
      hash,
      today,
      'Examen de POO1',
      'Examen du module POO1 le 15 décembre 2026 à 09h00, salle 12.',
      'Examen du module POO1 le 15/12/2026 à 09h00, salle 12.',
      '2026-12-15T09:00'
    ]
  });

  await db.execute({
    sql: `INSERT INTO announcement_variants
            (hash, annee, section, groupe, ai_title, ai_message, lang,
             is_relevant, is_important, event_at, priority_score, badge_urgence, source)
          VALUES (?, 'licence2', '1', '1', ?, ?, 'fr', 1, 1, ?, 90, '🚨 URGENT', 'ai')`,
    args: [
      hash,
      'Examen de POO1',
      'Examen du module POO1 le 15/12/2026 à 09h00, salle 12.',
      '2026-12-15T09:00'
    ]
  });

  console.log(`Annonce fictive inseree : ${hash}`);

  const result = spawnSync('node', ['bot-actions.js'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      MODE: 'scrape',
      CHAT_ID: '-1005862366893',
      LANG: 'fr',
      DRY_RUN: '1'
    }
  });

  if (result.status !== 0) {
    console.log(`bot-actions a echoue avec le code ${result.status}`);
    process.exitCode = 1;
  }
} finally {
  await db.execute({
    sql: 'DELETE FROM announcement_variants WHERE hash = ?',
    args: [hash]
  });
  await db.execute({
    sql: 'DELETE FROM announcements WHERE hash = ?',
    args: [hash]
  });
  console.log(`Annonce fictive supprimee : ${hash}`);
}
