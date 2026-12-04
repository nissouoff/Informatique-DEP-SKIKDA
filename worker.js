import { createClient } from '@libsql/client/web';
import { t, langOf, LANGUAGES } from './i18n.js';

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
    lang TEXT DEFAULT 'fr',
    pending_annee TEXT,
    pending_groupe TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    annee TEXT NOT NULL,
    groupe TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    kind TEXT DEFAULT 'access',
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
    active INTEGER DEFAULT 1,
    bot_admin INTEGER DEFAULT 1,
    lang TEXT DEFAULT 'fr'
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
    await ensureColumn('users', 'lang', "TEXT DEFAULT 'fr'");
    await ensureColumn('users', 'pending_annee', 'TEXT');
    await ensureColumn('users', 'pending_groupe', 'TEXT');
    await ensureColumn('requests', 'kind', "TEXT DEFAULT 'access'");
    await ensureColumn('targets', 'lang', "TEXT DEFAULT 'fr'");
    await ensureColumn('targets', 'bot_admin', 'INTEGER DEFAULT 1');
    await ensureColumn('targets', 'admin_override', 'INTEGER DEFAULT 0');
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

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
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
      if (res.ok) return;
      const body = await res.text();
      lastError = new Error(`workflow_dispatch: ${res.status} ${body}`);
      // 4xx (hors 429) : inutile de réessayer.
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      lastError = err;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  throw lastError;
}

async function setCommands(env, scope, commands) {
  const data = await tg(env, 'setMyCommands', { commands, scope });
  return data;
}

async function upsertUser(db, id, from) {
  await db.execute({
    sql: `INSERT INTO users (user_id, username, full_name, step, status, lang)
          VALUES (?, ?, ?, 'choose_year', 'choosing_year', ?)
          ON CONFLICT(user_id) DO UPDATE SET
            username = excluded.username,
            full_name = excluded.full_name,
            lang = excluded.lang,
            updated_at = CURRENT_TIMESTAMP`,
    args: [
      String(id),
      from?.username || null,
      [from?.first_name, from?.last_name].filter(Boolean).join(' ') || null,
      langOf(from)
    ]
  });
}

async function upsertTarget(db, chat, ownerId, annee, groupe, from, active = 1) {
  await db.execute({
    sql: `INSERT INTO targets (chat_id, title, chat_type, owner_user_id, annee, section, groupe, active, bot_admin, lang)
          VALUES (?, ?, ?, ?, ?, '1', ?, ?, 1, ?)
          ON CONFLICT(chat_id) DO UPDATE SET
            title = excluded.title,
            chat_type = excluded.chat_type,
            owner_user_id = COALESCE(excluded.owner_user_id, targets.owner_user_id),
            annee = excluded.annee,
            groupe = excluded.groupe,
            lang = excluded.lang,
            active = excluded.active,
            bot_admin = 1,
            admin_override = 0`,
    args: [
      String(chat.id),
      chat.title || chat.username || String(chat.id),
      chat.type,
      ownerId ? String(ownerId) : null,
      annee,
      String(groupe),
      active,
      langOf(from)
    ]
  });
}

async function getUser(db, userId) {
  const found = await db.execute({
    sql: 'SELECT * FROM users WHERE user_id = ?',
    args: [String(userId)]
  });
  return found.rows[0];
}

async function isApproved(db, userId) {
  const user = userId ? await getUser(db, userId) : null;
  return String(user?.status || '') === 'approved';
}

async function deactivateUserTargets(db, userId) {
  await db.execute({
    sql: 'UPDATE targets SET active = 0 WHERE owner_user_id = ?',
    args: [String(userId)]
  });
}

// Applique la décision admin côté Worker (immédiat) ; le workflow refait la
// même opération de façon idempotente pour l'historique et les notifications.
async function applyDecisionToUser(db, request, action) {
  const userId = String(request.user_id || '');
  const kind = request.kind || 'access';
  const approved = action === 'approve';

  if (approved) {
    await db.execute({
      sql: `UPDATE users SET status = 'approved', step = 'approved',
            annee = ?, groupe = ?, pending_annee = NULL, pending_groupe = NULL,
            updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [String(request.annee), String(request.groupe), userId]
    });
    if (kind === 'config') {
      await db.execute({
        sql: `UPDATE targets SET annee = ?, groupe = ?, active = bot_admin
              WHERE owner_user_id = ?`,
        args: [String(request.annee), String(request.groupe), userId]
      });
    } else {
      await db.execute({
        sql: 'UPDATE targets SET active = bot_admin WHERE owner_user_id = ?',
        args: [userId]
      });
    }
  } else {
    await db.execute({
      sql: `UPDATE users SET status = 'rejected', step = 'choose_year',
            pending_annee = NULL, pending_groupe = NULL,
            updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [userId]
    });
    await deactivateUserTargets(db, userId);
  }
}

async function adminChatList(db, userId, lang) {
  const found = await db.execute({
    sql: `SELECT chat_id, title, chat_type, active FROM targets
          WHERE owner_user_id = ? AND bot_admin = 1
            AND chat_type IN ('group', 'supergroup', 'channel')
          ORDER BY title`,
    args: [String(userId)]
  });
  if (found.rows.length === 0) return t(lang, 'no_admin_chats');

  const lines = found.rows.map((row) => {
    const kind = row.chat_type === 'channel'
      ? t(lang, 'chat_channel')
      : t(lang, 'chat_group');
    const state = Number(row.active) === 1
      ? t(lang, 'chat_running')
      : t(lang, 'chat_stopped');
    return `• <b>${escapeHtml(row.title || row.chat_id)}</b> (${kind}) — ${state}`;
  });
  return `${t(lang, 'chat_list_header')}\n${lines.join('\n')}`;
}

async function isGroupAdmin(env, chatId, userId) {
  // 1087968824 = compte spécial des admins anonymes de Telegram.
  if (String(userId) === '1087968824') return true;
  try {
    const member = await tg(env, 'getChatMember', {
      chat_id: chatId,
      user_id: String(userId)
    });
    return ['creator', 'administrator'].includes(member.status);
  } catch (err) {
    console.error('getChatMember:', err.message);
    return false;
  }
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

    const found = await db.execute({
      sql: 'SELECT * FROM users WHERE user_id = ?',
      args: [fromId]
    });
    const user = found.rows[0];
    if (!user) await upsertUser(db, fromId, cb.from);

    const lang = langOf(cb.from);
    const isConfig = user?.step === 'config_choose_year';
    if (isConfig) {
      await db.execute({
        sql: `UPDATE users SET pending_annee = ?, lang = ?, step = 'config_waiting_group',
              status = 'configuring', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
        args: [year, lang, fromId]
      });
    } else {
      await db.execute({
        sql: `UPDATE users SET annee = ?, lang = ?, step = 'waiting_group',
              status = 'choosing_year', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
        args: [year, lang, fromId]
      });
    }

    await tg(env, 'sendMessage', {
      chat_id: cb.message.chat.id,
      text: isConfig
        ? t(lang, 'config_year_selected', { year })
        : t(lang, 'year_selected', { year }),
      parse_mode: 'HTML'
    });
    return;
  }

  // Décision du développeur quand l'admin propriétaire d'un groupe a changé.
  const adminCheck = data.match(/^adminchk:(keep|stop):(-?\d+)$/);
  if (adminCheck) {
    if (!env.ADMIN_CHAT_ID || fromId !== String(env.ADMIN_CHAT_ID)) return;
    const [, action, chatId] = adminCheck;
    const found = await db.execute({
      sql: 'SELECT * FROM targets WHERE chat_id = ?',
      args: [chatId]
    });
    const target = found.rows[0];
    if (!target) {
      await tg(env, 'editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        text: 'Groupe introuvable.',
        reply_markup: { inline_keyboard: [] }
      }).catch(() => {});
      return;
    }

    const title = target.title || chatId;
    if (action === 'keep') {
      await db.execute({
        sql: 'UPDATE targets SET active = bot_admin, admin_override = 1 WHERE chat_id = ?',
        args: [chatId]
      });
      await tg(env, 'editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        text: t('fr', 'owner_lost_kept', { title }),
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [] }
      }).catch(() => {});
    } else {
      await db.execute({
        sql: 'UPDATE targets SET active = 0, admin_override = 0 WHERE chat_id = ?',
        args: [chatId]
      });
      await tg(env, 'editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        text: t('fr', 'owner_lost_stopped', { title }),
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [] }
      }).catch(() => {});
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: t(target.lang || 'fr', 'stopped_by_former_admin'),
        parse_mode: 'HTML'
      }).catch(() => {});
    }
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
  await db.execute({
    sql: 'UPDATE requests SET status = ? WHERE id = ?',
    args: [status, reqId]
  });
  await applyDecisionToUser(db, request, action);

  await dispatchWorkflow(env, {
    mode: 'admin_decision',
    action,
    request_id: String(reqId),
    user_id: String(request.user_id),
    lang: langOf(cb.from)
  });
}

async function handleMyChatMember(event, env, db) {
  const chat = event.chat;
  const status = event.new_chat_member?.status;

  if (chat.type === 'private') return;

  if (status === 'administrator') {
    const actorId = event.from?.id;
    const user = actorId ? await getUser(db, actorId) : null;
    const approved = Boolean(
      user && user.status === 'approved' && user.annee && user.groupe
    );
    const annee = approved
      ? user.annee
      : user?.pending_annee || user?.annee || 'licence2';
    const groupe = approved
      ? user.groupe
      : user?.pending_groupe || user?.groupe || '4';

    // On garde la trace de celui qui a ajouté le bot, même si sa demande
    // n'est pas encore acceptée. Le bot reste arrêté jusqu'à acceptation.
    await upsertTarget(
      db,
      chat,
      actorId,
      annee,
      groupe,
      event.from,
      approved ? 1 : 0
    );
    if (actorId) {
      await db.execute({
        sql: 'UPDATE targets SET owner_user_id = ? WHERE chat_id = ?',
        args: [String(actorId), String(chat.id)]
      });
    }

    const lang = langOf(event.from);
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: approved
        ? t(lang, 'bot_activated', { year: annee, groupe })
        : t(lang, 'bot_added_pending'),
      parse_mode: 'HTML'
    }).catch(() => {});
  } else if (status === 'left' || status === 'kicked') {
    await db.execute({
      sql: 'UPDATE targets SET active = 0, bot_admin = 0 WHERE chat_id = ?',
      args: [String(chat.id)]
    });
  } else if (status === 'member' || status === 'restricted') {
    // Le bot n'est plus administrateur (rétrogradé ou droits retirés) :
    // on arrête les envois tant qu'il n'est pas re-promu admin.
    await db.execute({
      sql: 'UPDATE targets SET bot_admin = 0 WHERE chat_id = ?',
      args: [String(chat.id)]
    });
  }
}

async function handleDepinfo(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  const senderId = String(from.id || chat.id);
  const lang = langOf(from);

  if (!(await isGroupAdmin(env, chat.id, senderId))) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'not_admin'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  // Tant que la demande de l'utilisateur n'est pas acceptée, aucune commande
  // ne peut démarrer le bot, même s'il a été ajouté admin au groupe.
  if (!(await isApproved(db, senderId))) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'pending_or_rejected'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  let target = await db.execute({
    sql: 'SELECT * FROM targets WHERE chat_id = ?',
    args: [String(chat.id)]
  });
  let row = target.rows[0];

  if (!row) {
    const user = await getUser(db, senderId);
    if (user && user.annee && user.groupe) {
      await upsertTarget(db, chat, senderId, user.annee, user.groupe, from, 1);
      row = (
        await db.execute({
          sql: 'SELECT * FROM targets WHERE chat_id = ?',
          args: [String(chat.id)]
        })
      ).rows[0];
    }
  }

  if (!row) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'group_not_active'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  const ownerId = row.owner_user_id || senderId;
  if (!(await isApproved(db, ownerId))) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'pending_or_rejected'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  if (Number(row.bot_admin) !== 1) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'bot_not_admin'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  const wasActive = Number(row.active) === 1;
  await db.execute({
    sql: 'UPDATE targets SET active = 1, lang = ? WHERE chat_id = ?',
    args: [lang, String(chat.id)]
  });

  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text: wasActive
      ? t(lang, 'already_running', { year: row.annee, groupe: row.groupe })
      : t(lang, 'started', { year: row.annee, groupe: row.groupe }),
    parse_mode: 'HTML'
  });

  await dispatchWorkflow(env, { mode: 'scrape', chat_id: String(chat.id) });
}

async function handleStopDepinfo(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  const senderId = String(from.id || chat.id);
  const lang = langOf(from);

  if (!(await isGroupAdmin(env, chat.id, senderId))) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'not_admin'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  const found = await db.execute({
    sql: 'SELECT active FROM targets WHERE chat_id = ?',
    args: [String(chat.id)]
  });
  const row = found.rows[0];

  if (!row || Number(row.active) !== 1) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'not_running'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  await db.execute({
    sql: 'UPDATE targets SET active = 0, lang = ? WHERE chat_id = ?',
    args: [lang, String(chat.id)]
  });
  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text: t(lang, 'stopped'),
    parse_mode: 'HTML'
  }).catch(() => {});
}

async function handlePrivateMessage(msg, env, db) {
  const senderId = String(msg.from.id);
  const text = msg.text.trim();
  const command = text.split(/\s+/)[0].toLowerCase();
  const chatId = msg.chat.id;
  const lang = langOf(msg.from);

  if (/^\/start(@\w+)?$/.test(command)) {
    await upsertUser(db, senderId, msg.from);
    const existing = await getUser(db, senderId);

    if (
      existing &&
      existing.status === 'approved' &&
      existing.annee &&
      existing.groupe
    ) {
      await db.execute({
        sql: 'UPDATE users SET lang = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?',
        args: [lang, senderId]
      });
      const chats = await adminChatList(db, senderId, lang);
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: t(lang, 'already_accepted', {
          year: existing.annee,
          groupe: existing.groupe,
          chats
        }),
        parse_mode: 'HTML'
      });
      return;
    }

    if (
      existing &&
      ['pending_approval', 'pending_config', 'configuring'].includes(existing.status)
    ) {
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: t(
          lang,
          ['pending_config', 'configuring'].includes(existing.status)
            ? 'config_pending'
            : 'pending_approval'
        ),
        parse_mode: 'HTML'
      });
      return;
    }

    await db.execute({
      sql: `UPDATE users SET step = 'choose_year', status = 'choosing_year',
            annee = NULL, groupe = NULL, pending_annee = NULL, pending_groupe = NULL,
            lang = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [lang, senderId]
    });
    await deactivateUserTargets(db, senderId);
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'welcome'),
      parse_mode: 'HTML',
      reply_markup: promotionKeyboard()
    });
    return;
  }

  if (/^\/config(@\w+)?$/.test(command)) {
    const existing = await getUser(db, senderId);
    if (
      !existing ||
      existing.status !== 'approved' ||
      !existing.annee ||
      !existing.groupe
    ) {
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: t(lang, 'config_not_allowed'),
        parse_mode: 'HTML'
      });
      return;
    }
    await db.execute({
      sql: `UPDATE users SET lang = ?, step = 'config_choose_year', status = 'configuring',
            pending_annee = NULL, pending_groupe = NULL,
            updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [lang, senderId]
    });
    // Tant que le changement n'est pas accepté, le bot s'arrête partout.
    await deactivateUserTargets(db, senderId);
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'config_choose_promotion'),
      parse_mode: 'HTML',
      reply_markup: promotionKeyboard()
    });
    return;
  }

  const found = await db.execute({
    sql: 'SELECT * FROM users WHERE user_id = ?',
    args: [senderId]
  });
  const user = found.rows[0];
  if (user) {
    await db.execute({
      sql: 'UPDATE users SET lang = ? WHERE user_id = ?',
      args: [lang, senderId]
    });
  }

  if (user?.step === 'config_choose_year') {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'config_choose_promotion'),
      parse_mode: 'HTML',
      reply_markup: promotionKeyboard()
    });
    return;
  }

  if (user?.step === 'config_waiting_group') {
    const match = text.match(/^\d{1,2}$/);
    if (!match) {
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: t(lang, 'invalid_group'),
        parse_mode: 'HTML'
      });
      return;
    }

    const groupe = match[0];
    const annee = String(user.pending_annee || user.annee || '');
    await db.execute({
      sql: `UPDATE users SET pending_groupe = ?, step = 'pending_config_approval',
            status = 'pending_config', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [groupe, senderId]
    });
    await deactivateUserTargets(db, senderId);

    const inserted = await db.execute({
      sql: `INSERT INTO requests (user_id, annee, groupe, status, kind)
            VALUES (?, ?, ?, 'pending', 'config')`,
      args: [senderId, annee, groupe]
    });

    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'config_request_sent', { year: annee, groupe }),
      parse_mode: 'HTML'
    });

    await dispatchWorkflow(env, {
      mode: 'admin_request',
      request_id: String(inserted.lastInsertRowid),
      user_id: senderId,
      lang
    });
    return;
  }

  if (!user || user.step === 'choose_year' || !user.annee) {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'choose_promotion'),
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
        text: t(lang, 'invalid_group'),
        parse_mode: 'HTML'
      });
      return;
    }

    const groupe = match[0];
    await db.execute({
      sql: `UPDATE users SET groupe = ?, step = 'pending_approval',
            status = 'pending_approval', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?`,
      args: [groupe, senderId]
    });
    await deactivateUserTargets(db, senderId);

    const inserted = await db.execute({
      sql: `INSERT INTO requests (user_id, annee, groupe, status, kind)
            VALUES (?, ?, ?, 'pending', 'access')`,
      args: [senderId, String(user.annee), groupe]
    });

    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'request_sent', { year: user.annee, groupe }),
      parse_mode: 'HTML'
    });

    await dispatchWorkflow(env, {
      mode: 'admin_request',
      request_id: String(inserted.lastInsertRowid),
      user_id: senderId,
      lang
    });
    return;
  }

  if (
    user.step === 'pending_approval' ||
    user.step === 'pending_config_approval' ||
    ['pending_approval', 'pending_config', 'configuring'].includes(user.status)
  ) {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(
        lang,
        user.step === 'pending_config_approval' || user.status === 'pending_config'
          ? 'config_pending'
          : 'pending_approval'
      ),
      parse_mode: 'HTML'
    });
    return;
  }

  if (user.status === 'approved') {
    const chats = await adminChatList(db, senderId, lang);
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: t(lang, 'already_accepted', {
        year: user.annee,
        groupe: user.groupe,
        chats
      }),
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
    } else if (/^\/stopdepinfo(@\w+)?$/.test(command)) {
      await handleStopDepinfo(msg, env, db);
    }
  }
}

export default {
  // Cloudflare Cron Trigger : filet de sécurité si le cron GitHub Actions
  // s'arrête. Le workflow fait le vrai scraping (Turso + Telegram + IA).
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      dispatchWorkflow(env, { mode: 'scheduled' }).catch((err) =>
        console.error('Scheduled dispatch error:', err)
      )
    );
  },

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
      const results = {};
      // Commandes par défaut (secours) + une variante par langue Telegram.
      results.default = {};
      results.default.private = await setCommands(
        env,
        { type: 'all_private_chats' },
        [
          { command: 'start', description: t('fr', 'command_start_desc') },
          { command: 'config', description: t('fr', 'command_config_desc') }
        ]
      );
      results.default.group = await setCommands(
        env,
        { type: 'all_group_chats' },
        [
          {
            command: 'depinfoski',
            description: t('fr', 'command_depinfoski_desc')
          },
          {
            command: 'stopdepinfo',
            description: t('fr', 'command_stopdepinfo_desc')
          }
        ]
      );
      for (const lang of LANGUAGES) {
        results[lang] = {};
        results[lang].private = await setCommands(
          env,
          { type: 'all_private_chats', language_code: lang },
          [
            { command: 'start', description: t(lang, 'command_start_desc') },
            { command: 'config', description: t(lang, 'command_config_desc') }
          ]
        );
        results[lang].group = await setCommands(
          env,
          { type: 'all_group_chats', language_code: lang },
          [
            {
              command: 'depinfoski',
              description: t(lang, 'command_depinfoski_desc')
            },
            {
              command: 'stopdepinfo',
              description: t(lang, 'command_stopdepinfo_desc')
            }
          ]
        );
      }
      return Response.json(results);
    }

    if (url.pathname === '/dispatch') {
      if (url.searchParams.get('secret') !== env.WEBHOOK_SECRET) {
        return new Response('Forbidden', { status: 403 });
      }
      const inputs = { mode: url.searchParams.get('mode') || 'scheduled' };
      for (const key of ['action', 'request_id', 'user_id', 'chat_id', 'lang']) {
        const value = url.searchParams.get(key);
        if (value) inputs[key] = value;
      }
      try {
        await dispatchWorkflow(env, inputs);
        return Response.json({ ok: true, inputs });
      } catch (err) {
        return Response.json(
          { ok: false, error: String(err?.message || err) },
          { status: 502 }
        );
      }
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
