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
console.log(`Schéma appliqué (${statements.length} tables).`);
