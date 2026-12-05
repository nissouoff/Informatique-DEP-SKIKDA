import { readFileSync } from 'node:fs';
import { createClient } from '@libsql/client';

if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('Définis TURSO_DATABASE_URL et TURSO_AUTH_TOKEN avant de lancer ce script.');
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const statements = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8')
  .split(';')
  .map((sql) => sql.trim())
  .filter(Boolean);

for (const sql of statements) await client.execute(sql);

const ensureColumn = async (table, column, definition) => {
  const columns = await client.execute(`PRAGMA table_info(${table})`);
  if (!columns.rows.some((col) => col.name === column)) {
    await client.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
};
await ensureColumn('requests', 'admin_message_id', 'INTEGER');
await ensureColumn('requests', 'decision_notified', 'INTEGER DEFAULT 0');
await ensureColumn('users', 'lang', "TEXT DEFAULT 'fr'");
await ensureColumn('users', 'pending_annee', 'TEXT');
await ensureColumn('users', 'pending_groupe', 'TEXT');
await ensureColumn('requests', 'kind', "TEXT DEFAULT 'access'");
await ensureColumn('targets', 'lang', "TEXT DEFAULT 'fr'");
await ensureColumn('targets', 'bot_admin', 'INTEGER DEFAULT 1');
await ensureColumn('announcements', 'is_important', 'INTEGER DEFAULT 0');
await ensureColumn('announcements', 'event_at', 'TEXT');
await ensureColumn('announcements', 'download_url', 'TEXT');
await ensureColumn('announcement_variants', 'ai_title', 'TEXT');
await ensureColumn('announcement_variants', 'lang', "TEXT DEFAULT 'fr'");
await ensureColumn('deliveries', 'message_id', 'INTEGER');
await ensureColumn('deliveries', 'pinned', 'INTEGER DEFAULT 0');
await ensureColumn('deliveries', 'reminded', 'INTEGER DEFAULT 0');
console.log(`Schéma appliqué (${statements.length} tables).`);
