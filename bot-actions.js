import axios from 'axios';
import * as cheerio from 'cheerio';
import crypto from 'crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@libsql/client';
import { OpenRouter } from '@openrouter/sdk';

const TARGET_URL = 'https://depinfoskikda.com/';
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

const MODE = process.env.MODE || 'scheduled';
const ACTION = process.env.ACTION || '';
const REQUEST_ID = process.env.REQUEST_ID ? Number(process.env.REQUEST_ID) : null;
const USER_ID = process.env.USER_ID || '';
const CHAT_ID = process.env.CHAT_ID || '';

if (!TELEGRAM_TOKEN || !OPENROUTER_API_KEY) {
  throw new Error('Variables TELEGRAM_TOKEN et OPENROUTER_API_KEY manquantes.');
}
if (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN) {
  throw new Error('Variables TURSO_DATABASE_URL et TURSO_AUTH_TOKEN manquantes.');
}

const TG_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;
const openrouter = new OpenRouter({ apiKey: OPENROUTER_API_KEY });
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function tgCall(method, payload = {}) {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const { data } = await axios.post(`${TG_API}/${method}`, payload, {
        timeout: 30000
      });
      return data.result;
    } catch (err) {
      const status = err?.response?.status;
      const retryAfter = err?.response?.data?.parameters?.retry_after;
      // Telegram limite les envois par chat (~1 msg/s) : on attend et on réessaie.
      if (status === 429 && attempt < 5) {
        await sleep(Math.max(Number(retryAfter) || 1, 1) * 1000 + 250);
        continue;
      }
      if ([500, 502, 503, 504].includes(status) && attempt < 5) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}

async function ensureSchema() {
  const statements = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
    .split(';')
    .map((sql) => sql.trim())
    .filter(Boolean);
  for (const sql of statements) await db.execute(sql);

  const ensureColumn = async (table, column, definition) => {
    const columns = await db.execute(`PRAGMA table_info(${table})`);
    if (!columns.rows.some((col) => col.name === column)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };
  await ensureColumn('requests', 'admin_message_id', 'INTEGER');
  await ensureColumn('requests', 'decision_notified', 'INTEGER DEFAULT 0');
  await ensureColumn('announcements', 'is_important', 'INTEGER DEFAULT 0');
  await ensureColumn('announcements', 'event_at', 'TEXT');
  await ensureColumn('announcements', 'download_url', 'TEXT');
  await ensureColumn('deliveries', 'message_id', 'INTEGER');
  await ensureColumn('deliveries', 'pinned', 'INTEGER DEFAULT 0');
  await ensureColumn('deliveries', 'reminded', 'INTEGER DEFAULT 0');
}

function makeHash(annee, author, publishedDate, title, body) {
  return crypto
    .createHash('sha256')
    .update(`${annee}|${author}|${publishedDate}|${title}|${body}`)
    .digest('hex');
}

const MONTHS = {
  janvier: 1, fevrier: 2, 'février': 2, mars: 3, avril: 4, mai: 5, juin: 6,
  juillet: 7, aout: 8, 'août': 8, septembre: 9, octobre: 10, novembre: 11,
  decembre: 12, 'décembre': 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'مايو': 5, 'يونيو': 6,
  'يوليو': 7, 'أغسطس': 8, 'سبتمبر': 9, 'أكتوبر': 10, 'نوفمبر': 11,
  'ديسمبر': 12
};

function normalizeText(value) {
  return String(value || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

// Toutes les dates sont manipulées en heure d'Algérie (UTC+1), quel que soit
// le fuseau de la machine qui exécute le workflow.
const ALGERIA_TZ = 'Africa/Algiers';

function startOfToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ALGERIA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const value = (type) => Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(value('year'), value('month') - 1, value('day')));
}

function buildDate(day, month, year) {
  const monthNum = typeof month === 'number' ? month : MONTHS[String(month).toLowerCase()];
  if (!monthNum || !day || day < 1 || day > 31) return null;
  let y = year ? Number(year) : startOfToday().getUTCFullYear();
  if (!year) {
    const candidate = new Date(Date.UTC(y, monthNum - 1, day));
    const today = startOfToday();
    if (candidate < new Date(today.getTime() - 30 * 86400000)) y += 1;
  }
  return new Date(Date.UTC(y, monthNum - 1, day));
}

function parseDateString(value) {
  const text = normalizeText(value);
  const match = text.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?/);
  if (!match) return null;
  return buildDate(Number(match[1]), Number(match[2]), match[3]);
}

function extractEventDates(text) {
  const normalized = normalizeText(text).toLowerCase();
  const dates = [];
  const monthPattern = Object.keys(MONTHS).join('|');

  const dayFirst = new RegExp(`(\\d{1,2})\\s+(${monthPattern})\\s*(\\d{4})?`, 'gi');
  let m;
  while ((m = dayFirst.exec(normalized))) {
    const d = buildDate(Number(m[1]), m[2], m[3]);
    if (d) dates.push(d);
  }

  const monthFirst = new RegExp(`(${monthPattern})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?`, 'gi');
  while ((m = monthFirst.exec(normalized))) {
    const d = buildDate(Number(m[2]), m[1], m[3]);
    if (d) dates.push(d);
  }

  const slash = new RegExp('(\\d{1,2})\\s*/\\s*(\\d{1,2})(?:\\s*/\\s*(\\d{4}))?', 'g');
  while ((m = slash.exec(normalized))) {
    const d = parseDateString(m[0]);
    if (d) dates.push(d);
  }

  const relative = /(aujourd'hui|aujourdhui|demain|today|tomorrow|cette semaine|this week)/i.test(normalized);
  return { dates, relative };
}

function extractGroups(text) {
  const normalized = normalizeText(text);
  const groups = new Set();
  const groupPattern = /(?:groupe|group|فوج|الفوج|الفوجين)\s*([0-9\s,&etو|-]+)/gi;
  let m;
  while ((m = groupPattern.exec(normalized))) {
    for (const n of m[1].match(/\d{1,2}/g) || []) groups.add(Number(n));
  }
  const shortPattern = /\bG\s*0?(\d{1,2})\b/gi;
  while ((m = shortPattern.exec(normalized))) groups.add(Number(m[1]));
  return groups;
}

function extractSections(text) {
  const normalized = normalizeText(text);
  const sections = new Set();
  const pattern = /(?:section|الشعبة)\s*0?(\d{1,2})/gi;
  let m;
  while ((m = pattern.exec(normalized))) sections.add(Number(m[1]));
  return sections;
}

// Filtre déterministe : date passée ou autre groupe/section => on n'envoie pas.
function isAnnouncementRelevant(item, cfg) {
  const text = `${item.title || ''}\n${item.body || ''}`;
  const groups = extractGroups(text);
  const targetGroup = Number(cfg.groupe);
  if (groups.size && !groups.has(targetGroup)) return false;

  const sections = extractSections(text);
  const targetSection = Number(cfg.section || '1');
  if (sections.size && !sections.has(targetSection)) return false;

  const today = startOfToday();
  const { dates, relative } = extractEventDates(text);
  if (dates.length) {
    return Math.max(...dates.map((d) => d.getTime())) >= today.getTime();
  }

  const published = parseDateString(item.publishedDate);
  const recent = published && published >= new Date(today.getTime() - 2 * 86400000);
  if (relative) return Boolean(recent);
  return Boolean(recent);
}

async function scrapeByYear(annee) {
  const { data: html } = await axios.get(TARGET_URL, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  });

  const $ = cheerio.load(html);
  const items = [];

  $('div.member').each((_, el) => {
    const card = $(el);
    const head = card.find('.affichage-head.member-info');
    const badges = head
      .find('.badge')
      .map((_, b) => $(b).text().trim().toLowerCase())
      .get();
    const metaText = head.find('.text-muted').text();

    if (!badges.includes(annee) && !metaText.toLowerCase().includes(annee)) return;

    const author = head.find('h4').first().text().trim().replace(/\s+/g, ' ');
    const dateMatch = metaText.match(/\d{2}\/\d{2}\/\d{4}/);
    const publishedDate = dateMatch ? dateMatch[0] : 'Inconnue';
    const title = card
      .find('h4.text-decoration-underline')
      .first()
      .text()
      .trim()
      .replace(/\s+/g, ' ');
    const body = card
      .find('p.affichage-message')
      .text()
      .replace(/\u2028|\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n');

    // Lien direct vers le fichier joint (ex. « Télécharger 📎 » sur le site).
    const attachment = card
      .find('a')
      .filter((_, el) => {
        const href = $(el).attr('href') || '';
        const label = $(el).text().trim().toLowerCase();
        return (
          href.includes('/storage/uploads/') ||
          label.includes('télécharger') ||
          label.includes('telecharger') ||
          $(el).hasClass('text-danger')
        );
      })
      .first();
    const rawDownload = attachment.attr('href');
    let downloadUrl = null;
    if (rawDownload) {
      try {
        downloadUrl = new URL(rawDownload, TARGET_URL).toString();
      } catch {
        downloadUrl = rawDownload;
      }
    }

    if (title || body) {
      items.push({
        hash: makeHash(annee, author, publishedDate, title, body),
        annee,
        author,
        publishedDate,
        title,
        body,
        downloadUrl
      });
    }
  });

  return items;
}

// Date/heure de l'événement (utile pour épingler, rappeler et désépingler).
function extractEventDateTime(item) {
  const text = `${item.title || ''}\n${item.body || ''}`;
  const { dates } = extractEventDates(text);
  const today = startOfToday();
  const upcoming = dates.filter((d) => d >= today).sort((a, b) => a - b);
  if (!upcoming.length) return null;

  const normalized = normalizeText(text);
  // On exige "14h", "14h30" ou "14:30" : un simple "Groupe 4 :" ne doit pas
  // être pris pour une heure.
  const timeMatch = normalized.match(
    /(\d{1,2})\s*(?:h\s*:?\s*(\d{2})?|heures?\s*(\d{2})?|:(\d{2}))/i
  );
  let hours = 12;
  let minutes = 0;
  if (timeMatch) {
    hours = Number(timeMatch[1]);
    minutes = Number(timeMatch[2] || timeMatch[3] || timeMatch[4] || 0);
    if (hours > 23 || minutes > 59) {
      hours = 12;
      minutes = 0;
    }
  }

  const date = upcoming[0];
  // 14h local = 13h UTC (l'Algérie est en UTC+1, sans heure d'été).
  const event = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hours - 1, minutes)
  );
  return event.toISOString();
}

// Une annonce est "importante" : interro/examen, changement de salle,
// absence de prof, heure/séance ajoutée, report/annulation, urgence.
function isImportantAnnouncement(item, ai = {}) {
  const text = normalizeText(`${item.title || ''}\n${item.body || ''}`).toLowerCase();
  const patterns = [
    /interro[gation]?/,
    /examen/,
    /contrôle|controle/,
    /partiel/,
    /devoir/,
    /changement de salle|salle de remplacement|décal|decal|report|annul|supprim/,
    /absence|absent/,
    /ajout|séance supplémentaire|seance supplementaire|heure supplémentaire|heures sup/,
    /urgent|important|impératif|imperatif/,
    /امتحان|اختبار|غياب|قاعة|تعديل|إضافة|إلغاء|مؤجل/
  ];
  const byKeyword = patterns.some((re) => re.test(text));
  return byKeyword || ai.is_important === true || Number(ai.priority_score) >= 90;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// On retire les liens « Voir l'annonce / Plus d'infos » que l'IA ajoute par
// habitude, et on garantit la présence du nom de l'auteur.
function cleanAiMessage(text, author) {
  let message = String(text || '')
    .replace(/\\n/g, '\n')
    .replace(/<a\b[^>]*href=["'][^"']*depinfoskikda\.com[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/[^\n]*(?:voir l'annonce|plus d'infos|voir plus|site web)[^\n]*/gi, '')
    .replace(/[^\n]*depinfoskikda\.com[^\n]*/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const name = String(author || '').replace(/\s+/g, ' ').trim();
  if (name && !message.toLowerCase().includes(name.toLowerCase())) {
    message += `\n\n👤 Auteur : <b>${escapeHtml(name)}</b>`;
  }
  return message;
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
Cible : Année = ${cfg.annee}, Section = ${cfg.section || '1'}, Groupe = ${cfg.groupe || '4'}.

Auteur des annonces : ${cfg.author || 'voir champ author de chaque annonce'}.

Nouvelles annonces non encore vues :
${JSON.stringify(newAds, null, 2)}

Consignes STRICTES :
1. Lis chaque annonce et cherche la date de l'événement (pas la date de publication). "is_relevant" = false si TOUTES les dates trouvées sont antérieures à aujourd'hui (${todayStr}), ou si l'annonce ne concerne que d'autres groupes que ${cfg.groupe || '4'} ou d'autres sections que ${cfg.section || '1'}. Sinon true.
2. "priority_score" : 90-100 si demain/48h, 70-89 cette semaine, 40-69 sinon.
3. "ai_message" : message Telegram vivant, clair, avec emojis, horaire mis en gras (<b>...</b>). Utilise de VRAIES lignes (pas les caractères backslash-n). N'AJOUTE AUCUN lien vers le site (« Voir l'annonce », « Plus d'infos », etc.) : le bot s'en charge séparément. Utilise uniquement les balises HTML Telegram (<b>, <i>, <code>).

4. "is_important" : true pour une interrogation, un examen, un contrôle, un ajout d'heure ou de séance, une absence de professeur, un changement de salle, un report ou une annulation. false pour une information calme (cours, document, rappel général).
5. "event_at" : date et heure de l'événement au format ISO local "AAAA-MM-JJTHH:mm", déduites du texte de l'annonce (pas la date de publication).

Réponds UNIQUEMENT avec un tableau JSON contenant EXACTEMENT une entrée par annonce reçue, avec son "hash" :
[{"hash":"...","is_relevant":true,"is_important":true,"event_at":"2026-11-29T14:00","priority_score":95,"badge_urgence":"🚨 URGENT","ai_message":"..."}]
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

async function syncAndSendForTargets(targetList) {
  if (!targetList || targetList.length === 0) return;

  const uniqueConfigs = new Map();
  for (const t of targetList) {
    const key = `${t.annee}|${t.section || '1'}|${t.groupe || '4'}`;
    if (!uniqueConfigs.has(key)) uniqueConfigs.set(key, t);
  }

  for (const cfg of uniqueConfigs.values()) {
    const scraped = await scrapeByYear(cfg.annee);
    const unseen = [];
    for (const item of scraped) {
      const exists = await db.execute({
        sql: 'SELECT id FROM announcements WHERE hash = ?',
        args: [item.hash]
      });
      if (exists.rows.length === 0) unseen.push(item);
    }

    if (unseen.length === 0) continue;

    // 1er filtre déterministe : on ne présente à l'IA que les annonces
    // dont la date n'est pas passée et qui visent la bonne classe.
    const candidates = unseen.filter((item) => isAnnouncementRelevant(item, cfg));
    console.log(
      `${cfg.annee} / Groupe ${cfg.groupe} : ${scraped.length} annonces, ` +
        `${candidates.length} après filtre date/groupe.`
    );

    let aiResults = [];
    if (candidates.length) {
      aiResults = await analyzeWithAI(candidates, cfg);
    }
    const aiMap = new Map(aiResults.filter((r) => r?.hash).map((r) => [r.hash, r]));
    const candidateHashes = new Set(candidates.map((item) => item.hash));

    for (const item of unseen) {
      const ai = aiMap.get(item.hash) || {};
      const relevant = candidateHashes.has(item.hash) && ai.is_relevant !== false;
      await db.execute({
        sql: `
          INSERT OR IGNORE INTO announcements
            (hash, annee, author, published_date, title, body, priority_score, badge_urgence, ai_message,
             is_relevant, is_important, event_at, download_url)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          item.hash,
          item.annee,
          item.author,
          item.publishedDate,
          item.title,
          item.body,
          Number(ai.priority_score) || 50,
          ai.badge_urgence || '📢 INFO',
          cleanAiMessage(
            ai.ai_message || `📌 <b>${escapeHtml(item.title)}</b>\n\n${escapeHtml(item.body)}`,
            item.author
          ),
          relevant ? 1 : 0,
          relevant && isImportantAnnouncement(item, ai) ? 1 : 0,
          relevant ? extractEventDateTime(item) || ai.event_at || null : null,
          item.downloadUrl || null
        ]
      });
    }
  }

  for (const target of targetList) {
    const pending = await db.execute({
      sql: `
        SELECT a.* FROM announcements a
        WHERE a.annee = ? AND a.is_relevant = 1
          AND NOT EXISTS (
            SELECT 1 FROM deliveries d
            WHERE d.announcement_id = a.id AND d.chat_id = ?
          )
        ORDER BY a.priority_score DESC, a.id DESC
      `,
      args: [String(target.annee), String(target.chat_id)]
    });

    // Re-vérification à l'envoi : une annonce stockée comme pertinente peut
    // avoir une date désormais dépassée ou viser un autre groupe.
    const due = pending.rows.filter((ad) => isAnnouncementRelevant(ad, target));

    for (const ad of due) {
      const payload = {
        chat_id: String(target.chat_id),
        text: ad.ai_message,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      };
      if (ad.download_url) {
        payload.reply_markup = {
          inline_keyboard: [
            [{ text: '📎 Télécharger', url: ad.download_url }]
          ]
        };
      }
      const sent = await tgCall('sendMessage', payload);
      const messageId = sent?.message_id || null;
      await db.execute({
        sql: `INSERT OR REPLACE INTO deliveries
              (announcement_id, chat_id, message_id, pinned, reminded)
              VALUES (?, ?, ?, 0, 0)`,
        args: [ad.id, String(target.chat_id), messageId]
      });

      let pinned = false;
      if (Number(ad.is_important) === 1 && messageId) {
        try {
          await tgCall('pinChatMessage', {
            chat_id: String(target.chat_id),
            message_id: messageId,
            disable_notification: true
          });
          await db.execute({
            sql: 'UPDATE deliveries SET pinned = 1 WHERE announcement_id = ? AND chat_id = ?',
            args: [ad.id, String(target.chat_id)]
          });
          pinned = true;
        } catch (err) {
          console.log(
            `Épinglage impossible dans ${target.title || target.chat_id} ` +
              `(le bot doit être admin avec le droit « épingler des messages ») : ` +
              `${err?.response?.data?.description || err.message}`
          );
        }
      }

      console.log(
        `Envoyé à ${target.title || target.chat_id} : ${ad.title}${pinned ? ' (épinglé)' : ''}`
      );
      // Espacement pour respecter la limite Telegram (~1 message/seconde par chat).
      await sleep(1100);
    }
  }

  await managePinnedMessages();
}

// Épingle : on retire les messages importants une fois l'événement passé,
// et on envoie un rappel 20h avant l'événement (une seule fois).
async function managePinnedMessages() {
  const { rows } = await db.execute(`
    SELECT d.chat_id, d.message_id, d.pinned, d.reminded,
           a.id AS announcement_id, a.title, a.event_at
    FROM deliveries d
    JOIN announcements a ON a.id = d.announcement_id
    WHERE d.pinned = 1
  `);

  const now = Date.now();
  for (const row of rows) {
    if (!row.event_at) continue;
    const eventTime = new Date(row.event_at).getTime();
    if (!Number.isFinite(eventTime)) continue;

    if (Number(row.pinned) === 1 && eventTime <= now) {
      try {
        await tgCall('unpinChatMessage', {
          chat_id: row.chat_id,
          message_id: row.message_id
        });
        console.log(`Désépinglé dans ${row.chat_id} : ${row.title}`);
      } catch (err) {
        console.log(`Désépinglage impossible dans ${row.chat_id} : ${err.message}`);
      }
      await db.execute({
        sql: 'UPDATE deliveries SET pinned = 0 WHERE announcement_id = ? AND chat_id = ?',
        args: [row.announcement_id, row.chat_id]
      });
      continue;
    }

    const inTwentyHours = eventTime - now;
    if (
      Number(row.reminded) === 0 &&
      inTwentyHours > 0 &&
      inTwentyHours <= 20 * 60 * 60 * 1000
    ) {
      const when = new Date(eventTime).toLocaleString('fr-FR', {
        timeZone: ALGERIA_TZ,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit'
      });
      await tgCall('sendMessage', {
        chat_id: row.chat_id,
        text:
          `⏰ <b>Rappel — l'événement approche !</b>\n` +
          `${row.title ? `<b>${escapeHtml(row.title)}</b>\n` : ''}` +
          `📅 ${when}\n\n` +
          `Plus que quelques heures avant le début.`,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      await db.execute({
        sql: 'UPDATE deliveries SET reminded = 1 WHERE announcement_id = ? AND chat_id = ?',
        args: [row.announcement_id, row.chat_id]
      });
      console.log(`Rappel 20h envoyé dans ${row.chat_id} : ${row.title}`);
      await sleep(1100);
    }
  }
}

async function notifyAdmin() {
  if (!ADMIN_CHAT_ID) {
    console.log('ADMIN_CHAT_ID non défini : notification admin ignorée.');
    return;
  }
  if (!REQUEST_ID) return;

  const found = await db.execute({
    sql: 'SELECT * FROM requests WHERE id = ?',
    args: [REQUEST_ID]
  });
  const request = found.rows[0];
  if (!request || request.status !== 'pending') return;

  const foundUser = await db.execute({
    sql: 'SELECT * FROM users WHERE user_id = ?',
    args: [String(request.user_id)]
  });
  const user = foundUser.rows[0] || {};

  const sent = await tgCall('sendMessage', {
    chat_id: ADMIN_CHAT_ID,
    text:
      `📥 <b>Nouvelle demande d'accès (#${request.id})</b>\n` +
      `• Utilisateur : <b>${user.full_name || 'inconnu'}</b> ` +
      `(${user.username ? '@' + user.username : 'sans username'} / ID: <code>${request.user_id}</code>)\n` +
      `• Promotion : <b>${request.annee}</b>\n` +
      `• Groupe : <b>${request.groupe}</b>`,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Accepter', callback_data: `approve:${request.id}` },
          { text: '❌ Refuser', callback_data: `reject:${request.id}` }
        ]
      ]
    }
  });
  if (sent?.message_id) {
    await db.execute({
      sql: 'UPDATE requests SET admin_message_id = ? WHERE id = ?',
      args: [sent.message_id, REQUEST_ID]
    });
  }
  console.log(`Demande #${request.id} envoyée à l'admin.`);
}

async function applyAdminDecision() {
  if (!REQUEST_ID) return;

  const found = await db.execute({
    sql: 'SELECT * FROM requests WHERE id = ?',
    args: [REQUEST_ID]
  });
  const request = found.rows[0];
  if (!request) return;

  // Le Worker a déjà pu mettre la demande au statut final : on accepte les deux états.
  const expected = ACTION === 'approve' ? 'approved' : 'rejected';
  if (!['pending', expected].includes(String(request.status))) {
    if (ADMIN_CHAT_ID) {
      await tgCall('sendMessage', {
        chat_id: ADMIN_CHAT_ID,
        text: `ℹ️ Demande #${REQUEST_ID} déjà traitée (${request.status}).`
      });
    }
    return;
  }
  if (Number(request.decision_notified) === 1) {
    console.log(`Demande #${REQUEST_ID} : notification déjà envoyée.`);
    return;
  }

  const userId = String(request.user_id || USER_ID);
  const approved = ACTION === 'approve';
  const status = approved ? 'approved' : 'rejected';

  await db.batch([
    { sql: 'UPDATE requests SET status = ? WHERE id = ?', args: [status, REQUEST_ID] },
    {
      sql: `UPDATE users SET status = ?, step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [status, approved ? 'approved' : 'choose_year', userId]
    }
  ]);

  if (ADMIN_CHAT_ID) {
    const msgRow = await db.execute({
      sql: 'SELECT admin_message_id FROM requests WHERE id = ?',
      args: [REQUEST_ID]
    });
    const messageId = msgRow.rows[0]?.admin_message_id;
    if (messageId) {
      await tgCall('editMessageReplyMarkup', {
        chat_id: ADMIN_CHAT_ID,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] }
      }).catch(() => {});
    }

    await tgCall('sendMessage', {
      chat_id: ADMIN_CHAT_ID,
      text: approved
        ? `✅ Demande #${REQUEST_ID} acceptée pour <code>${userId}</code> (${request.annee}, Groupe ${request.groupe}).`
        : `❌ Demande #${REQUEST_ID} refusée.`,
      parse_mode: 'HTML'
    });
  }

  await tgCall('sendMessage', {
    chat_id: userId,
    text: approved
      ? `🎉 <b>Ta demande a été acceptée !</b>\n` +
        `Configuration validée : <b>${request.annee} — Groupe ${request.groupe}</b>\n\n` +
        `Pour démarrer le bot :\n` +
        `1️⃣ Ajoute <b>@depinfoski_bot</b> comme <b>administrateur</b> de ton groupe ou canal, avec l'autorisation d'envoyer des messages.\n` +
        `2️⃣ Tape <code>/depinfoski</code> dans ce groupe. Le bot répondra « DEP INFO SKI en marche » et lancera le scan des annonces.`
      : `❌ <b>Ta demande n'a pas été acceptée.</b>\nTu peux relancer <code>/start</code> pour soumettre une nouvelle demande.`,
    parse_mode: 'HTML'
  });

  await db.execute({
    sql: 'UPDATE requests SET decision_notified = 1 WHERE id = ?',
    args: [REQUEST_ID]
  });
  console.log(`Demande #${REQUEST_ID} : ${status}, notification envoyée.`);
}

async function scrapeForChat() {
  if (!CHAT_ID) return;
  const found = await db.execute({
    sql: 'SELECT * FROM targets WHERE chat_id = ?',
    args: [CHAT_ID]
  });
  const target = found.rows[0];
  if (!target || target.active !== 1) return;

  await syncAndSendForTargets([target]);
  console.log(`Scraping terminé pour ${target.title || CHAT_ID}.`);
}

async function scheduledRun() {
  const found = await db.execute('SELECT * FROM targets WHERE active = 1');
  await syncAndSendForTargets(found.rows);
  console.log(`Scraping planifié terminé (${found.rows.length} groupe(s)).`);
}

// Maintenance : corrige les messages déjà envoyés (liens retirés, auteur ajouté,
// bouton de téléchargement) sans renvoyer d'annonce en double.
async function refreshDeliveredMessages() {
  const { rows } = await db.execute(`
    SELECT d.chat_id, d.message_id, a.id AS announcement_id,
           a.ai_message, a.author, a.download_url
    FROM deliveries d
    JOIN announcements a ON a.id = d.announcement_id
    WHERE d.message_id IS NOT NULL
  `);

  for (const row of rows) {
    const text = cleanAiMessage(row.ai_message, row.author);
    if (text !== row.ai_message) {
      await db.execute({
        sql: 'UPDATE announcements SET ai_message = ? WHERE id = ?',
        args: [text, row.announcement_id]
      });
    }
    const payload = {
      chat_id: row.chat_id,
      message_id: row.message_id,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    };
    if (row.download_url) {
      payload.reply_markup = {
        inline_keyboard: [[{ text: '📎 Télécharger', url: row.download_url }]]
      };
    }
    try {
      await tgCall('editMessageText', payload);
      console.log(`Message ${row.message_id} mis à jour dans ${row.chat_id}.`);
    } catch (err) {
      console.log(`Mise à jour impossible pour ${row.message_id} : ${err.message}`);
    }
    await sleep(1100);
  }
}

async function main() {
  await ensureSchema();
  console.log(`Mode : ${MODE}`);

  switch (MODE) {
    case 'admin_request':
      await notifyAdmin();
      break;
    case 'admin_decision':
      await applyAdminDecision();
      break;
    case 'scrape':
      await scrapeForChat();
      break;
    case 'refresh':
      await refreshDeliveredMessages();
      break;
    default:
      await scheduledRun();
  }
}

main().catch((err) => {
  console.error('Erreur fatale :', err.response?.data || err);
  process.exit(1);
});
