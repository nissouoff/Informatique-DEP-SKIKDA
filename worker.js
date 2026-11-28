import { createClient } from '@libsql/client/web';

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

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    username TEXT,
    full_name TEXT,
    step TEXT NOT NULL DEFAULT 'choose_year',
    annee TEXT,
    groupe TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    annee TEXT NOT NULL,
    groupe TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS targets (
    chat_id TEXT PRIMARY KEY,
    title TEXT,
    chat_type TEXT,
    owner_user_id TEXT,
    annee TEXT NOT NULL DEFAULT 'licence2',
    section TEXT NOT NULL DEFAULT '1',
    groupe TEXT NOT NULL DEFAULT '4',
    active INTEGER DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS announcements (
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
    is_important INTEGER DEFAULT 0,
    event_at TEXT,
    download_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS deliveries (
    announcement_id INTEGER NOT NULL,
    chat_id TEXT NOT NULL,
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    message_id INTEGER,
    pinned INTEGER DEFAULT 0,
    reminded INTEGER DEFAULT 0,
    PRIMARY KEY (announcement_id, chat_id)
  )`
];

let schemaReady = false;

function client(env) {
  return createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN
  });
}

async function getDb(env) {
  const db = client(env);
  if (!schemaReady) {
    await db.batch(SCHEMA_STATEMENTS.map((sql) => ({ sql, args: [] })));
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
    schemaReady = true;
  }
  return db;
}

function promotionKeyboard() {
  const rows = [];
  for (let i = 0; i < PROMOTIONS.length; i += 2) {
    const row = [{ text: PROMOTIONS[i], callback_data: `year:${PROMOTIONS[i]}` }];
    if (PROMOTIONS[i + 1]) {
      row.push({ text: PROMOTIONS[i + 1], callback_data: `year:${PROMOTIONS[i + 1]}` });
    }
    rows.push(row);
  }
  return { inline_keyboard: rows };
}

async function tg(env, method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

async function dispatchWorkflow(env, inputs) {
  const res = await fetch(
    `https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/bot.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'content-type': 'application/json',
        'user-agent': 'depinfo-webhook'
      },
      body: JSON.stringify({ ref: 'main', inputs })
    }
  );
  if (!res.ok) {
    throw new Error(`workflow_dispatch: ${res.status} ${await res.text()}`);
  }
}

async function setCommands(env, scope, commands) {
  const data = await tg(env, 'setMyCommands', { commands, scope });
  return data;
}

async function upsertUser(db, id, from) {
  await db.execute({
    sql: `INSERT INTO users (user_id, username, full_name, step, status)
          VALUES (?, ?, ?, 'choose_year', 'choosing_year')
          ON CONFLICT(user_id) DO UPDATE SET
            username = excluded.username,
            full_name = excluded.full_name,
            updated_at = CURRENT_TIMESTAMP`,
    args: [
      String(id),
      from?.username || null,
      [from?.first_name, from?.last_name].filter(Boolean).join(' ') || null
    ]
  });
}

async function upsertTarget(db, chat, ownerId, annee, groupe) {
  await db.execute({
    sql: `INSERT INTO targets (chat_id, title, chat_type, owner_user_id, annee, section, groupe, active)
          VALUES (?, ?, ?, ?, ?, '1', ?, 1)
          ON CONFLICT(chat_id) DO UPDATE SET
            title = excluded.title,
            chat_type = excluded.chat_type,
            owner_user_id = COALESCE(excluded.owner_user_id, targets.owner_user_id),
            annee = excluded.annee,
            groupe = excluded.groupe,
            active = 1`,
    args: [
      String(chat.id),
      chat.title || chat.username || String(chat.id),
      chat.type,
      ownerId ? String(ownerId) : null,
      annee,
      String(groupe)
    ]
  });
}

async function removeKeyboard(env, cb) {
  await tg(env, 'editMessageReplyMarkup', {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    reply_markup: { inline_keyboard: [] }
  }).catch(() => {});
}

async function handleCallback(cb, env, db) {
  const data = cb.data || '';
  const fromId = String(cb.from.id);
  await tg(env, 'answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {});

  if (data.startsWith('year:')) {
    const year = data.slice(5);
    if (!PROMOTIONS.includes(year)) return;

    const row = await db.execute({ sql: 'SELECT * FROM users WHERE user_id = ?', args: [fromId] });
    if (row.rows.length === 0) await upsertUser(db, fromId, cb.from);

    await db.execute({
      sql: `UPDATE users SET annee = ?, step = 'waiting_group', status = 'choosing_year', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [year, fromId]
    });

    await tg(env, 'sendMessage', {
      chat_id: cb.message.chat.id,
      text:
        `✅ Année sélectionnée : <b>${year}</b>\n\n` +
        `Étape 2/2 : entre maintenant ton <b>numéro de groupe</b> (ex: <code>4</code>) :`,
      parse_mode: 'HTML'
    });
    return;
  }

  const match = data.match(/^(approve|reject):(\d+)$/);
  if (!match) return;

  const [, action, rawId] = match;
  const reqId = Number(rawId);
  const req = await db.execute({ sql: 'SELECT * FROM requests WHERE id = ?', args: [reqId] });
  const request = req.rows[0];
  if (!request || request.status !== 'pending') {
    // Ancien bouton déjà utilisé : on retire le clavier sans envoyer de message.
    await removeKeyboard(env, cb);
    return;
  }

  await removeKeyboard(env, cb);

  const status = action === 'approve' ? 'approved' : 'rejected';
  await db.batch([
    { sql: `UPDATE requests SET status = ? WHERE id = ?`, args: [status, reqId] },
    {
      sql: `UPDATE users SET status = ?, step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [status, action === 'approve' ? 'approved' : 'choose_year', String(request.user_id)]
    }
  ]);

  await dispatchWorkflow(env, {
    mode: 'admin_decision',
    action,
    request_id: String(reqId),
    user_id: String(request.user_id)
  });
}

async function handleMyChatMember(event, env, db) {
  const chat = event.chat;
  const status = event.new_chat_member?.status;

  if (chat.type === 'private') return;

  if (status === 'administrator') {
    const actorId = event.from?.id;
    const owner = await db.execute({
      sql: 'SELECT * FROM users WHERE user_id = ?',
      args: [String(actorId)]
    });
    const user = owner.rows[0];
    if (user && user.status === 'approved' && user.annee && user.groupe) {
      await upsertTarget(db, chat, actorId, user.annee, user.groupe);
      await tg(env, 'sendMessage', {
        chat_id: chat.id,
        text:
          `✅ <b>Bot activé dans ce groupe !</b>\n` +
          `Configuration liée : <b>${user.annee} — Groupe ${user.groupe}</b>\n` +
          `Tape <code>/depinfoski</code> pour récupérer et envoyer les annonces.`,
        parse_mode: 'HTML'
      }).catch(() => {});
    }
  } else if (status === 'left' || status === 'kicked') {
    await db.execute({
      sql: 'UPDATE targets SET active = 0 WHERE chat_id = ?',
      args: [String(chat.id)]
    });
  }
}

async function handleDepinfo(msg, env, db) {
  const chat = msg.chat;
  const senderId = msg.from ? String(msg.from.id) : String(chat.id);
  let target = await db.execute({
    sql: 'SELECT * FROM targets WHERE chat_id = ?',
    args: [String(chat.id)]
  });
  let t = target.rows[0];

  if (!t) {
    const owner = await db.execute({
      sql: 'SELECT * FROM users WHERE user_id = ?',
      args: [senderId]
    });
    const user = owner.rows[0];
    if (user && user.status === 'approved' && user.annee && user.groupe) {
      await upsertTarget(db, chat, senderId, user.annee, user.groupe);
      t = (
        await db.execute({
          sql: 'SELECT * FROM targets WHERE chat_id = ?',
          args: [String(chat.id)]
        })
      ).rows[0];
    }
  }

  if (!t || t.active !== 1) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: `⚠️ Ce groupe n'est pas activé ou la demande de l'utilisateur n'a pas encore été acceptée par l'admin.`,
      parse_mode: 'HTML'
    });
    return;
  }

  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text:
      `✅ <b>DEP INFO SKI en marche</b> !\n` +
      `⏳ Scan en cours pour <b>${t.annee} — Groupe ${t.groupe}</b>...`,
    parse_mode: 'HTML'
  });

  await dispatchWorkflow(env, { mode: 'scrape', chat_id: String(chat.id) });
}

async function handlePrivateMessage(msg, env, db) {
  const senderId = String(msg.from.id);
  const text = msg.text.trim();
  const chatId = msg.chat.id;

  if (text === '/start') {
    await upsertUser(db, senderId, msg.from);
    await db.execute({
      sql: `UPDATE users SET step = 'choose_year', status = 'choosing_year', annee = NULL, groupe = NULL, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [senderId]
    });
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text:
        `👋 <b>Bienvenue sur le bot des annonces du Département d'Informatique (Skikda) !</b>\n\n` +
        `Étape 1/2 : choisis obligatoirement ta <b>promotion</b> ci-dessous :`,
      parse_mode: 'HTML',
      reply_markup: promotionKeyboard()
    });
    return;
  }

  const found = await db.execute({ sql: 'SELECT * FROM users WHERE user_id = ?', args: [senderId] });
  const user = found.rows[0];

  if (!user || user.step === 'choose_year' || !user.annee) {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `🚫 Choisis d'abord ta promotion dans la liste ci-dessous :`,
      parse_mode: 'HTML',
      reply_markup: promotionKeyboard()
    });
    return;
  }

  if (user.step === 'waiting_group') {
    const match = text.match(/^\d{1,2}$/);
    if (!match) {
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: `⚠️ Entre uniquement un <b>numéro de groupe valide</b> (ex: <code>4</code>).`,
        parse_mode: 'HTML'
      });
      return;
    }

    const groupe = match[0];
    await db.execute({
      sql: `UPDATE users SET groupe = ?, step = 'pending_approval', status = 'pending_approval', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [groupe, senderId]
    });
    const inserted = await db.execute({
      sql: `INSERT INTO requests (user_id, annee, groupe, status) VALUES (?, ?, ?, 'pending')`,
      args: [senderId, String(user.annee), groupe]
    });

    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text:
        `📨 <b>Demande envoyée à l'administrateur !</b>\n` +
        `• Promotion : <b>${user.annee}</b>\n` +
        `• Groupe : <b>${groupe}</b>\n` +
        `• Statut : <i>en attente de réponse</i>`,
      parse_mode: 'HTML'
    });

    await dispatchWorkflow(env, {
      mode: 'admin_request',
      request_id: String(inserted.lastInsertRowid),
      user_id: senderId
    });
    return;
  }

  if (user.step === 'pending_approval') {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `⏳ Ta demande est toujours <b>en attente d'acceptation</b> par l'administrateur.`,
      parse_mode: 'HTML'
    });
    return;
  }

  if (user.status === 'approved') {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text:
        `✅ Ton accès est actif (<b>${user.annee} — Groupe ${user.groupe}</b>).\n` +
        `1️⃣ Ajoute le bot en <b>administrateur</b> de ton groupe ou canal (avec le droit d'envoyer des messages).\n` +
        `2️⃣ Tape <code>/depinfoski</code> dans ce groupe pour démarrer.`,
      parse_mode: 'HTML'
    });
  }
}

async function handleUpdate(update, env) {
  const db = await getDb(env);

  if (update.callback_query) {
    await handleCallback(update.callback_query, env, db);
    return;
  }

  if (update.my_chat_member) {
    await handleMyChatMember(update.my_chat_member, env, db);
    return;
  }

  const msg = update.message || update.channel_post;
  if (!msg || !msg.text) return;

  if (msg.chat.type === 'private') {
    await handlePrivateMessage(msg, env, db);
  } else {
    const command = msg.text.trim().split(/\s+/)[0].toLowerCase();
    if (/^\/(depinfoski|depinfo)(@\w+)?$/.test(command)) {
      await handleDepinfo(msg, env, db);
    }
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/setup') {
      if (url.searchParams.get('secret') !== env.WEBHOOK_SECRET) {
        return new Response('Forbidden', { status: 403 });
      }
      const webhookUrl = url.searchParams.get('url') || `${url.origin}/webhook`;
      const result = await tg(env, 'setWebhook', {
        url: webhookUrl,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member']
      });
      return Response.json(result);
    }

    if (url.pathname === '/commands') {
      if (url.searchParams.get('secret') !== env.WEBHOOK_SECRET) {
        return new Response('Forbidden', { status: 403 });
      }
      const [privateResult, groupResult] = await Promise.all([
        setCommands(env, { type: 'all_private_chats' }, [
          { command: 'start', description: 'Démarrer et demander un accès' }
        ]),
        setCommands(env, { type: 'all_group_chats' }, [
          {
            command: 'depinfoski',
            description: 'Démarrer le scan des annonces DEP INFO SKI'
          }
        ])
      ]);
      return Response.json({ private: privateResult, group: groupResult });
    }

    if (url.pathname !== '/webhook') return new Response('DepInfo bot', { status: 200 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    if (request.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) {
      return new Response('Forbidden', { status: 403 });
    }

    let update;
    try {
      update = await request.json();
    } catch {
      return new Response('Bad request', { status: 400 });
    }

    ctx.waitUntil(
      handleUpdate(update, env).catch((err) => console.error('Webhook error:', err))
    );
    return new Response('OK', { status: 200 });
  }
};
