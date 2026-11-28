import axios from 'axios';
import * as cheerio from 'cheerio';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import { OpenRouter } from '@openrouter/sdk';

const TARGET_URL = 'https://depinfoskikda.com/';
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
// Renseigne ton ID Telegram numérique (ex: "123456789") dans ADMIN_CHAT_ID sur GitHub Secrets
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '';

if (!TELEGRAM_TOKEN || !OPENROUTER_API_KEY) {
  throw new Error('Variables TELEGRAM_TOKEN et OPENROUTER_API_KEY manquantes.');
}

const TG_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;
const openrouter = new OpenRouter({ apiKey: OPENROUTER_API_KEY });

const PROMOTIONS = [
  'licence1',
  'licence2',
  'licence3_isil',
  'licence3_si',
  'master1_ds',
  'master1_glaa',
  'master1_ia',
  'master1_isi',
  'master1_rsd',
  'master1_si',
  'master2_glaa',
  'master2_ia',
  'master2_isi',
  'master2_rsd',
  'master2_si'
];

function buildPromotionKeyboard() {
  const rows = [];
  for (let i = 0; i < PROMOTIONS.length; i += 2) {
    const row = [
      {
        text: PROMOTIONS[i],
        callback_data: `year:${PROMOTIONS[i]}`
      }
    ];
    if (PROMOTIONS[i + 1]) {
      row.push({
        text: PROMOTIONS[i + 1],
        callback_data: `year:${PROMOTIONS[i + 1]}`
      });
    }
    rows.push(row);
  }
  return { inline_keyboard: rows };
}

async function tgCall(method, payload = {}) {
  const { data } = await axios.post(`${TG_API}/${method}`, payload);
  return data.result;
}

function initDatabase(db) {
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS state (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      username TEXT,
      full_name TEXT,
      step TEXT NOT NULL DEFAULT 'choose_year',
      annee TEXT,
      groupe TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      annee TEXT NOT NULL,
      groupe TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS targets (
      chat_id TEXT PRIMARY KEY,
      title TEXT,
      chat_type TEXT,
      owner_user_id TEXT,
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

  // Migration : ajoute les colonnes manquantes aux bases créées par les versions précédentes
  const targetColumns = db.prepare('PRAGMA table_info(targets)').all().map((col) => col.name);
  if (!targetColumns.includes('owner_user_id')) {
    db.exec('ALTER TABLE targets ADD COLUMN owner_user_id TEXT');
  }
}

function makeHash(annee, author, publishedDate, title, body) {
  return crypto
    .createHash('sha256')
    .update(`${annee}|${author}|${publishedDate}|${title}|${body}`)
    .digest('hex');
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
Cible : Année = ${cfg.annee}, Section = ${cfg.section || '1'}, Groupe = ${cfg.groupe}.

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

async function syncAndSendForTargets(db, targetList) {
  if (!targetList || targetList.length === 0) return;

  const checkExists = db.prepare('SELECT id FROM announcements WHERE hash = ?');
  const insertAd = db.prepare(`
    INSERT OR IGNORE INTO announcements
      (hash, annee, author, published_date, title, body, priority_score, badge_urgence, ai_message, is_relevant)
    VALUES
      (@hash, @annee, @author, @published_date, @title, @body, @priority_score, @badge_urgence, @ai_message, @is_relevant)
  `);

  const uniqueConfigs = new Map();
  for (const t of targetList) {
    const key = `${t.annee}|${t.section || '1'}|${t.groupe || '4'}`;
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
  const markSent = db.prepare(
    'INSERT OR IGNORE INTO deliveries (announcement_id, chat_id) VALUES (?, ?)'
  );

  for (const target of targetList) {
    const pending = findPending.all(target.annee, target.chat_id);
    for (const ad of pending) {
      await tgCall('sendMessage', {
        chat_id: target.chat_id,
        text: ad.ai_message,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
      markSent.run(ad.id, target.chat_id);
    }
  }
}

async function processUpdates(db) {
  const row = db.prepare("SELECT value FROM state WHERE key = 'tg_offset'").get();
  let offset = row ? Number(row.value) : 0;

  const updates = await tgCall('getUpdates', {
    offset,
    timeout: 1,
    allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member']
  });

  console.log(`getUpdates : ${updates?.length || 0} mise(s) à jour récupérée(s)`);
  if (!updates || updates.length === 0) return;

  const getUser = db.prepare('SELECT * FROM users WHERE user_id = ?');
  const upsertUser = db.prepare(`
    INSERT INTO users (user_id, username, full_name, step, status)
    VALUES (@user_id, @username, @full_name, @step, @status)
    ON CONFLICT(user_id) DO UPDATE SET
      username = excluded.username,
      full_name = excluded.full_name,
      updated_at = CURRENT_TIMESTAMP
  `);

  const upsertTarget = db.prepare(`
    INSERT INTO targets (chat_id, title, chat_type, owner_user_id, annee, section, groupe, active)
    VALUES (@chat_id, @title, @chat_type, @owner_user_id, @annee, @section, @groupe, @active)
    ON CONFLICT(chat_id) DO UPDATE SET
      title = excluded.title,
      chat_type = excluded.chat_type,
      owner_user_id = COALESCE(excluded.owner_user_id, targets.owner_user_id),
      annee = excluded.annee,
      groupe = excluded.groupe,
      active = excluded.active
  `);

  for (const upd of updates) {
    offset = Math.max(offset, upd.update_id + 1);

    // 1. Clic sur bouton inline (choix année ou validation admin)
    if (upd.callback_query) {
      const cq = upd.callback_query;
      const data = cq.data || '';
      const fromId = String(cq.from.id);

      await tgCall('answerCallbackQuery', { callback_query_id: cq.id }).catch(() => {});

      if (data.startsWith('year:')) {
        const chosenYear = data.replace('year:', '');
        if (!PROMOTIONS.includes(chosenYear)) continue;

        const existing = getUser.get(fromId);
        if (!existing) {
          upsertUser.run({
            user_id: fromId,
            username: cq.from.username || null,
            full_name: [cq.from.first_name, cq.from.last_name].filter(Boolean).join(' '),
            step: 'waiting_group',
            status: 'pending_setup'
          });
        }

        db.prepare(`
          UPDATE users
          SET annee = ?, step = 'waiting_group', updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).run(chosenYear, fromId);

        await tgCall('sendMessage', {
          chat_id: cq.message.chat.id,
          text:
            `✅ Année sélectionnée : <b>${chosenYear}</b>\n\n` +
            `Maintenant, entre ton <b>numéro de groupe</b> (ex: <code>4</code>) :`,
          parse_mode: 'HTML'
        });
      } else if (data.startsWith('approve:') || data.startsWith('reject:')) {
        const [action, reqIdStr] = data.split(':');
        const reqId = Number(reqIdStr);
        const reqRow = db.prepare('SELECT * FROM requests WHERE id = ?').get(reqId);

        if (!reqRow || reqRow.status !== 'pending') {
          await tgCall('sendMessage', {
            chat_id: cq.message.chat.id,
            text: 'ℹ️ Cette demande a déjà été traitée.'
          });
          continue;
        }

        if (action === 'approve') {
          db.prepare("UPDATE requests SET status = 'approved' WHERE id = ?").run(reqId);
          db.prepare(
            "UPDATE users SET status = 'approved', step = 'approved', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?"
          ).run(reqRow.user_id);

          await tgCall('sendMessage', {
            chat_id: cq.message.chat.id,
            text: `✅ Demande #${reqId} acceptée pour l'utilisateur <code>${reqRow.user_id}</code> (${reqRow.annee}, Groupe ${reqRow.groupe}).`,
            parse_mode: 'HTML'
          });

          await tgCall('sendMessage', {
            chat_id: reqRow.user_id,
            text:
              `🎉 <b>Ta demande a été acceptée !</b>\n` +
              `Configuration validée : <b>${reqRow.annee} — Groupe ${reqRow.groupe}</b>\n\n` +
              `Ajoute maintenant le bot en <b>administrateur</b> de ton groupe ou canal, puis envoie <code>/depinfo</code> dans le groupe pour démarrer.`,
            parse_mode: 'HTML'
          });
        } else {
          db.prepare("UPDATE requests SET status = 'rejected' WHERE id = ?").run(reqId);
          db.prepare(
            "UPDATE users SET status = 'rejected', step = 'choose_year', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?"
          ).run(reqRow.user_id);

          await tgCall('sendMessage', {
            chat_id: cq.message.chat.id,
            text: `❌ Demande #${reqId} refusée.`,
            parse_mode: 'HTML'
          });

          await tgCall('sendMessage', {
            chat_id: reqRow.user_id,
            text:
              `❌ <b>Ta demande n'a pas été acceptée.</b>\n` +
              `Tu peux relancer <code>/start</code> si tu souhaites soumettre une nouvelle demande.`,
            parse_mode: 'HTML'
          });
        }
      }
      continue;
    }

    // 2. Ajout / promotion du bot dans un groupe ou canal
    if (upd.my_chat_member) {
      const chat = upd.my_chat_member.chat;
      const actor = upd.my_chat_member.from;
      const newStatus = upd.my_chat_member.new_chat_member?.status;

      if (chat.type !== 'private' && newStatus === 'administrator') {
        const owner = actor ? getUser.get(String(actor.id)) : null;
        if (owner && owner.status === 'approved' && owner.annee && owner.groupe) {
          upsertTarget.run({
            chat_id: String(chat.id),
            title: chat.title || String(chat.id),
            chat_type: chat.type,
            owner_user_id: String(actor.id),
            annee: owner.annee,
            section: '1',
            groupe: owner.groupe,
            active: 1
          });

          await tgCall('sendMessage', {
            chat_id: chat.id,
            text:
              `✅ <b>Bot activé dans ce groupe !</b>\n` +
              `Configuration liée : <b>${owner.annee} — Groupe ${owner.groupe}</b>\n` +
              `Tape <code>/depinfo</code> pour récupérer et envoyer les annonces.`,
            parse_mode: 'HTML'
          }).catch(() => {});
        }
      } else if (chat.type !== 'private' && ['left', 'kicked'].includes(newStatus)) {
        db.prepare('UPDATE targets SET active = 0 WHERE chat_id = ?').run(String(chat.id));
      }
      continue;
    }

    // 3. Messages privés ou de groupe/canal
    const msg = upd.message || upd.channel_post;
    if (!msg || !msg.text) continue;

    const chat = msg.chat;
    const text = msg.text.trim();
    const senderId = msg.from ? String(msg.from.id) : String(chat.id);

    // Commande /depinfo dans un groupe ou canal
    if (chat.type !== 'private' && text.startsWith('/depinfo')) {
      let target = db.prepare('SELECT * FROM targets WHERE chat_id = ?').get(String(chat.id));
      const owner = getUser.get(senderId);

      if (!target && owner && owner.status === 'approved' && owner.annee && owner.groupe) {
        upsertTarget.run({
          chat_id: String(chat.id),
          title: chat.title || String(chat.id),
          chat_type: chat.type,
          owner_user_id: senderId,
          annee: owner.annee,
          section: '1',
          groupe: owner.groupe,
          active: 1
        });
        target = db.prepare('SELECT * FROM targets WHERE chat_id = ?').get(String(chat.id));
      }

      if (!target || target.active !== 1) {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `⚠️ Ce groupe n'est pas encore activé ou la demande de l'utilisateur n'a pas encore été acceptée par l'admin.`,
          parse_mode: 'HTML'
        });
        continue;
      }

      await tgCall('sendMessage', {
        chat_id: chat.id,
        text: `⏳ Recherche des annonces pour <b>${target.annee} — Groupe ${target.groupe}</b>...`,
        parse_mode: 'HTML'
      });

      await syncAndSendForTargets(db, [target]);
      continue;
    }

    // Parcours en discussion privée (1 -> 2 -> 3)
    if (chat.type === 'private') {
      const user = getUser.get(senderId);

      if (text === '/start') {
        upsertUser.run({
          user_id: senderId,
          username: msg.from?.username || null,
          full_name: [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' '),
          step: 'choose_year',
          status: 'choosing_year'
        });

        db.prepare(`
          UPDATE users
          SET step = 'choose_year', status = 'choosing_year', annee = NULL, groupe = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).run(senderId);

        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `👋 <b>Bienvenue sur le bot des annonces du Département d'Informatique (Skikda) !</b>\n\n` +
            `Étape 1/2 : <b>Choisis obligatoirement ton année / promotion</b> ci-dessous (l'envoi de message libre est bloqué tant que l'année n'est pas choisie) :`,
          parse_mode: 'HTML',
          reply_markup: buildPromotionKeyboard()
        });
        continue;
      }

      // Étape 1 : l'utilisateur n'a pas encore choisi d'année -> blocage de l'envoi libre
      if (!user || user.step === 'choose_year' || !user.annee) {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `🚫 <b>Envoi bloqué :</b> tu dois d'abord sélectionner ton année dans la liste ci-dessous avant d'envoyer un message :`,
          parse_mode: 'HTML',
          reply_markup: buildPromotionKeyboard()
        });
        continue;
      }

      // Étape 2 : l'utilisateur a choisi son année et doit entrer son numéro de groupe
      if (user.step === 'waiting_group') {
        const groupMatch = text.match(/^\d{1,2}$/);
        if (!groupMatch) {
          await tgCall('sendMessage', {
            chat_id: chat.id,
            text: `⚠️ Entre uniquement un <b>numéro de groupe valide</b> (ex: <code>4</code>).`,
            parse_mode: 'HTML'
          });
          continue;
        }

        const groupeNum = groupMatch[0];
        db.prepare(`
          UPDATE users
          SET groupe = ?, step = 'pending_approval', status = 'pending_approval', updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).run(groupeNum, senderId);

        const reqInfo = db
          .prepare('INSERT INTO requests (user_id, annee, groupe, status) VALUES (?, ?, ?, ?)')
          .run(senderId, user.annee, groupeNum, 'pending');

        const reqId = reqInfo.lastInsertRowid;

        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `📨 <b>Demande envoyée avec succès à l'administrateur !</b>\n` +
            `• Année : <b>${user.annee}</b>\n` +
            `• Groupe : <b>${groupeNum}</b>\n` +
            `• Statut : <i>En attente d'acceptation</i>`,
          parse_mode: 'HTML'
        });

        if (ADMIN_CHAT_ID) {
          const usernameLabel = msg.from?.username ? `@${msg.from.username}` : 'sans @username';
          const fullNameLabel =
            [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || senderId;

          await tgCall('sendMessage', {
            chat_id: ADMIN_CHAT_ID,
            text:
              `📥 <b>Nouvelle demande d'accès (#${reqId})</b>\n` +
              `• Utilisateur : <b>${fullNameLabel}</b> (${usernameLabel} / ID: <code>${senderId}</code>)\n` +
              `• Année : <b>${user.annee}</b>\n` +
              `• Groupe : <b>${groupeNum}</b>`,
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [
                  { text: '✅ Accepter', callback_data: `approve:${reqId}` },
                  { text: '❌ Refuser', callback_data: `reject:${reqId}` }
                ]
              ]
            }
          });
        }
        continue;
      }

      if (user.step === 'pending_approval') {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text: `⏳ Ta demande est toujours <b>en attente d'acceptation</b> par l'administrateur.`,
          parse_mode: 'HTML'
        });
        continue;
      }

      if (user.status === 'approved') {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text:
            `✅ Ton accès est actif (<b>${user.annee} — Groupe ${user.groupe}</b>).\n` +
            `Ajoute le bot en <b>administrateur</b> de ton groupe ou canal, puis envoie <code>/depinfo</code> dans le groupe.`,
          parse_mode: 'HTML'
        });
      }
    }
  }

  db.prepare(`
    INSERT INTO state (key, value) VALUES ('tg_offset', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(String(offset));
}

async function run() {
  const db = new Database('./depinfo.sqlite');
  initDatabase(db);

  try {
    const me = await tgCall('getMe');
    console.log(`Bot connecté : @${me.username} (id: ${me.id})`);

    await processUpdates(db);

    // Envoi automatique périodique vers les groupes/canaux déjà actifs
    const activeTargets = db.prepare('SELECT * FROM targets WHERE active = 1').all();
    if (activeTargets.length > 0) {
      await syncAndSendForTargets(db, activeTargets);
    }
  } finally {
    db.pragma('wal_checkpoint(TRUNCATE)');
    db.close();
  }
}

run().catch((err) => {
  console.error('Erreur fatale :', err.response?.data || err);
  process.exit(1);
});
