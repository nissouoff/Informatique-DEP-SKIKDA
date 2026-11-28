import axios from 'axios';
import * as cheerio from 'cheerio';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import { OpenRouter } from '@openrouter/sdk';

const TARGET_URL = 'https://depinfoskikda.com/';
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

if (!TELEGRAM_TOKEN || !OPENROUTER_API_KEY) {
  throw new Error('Variables TELEGRAM_TOKEN et OPENROUTER_API_KEY manquantes.');
}

const TG_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;
const openrouter = new OpenRouter({ apiKey: OPENROUTER_API_KEY });
const db = new Database('./depinfo.sqlite');
db.pragma('journal_mode = WAL');

// 1. Initialisation de la base SQLite persistée dans le repo
db.exec(`
  CREATE TABLE IF NOT EXISTS state (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS targets (
    chat_id TEXT PRIMARY KEY,
    title TEXT,
    chat_type TEXT,
    annee TEXT NOT NULL DEFAULT 'licence2',
    section TEXT NOT NULL DEFAULT '1',
    groupe TEXT NOT NULL DEFAULT '4',
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hash TEXT UNIQUE NOT NULL,
    annee TEXT NOT NULL,
    author TEXT,
    published_date TEXT,
    title TEXT,
    body TEXT,
    priority_score INTEGER DEFAULT 50,
    badge_urgence TEXT DEFAULT '📢 INFO',
    ai_message TEXT,
    is_relevant INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS deliveries (
    announcement_id INTEGER NOT NULL,
    chat_id TEXT NOT NULL,
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id, chat_id)
  );
`);

async function tgCall(method, payload = {}) {
  const { data } = await axios.post(`${TG_API}/${method}`, payload);
  return data.result;
}

// 2. Lire les nouveaux événements Telegram (ajout en admin + commande /config)
async function processTelegramUpdates() {
  const row = db.prepare("SELECT value FROM state WHERE key = 'tg_offset'").get();
  let offset = row ? Number(row.value) : 0;

  const updates = await tgCall('getUpdates', {
    offset,
    timeout: 1,
    allowed_updates: ['message', 'channel_post', 'my_chat_member']
  });

  if (!updates || updates.length === 0) return;

  const upsertTarget = db.prepare(`
    INSERT INTO targets (chat_id, title, chat_type, active)
    VALUES (@chat_id, @title, @chat_type, @active)
    ON CONFLICT(chat_id) DO UPDATE SET
      title = excluded.title,
      chat_type = excluded.chat_type,
      active = excluded.active
  `);

  const updateConfig = db.prepare(`
    UPDATE targets SET annee = ?, section = ?, groupe = ?, active = 1 WHERE chat_id = ?
  `);

  for (const upd of updates) {
    offset = Math.max(offset, upd.update_id + 1);

    // A. Détection automatique quand le bot est ajouté ou promu admin
    if (upd.my_chat_member) {
      const chat = upd.my_chat_member.chat;
      const newStatus = upd.my_chat_member.new_chat_member?.status;
      const isAdmin = newStatus === 'administrator';
      const isMember = newStatus === 'member';

      if (isAdmin || (chat.type === 'private' && isMember)) {
        upsertTarget.run({
          chat_id: String(chat.id),
          title: chat.title || chat.username || 'Chat privé',
          chat_type: chat.type,
          active: 1
        });

        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `✅ <b>Bot activé automatiquement !</b>\n` +
            `Configuration par défaut : <code>licence2 | Section 1 | Groupe 4</code>\n\n` +
            `Pour modifier ce salon, envoie :\n<code>/config licence2 1 4</code>`,
          parse_mode: 'HTML'
        }).catch(() => {});
      } else if (['left', 'kicked'].includes(newStatus)) {
        db.prepare('UPDATE targets SET active = 0 WHERE chat_id = ?').run(String(chat.id));
      }
    }

    // B. Commande /config <annee> <section> <groupe> (fonctionne en groupe, canal ou privé)
    const msg = upd.message || upd.channel_post;
    const text = msg?.text?.trim();
    if (text && text.startsWith('/config')) {
      const chat = msg.chat;
      const parts = text.split(/\s+/);
      if (parts.length >= 4) {
        const [, annee, section, groupe] = parts;
        upsertTarget.run({
          chat_id: String(chat.id),
          title: chat.title || chat.username || 'Chat privé',
          chat_type: chat.type,
          active: 1
        });
        updateConfig.run(annee.toLowerCase(), section, groupe, String(chat.id));

        await tgCall('sendMessage', {
          chat_id: chat.id,
          text: `⚙️ Configuration mise à jour : <b>${annee.toLowerCase()} — Section ${section} — Groupe ${groupe}</b>`,
          parse_mode: 'HTML'
        }).catch(() => {});
      } else {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text: `❌ Format invalide. Exemple : <code>/config licence2 1 4</code>`,
          parse_mode: 'HTML'
        }).catch(() => {});
      }
    }
  }

  db.prepare(`
    INSERT INTO state (key, value) VALUES ('tg_offset', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(String(offset));
}

// 3. Scraping et analyse IA uniquement sur les nouvelles annonces
function makeHash(annee, author, publishedDate, title, body) {
  return crypto
    .createHash('sha256')
    .update(`${annee}|${author}|${publishedDate}|${title}|${body}`)
    .digest('hex');
}

async function scrapeByYear(annee) {
  const { data: html } = await axios.get(TARGET_URL, {
    headers: { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36' }
  });

  const $ = cheerio.load(html);
  const items = [];

  $('div.member').each((_, el) => {
    const card = $(el);
    const head = card.find('.affichage-head.member-info');
    const badges = head.find('.badge').map((_, b) => $(b).text().trim().toLowerCase()).get();
    const metaText = head.find('.text-muted').text();

    if (!badges.includes(annee) && !metaText.toLowerCase().includes(annee)) return;

    const author = head.find('h4').first().text().trim().replace(/\s+/g, ' ');
    const dateMatch = metaText.match(/\d{2}\/\d{2}\/\d{4}/);
    const publishedDate = dateMatch ? dateMatch[0] : 'Inconnue';
    const title = card.find('h4.text-decoration-underline').first().text().trim().replace(/\s+/g, ' ');
    const body = card
      .find('p.affichage-message')
      .text()
      .replace(/\u2028|\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');

    if (title || body) {
      items.push({
        hash: makeHash(annee, author, publishedDate, title, body),
        annee,
        author,
        publishedDate,
        title,
        body
      });
    }
  });

  return items;
}

function extractJsonArray(rawText) {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1) return [];
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function analyzeWithAI(newAds, cfg) {
  const todayStr = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const prompt = `
Tu es le bot officiel du Département d'Informatique de Skikda.
Date d'aujourd'hui : ${todayStr}.
Cible : Année = ${cfg.annee}, Section = ${cfg.section}, Groupe = ${cfg.groupe}.

Nouvelles annonces non encore vues :
${JSON.stringify(newAds, null, 2)}

Consignes :
1. "is_relevant" : false si la date de l'événement/interro/examen est DÉJÀ PASSÉE par rapport à aujourd'hui (${todayStr}) ou si ça ne vise que d'autres groupes.
2. "priority_score" : 90-100 si demain/48h, 70-89 cette semaine, 40-69 sinon.
3. "ai_message" : message Telegram vivant, clair, avec emojis, horaire mis en gras (<b>...</b>) et lien https://depinfoskikda.com/ en bas. Utilise uniquement les balises HTML Telegram (<b>, <i>, <code>, <a href="...">).

Réponds UNIQUEMENT avec un tableau JSON :
[{"hash":"...","is_relevant":true,"priority_score":95,"badge_urgence":"🚨 URGENT","ai_message":"..."}]
`;

  const stream = await openrouter.chat.send({
    chatRequest: {
      model: 'nvidia/nemotron-3.5-lightning:free',
      messages: [{ role: 'user', content: prompt }],
      stream: true
    }
  });

  let raw = '';
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) raw += delta;
  }
  return extractJsonArray(raw);
}

async function runBot() {
  await processTelegramUpdates();

  const activeTargets = db.prepare('SELECT * FROM targets WHERE active = 1').all();
  if (activeTargets.length === 0) {
    console.log('Aucun groupe/canal enregistré. Ajoute le bot en admin sur Telegram.');
    return;
  }

  const checkExists = db.prepare('SELECT id FROM announcements WHERE hash = ?');
  const insertAd = db.prepare(`
    INSERT OR IGNORE INTO announcements
      (hash, annee, author, published_date, title, body, priority_score, badge_urgence, ai_message, is_relevant)
    VALUES
      (@hash, @annee, @author, @published_date, @title, @body, @priority_score, @badge_urgence, @ai_message, @is_relevant)
  `);

  const uniqueConfigs = new Map();
  for (const t of activeTargets) {
    const key = `${t.annee}|${t.section}|${t.groupe}`;
    if (!uniqueConfigs.has(key)) uniqueConfigs.set(key, t);
  }

  for (const cfg of uniqueConfigs.values()) {
    const scraped = await scrapeByYear(cfg.annee);
    const unseen = scraped.filter((item) => !checkExists.get(item.hash));

    if (unseen.length > 0) {
      const aiResults = await analyzeWithAI(unseen, cfg);
      const aiMap = new Map(aiResults.map((r) => [r.hash, r]));

      for (const item of unseen) {
        const ai = aiMap.get(item.hash) || {};
        insertAd.run({
          hash: item.hash,
          annee: item.annee,
          author: item.author,
          published_date: item.publishedDate,
          title: item.title,
          body: item.body,
          priority_score: Number(ai.priority_score) || 50,
          badge_urgence: ai.badge_urgence || '📢 INFO',
          ai_message: ai.ai_message || `📌 <b>${item.title}</b>\n\n${item.body}`,
          is_relevant: ai.is_relevant === false ? 0 : 1
        });
      }
    }
  }

  const findPending = db.prepare(`
    SELECT a.* FROM announcements a
    WHERE a.annee = ? AND a.is_relevant = 1
      AND NOT EXISTS (
        SELECT 1 FROM deliveries d WHERE d.announcement_id = a.id AND d.chat_id = ?
      )
    ORDER BY a.priority_score DESC, a.id DESC
  `);
  const markSent = db.prepare('INSERT OR IGNORE INTO deliveries (announcement_id, chat_id) VALUES (?, ?)');

  for (const target of activeTargets) {
    const pending = findPending.all(target.annee, target.chat_id);
    for (const ad of pending) {
      await tgCall('sendMessage', {
        chat_id: target.chat_id,
        text: ad.ai_message,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      markSent.run(ad.id, target.chat_id);
      console.log(`Envoyé à ${target.title} : ${ad.title}`);
    }
  }
}

async function main() {
  try {
    await runBot();
  } finally {
    // Force le checkpoint WAL dans depinfo.sqlite avant la fin du job GitHub Actions
    db.close();
  }
}

main().catch((err) => {
  console.error('Erreur fatale :', err.message);
  process.exit(1);
});