import { createClient } from '@libsql/client/web';
import { t, langOf, LANGUAGES } from './i18n.js';
import {
  normalizeAskText,
  buildAskSignature
} from './ask-shared.js';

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
  `CREATE TABLE IF NOT EXISTS announcement_variants (
    hash TEXT NOT NULL,
    annee TEXT NOT NULL,
    section TEXT NOT NULL DEFAULT '1',
    groupe TEXT NOT NULL DEFAULT '4',
    ai_title TEXT,
    ai_message TEXT,
    lang TEXT DEFAULT 'fr',
    is_relevant INTEGER DEFAULT 0,
    is_important INTEGER DEFAULT 0,
    event_at TEXT,
    priority_score INTEGER DEFAULT 50,
    badge_urgence TEXT DEFAULT '📢 INFO',
    source TEXT DEFAULT 'ai',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (hash, section, groupe)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_variants_target
    ON announcement_variants (annee, section, groupe)`,
  `CREATE TABLE IF NOT EXISTS deliveries (
    announcement_id INTEGER NOT NULL,
    chat_id TEXT NOT NULL,
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    message_id INTEGER,
    pinned INTEGER DEFAULT 0,
    reminded INTEGER DEFAULT 0,
    PRIMARY KEY (announcement_id, chat_id)
  )`,
  `CREATE TABLE IF NOT EXISTS ask_locks (
    chat_id TEXT PRIMARY KEY,
    asked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ask_cache (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL,
    question_norm TEXT NOT NULL,
    signature TEXT NOT NULL,
    answer TEXT NOT NULL,
    context_key TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ask_cache_chat_sig ON ask_cache(chat_id, signature)`,
  `CREATE INDEX IF NOT EXISTS idx_ask_cache_chat_q ON ask_cache(chat_id, question_norm)`,
  `CREATE TABLE IF NOT EXISTS ask_prompts (
    chat_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, user_id, message_id)
  )`,
  `CREATE TABLE IF NOT EXISTS pending_photos (
    chat_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    file_id TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS group_topics (
    chat_id TEXT NOT NULL,
    topic_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    module TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, topic_id)
  )`,
  `CREATE TABLE IF NOT EXISTS group_timetables (
    chat_id TEXT PRIMARY KEY,
    timetable_json TEXT NOT NULL,
    source_file_id TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS group_exam_timetables (
    chat_id TEXT PRIMARY KEY,
    timetable_json TEXT NOT NULL,
    source_file_id TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS group_media (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL,
    message_id INTEGER,
    file_id TEXT NOT NULL,
    file_unique_id TEXT,
    media_type TEXT NOT NULL,
    mime_type TEXT,
    file_name TEXT,
    caption TEXT,
    kind TEXT,
    module TEXT,
    description TEXT,
    analyzed INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_group_media_chat ON group_media(chat_id, analyzed, id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_group_media_unique ON group_media(chat_id, file_unique_id)`,
  `CREATE TABLE IF NOT EXISTS daily_summaries (
    chat_id TEXT NOT NULL,
    summary_date TEXT NOT NULL,
    sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (chat_id, summary_date)
  )`
];

const ASK_COOLDOWN_SECONDS = 60;
const ASK_MAX_LENGTH = 500;
// Développeur du bot : il peut exécuter les commandes de groupe même s'il n'est
// pas administrateur, à condition que le bot soit administrateur du groupe. Il
// enregistre aussi l'emploi du temps de chaque groupe de classe.
const DEV_USER_ID = '1345575045';
const DISPATCH_MODES = [
  'scheduled',
  'daily',
  'admin_request',
  'admin_decision',
  'scrape',
  'refresh',
  'ask',
  'secgroupe',
  'notice'
];

// Heure (Algérie, UTC+1) du résumé quotidien du lendemain.
const DAILY_SUMMARY_HOUR = 20;

function algeriaHour(date = new Date()) {
  const value = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Algiers',
    hour: '2-digit',
    hourCycle: 'h23'
  }).format(date);
  return Number(value);
}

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
    await ensureColumn('targets', 'mood', "TEXT DEFAULT 'normal'");
    await ensureColumn('targets', 'last_scheduled_scan_at', 'TEXT');
    await ensureColumn('targets', 'mood_pending', 'TEXT');
    await ensureColumn('announcements', 'is_important', 'INTEGER DEFAULT 0');
    await ensureColumn('announcements', 'event_at', 'TEXT');
    await ensureColumn('announcements', 'download_url', 'TEXT');
    await ensureColumn('announcement_variants', 'ai_title', 'TEXT');
    await ensureColumn('announcement_variants', 'lang', "TEXT DEFAULT 'fr'");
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

// Comparaison à temps constant pour les secrets d'administration.
function safeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (!left || !right || left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

// Le secret peut venir d'un en-tête (recommandé) ou, pour compatibilité,
// de l'ancien paramètre ?secret=... des URLs.
function requestSecret(request, url) {
  const auth = request.headers.get('authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return (
    bearer ||
    request.headers.get('x-webhook-secret') ||
    url.searchParams.get('secret') ||
    ''
  );
}

// La décision relancer/arrêter appartient au propriétaire qui a activé le
// bot. Le développeur reste autorisé en secours.
function canDecideOwnerCheck(target, fromId, adminChatId) {
  if (!target) return false;
  const isOwner = String(target.owner_user_id || '') === String(fromId);
  const isDev = Boolean(adminChatId) && String(fromId) === String(adminChatId);
  return isOwner || isDev;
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

// Le développeur peut gérer le groupe même s'il n'en est pas administrateur,
// à condition que le bot soit lui-même administrateur.
async function canManageGroup(env, chatId, userId) {
  if (String(userId) === DEV_USER_ID) {
    const botRights = await getBotRights(env, chatId);
    if (botRights?.isAdmin) return true;
  }
  return isGroupAdmin(env, chatId, userId);
}

// Droits du bot lui-même dans un groupe (pour créer/gérer les sujets).
async function getBotRights(env, chatId) {
  const botId = String(env.TELEGRAM_TOKEN || '').split(':')[0];
  try {
    const member = await tg(env, 'getChatMember', {
      chat_id: chatId,
      user_id: botId
    });
    return {
      status: member.status,
      isAdmin: ['creator', 'administrator'].includes(member.status),
      canManageTopics: Boolean(member.can_manage_topics),
      canPromoteMembers: Boolean(member.can_promote_members)
    };
  } catch (err) {
    console.error('getChatMember bot:', err.message);
    return null;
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

  // Changement de mood du groupe (admin/dev).
  const moodMatch = data.match(/^mood:(normal|vacation|exam):(-?\d+)$/);
  if (moodMatch) {
    const [, mood, chatId] = moodMatch;
    const lang = langOf(cb.from);
    if (!(await canManageGroup(env, chatId, fromId))) {
      await tg(env, 'answerCallbackQuery', {
        callback_query_id: cb.id,
        text: t(lang, 'not_admin'),
        show_alert: true
      }).catch(() => {});
      return;
    }

    const target = (
      await db.execute({ sql: 'SELECT * FROM targets WHERE chat_id = ?', args: [chatId] })
    ).rows[0];
    if (!target) {
      await tg(env, 'answerCallbackQuery', {
        callback_query_id: cb.id,
        text: 'Target introuvable.',
        show_alert: true
      }).catch(() => {});
      return;
    }

    if (mood === 'exam') {
      const exam = (
        await db.execute({
          sql: 'SELECT chat_id FROM group_exam_timetables WHERE chat_id = ?',
          args: [chatId]
        })
      ).rows[0];
      if (!exam) {
        await db.execute({
          sql: `UPDATE targets SET mood = 'exam', mood_pending = 'exam_timetable' WHERE chat_id = ?`,
          args: [chatId]
        });
        await tg(env, 'editMessageText', {
          chat_id: cb.message.chat.id,
          message_id: cb.message.message_id,
          text:
            lang === 'ar'
              ? '📝 <b>وضع الامتحانات مفعل.</b>\n\nأرسل الآن <b>صورة جدول الامتحانات</b> في المجموعة (كصورة عادية). سأحفظه وأستعمله لملخص 20:00.'
              : lang === 'en'
                ? '📝 <b>Exam mode enabled.</b>\n\nNow send the <b>exam timetable photo</b> in the group (as a normal photo). I will save it and use it for the 20:00 summary.'
                : '📝 <b>Mode examens activé.</b>\n\nEnvoie maintenant la <b>photo de l’emploi du temps des examens</b> dans le groupe (photo normale). Je l’enregistrerai et je l’utiliserai pour le résumé de 20:00.',
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard: [] }
        }).catch(() => {});
        return;
      }
    }

    await db.execute({
      sql: `UPDATE targets SET mood = ?, mood_pending = NULL, last_scheduled_scan_at = CASE WHEN ? = 'vacation' THEN COALESCE(last_scheduled_scan_at, CURRENT_TIMESTAMP) ELSE last_scheduled_scan_at END WHERE chat_id = ?`,
      args: [mood, mood, chatId]
    });

    const label = {
      normal: lang === 'ar' ? 'عادي' : lang === 'en' ? 'Normal' : 'Normal',
      vacation: lang === 'ar' ? 'عطلة' : lang === 'en' ? 'Vacation' : 'Vacances',
      exam: lang === 'ar' ? 'امتحانات' : lang === 'en' ? 'Exams' : 'Examens'
    }[mood];
    const desc = {
      normal:
        lang === 'ar' ? 'سيعمل البوت كالمعتاد (مسح كل ساعة + ملخص 20:00 + تذكيرات).' :
        lang === 'en' ? 'Bot will work as usual (hourly scan + 20:00 summary + reminders).' :
        'Le bot fonctionne comme avant (scan chaque heure + résumé 20:00 + rappels).',
      vacation:
        lang === 'ar' ? 'لا ملخص برنامج. مسح كل 48 ساعة. لا تذكيرات إلا للإعلانات العاجلة.' :
        lang === 'en' ? 'No timetable summary. Scan every 48h. No reminders except urgent announcements.' :
        'Pas de résumé d’emploi du temps. Scan toutes les 48h. Pas de rappels sauf annonces urgentes/importantes.',
      exam:
        lang === 'ar' ? 'ملخص 20:00 يعتمد فقط على جدول الامتحانات + الإعلانات. إعلانات الموقع تبقى عادية.' :
        lang === 'en' ? '20:00 summary uses exam timetable only + announcements. Site announcements remain normal.' :
        'Résumé 20:00 basé uniquement sur l’emploi du temps des examens + annonces. Les annonces du site restent normales.'
    }[mood];

    await tg(env, 'editMessageText', {
      chat_id: cb.message.chat.id,
      message_id: cb.message.message_id,
      text:
        (lang === 'ar' ? `✅ تم تفعيل الوضع: <b>${label}</b>\n\n${desc}` :
         lang === 'en' ? `✅ Mode enabled: <b>${label}</b>\n\n${desc}` :
         `✅ Mode activé : <b>${label}</b>\n\n${desc}`),
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [] }
    }).catch(() => {});
    return;
  }

  // Décision du développeur quand l'admin propriétaire d'un groupe a changé.
  const adminCheck = data.match(/^adminchk:(keep|stop):(-?\d+)$/);
  if (adminCheck) {
    const [, action, chatId] = adminCheck;
    const found = await db.execute({
      sql: 'SELECT * FROM targets WHERE chat_id = ?',
      args: [chatId]
    });
    const target = found.rows[0];
    // La décision appartient au propriétaire qui a activé le bot. Le
    // développeur reste autorisé en secours (DM de secours ou anciens boutons).
    if (!canDecideOwnerCheck(target, fromId, env.ADMIN_CHAT_ID)) return;

    const lang = langOf(cb.from);
    const title = escapeHtml(target.title || chatId);
    if (action === 'keep') {
      await db.execute({
        sql: 'UPDATE targets SET active = bot_admin, admin_override = 1 WHERE chat_id = ?',
        args: [chatId]
      });
      await tg(env, 'editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        text: t(lang, 'owner_lost_kept', { title }),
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
        text: t(lang, 'owner_lost_stopped', { title }),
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

  // Seul le développeur (ADMIN_CHAT_ID) peut accepter ou refuser une demande.
  // Cela protège aussi contre un clic sur un bouton transféré.
  if (!env.ADMIN_CHAT_ID || fromId !== String(env.ADMIN_CHAT_ID)) {
    await removeKeyboard(env, cb);
    return;
  }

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

  const isDev = senderId === DEV_USER_ID;
  if (!(await canManageGroup(env, chat.id, senderId))) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'not_admin'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  // Tant que la demande de l'utilisateur n'est pas acceptée, aucune commande
  // ne peut démarrer le bot, même s'il a été ajouté admin au groupe. Le
  // développeur est dispensé de cette demande.
  if (!isDev && !(await isApproved(db, senderId))) {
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
    // L'état local peut être en retard (événement my_chat_member manqué) :
    // on vérifie en direct que le bot est bien administrateur.
    const botRights = await getBotRights(env, chat.id);
    if (!botRights?.isAdmin) {
      await tg(env, 'sendMessage', {
        chat_id: chat.id,
        text: t(lang, 'bot_not_admin'),
        parse_mode: 'HTML'
      }).catch(() => {});
      return;
    }
    await db.execute({
      sql: 'UPDATE targets SET bot_admin = 1 WHERE chat_id = ?',
      args: [String(chat.id)]
    });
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

  if (!(await canManageGroup(env, chat.id, senderId))) {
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

// Droits accordés par /setadmin : administrateur classique, sans le droit de
// nommer d'autres administrateurs (pour éviter les promotions en cascade).
const SETADMIN_RIGHTS = {
  can_manage_chat: true,
  can_change_info: true,
  can_delete_messages: true,
  can_invite_users: true,
  can_restrict_members: true,
  can_pin_messages: true,
  can_promote_members: false,
  can_manage_video_chats: true,
  can_manage_topics: true
};

// Cible de /setadmin : l'argument texte, ou l'auteur du message auquel on
// répond. Renvoie l'ID Telegram sous forme de chaîne, ou null.
function parseSetAdminTarget(msg) {
  const explicit = String(msg.text || '').trim().split(/\s+/)[1] || '';
  const replyUser = msg.reply_to_message?.from;
  const raw =
    explicit || (replyUser && !replyUser.is_bot ? String(replyUser.id) : '');
  return /^\d{5,20}$/.test(raw) ? raw : null;
}

// /setadmin <id> : promeut un membre administrateur du groupe. Utilisable par
// un administrateur du groupe ou par le développeur (si le bot est admin avec
// le droit « Ajouter des administrateurs »).
async function handleSetAdmin(msg, env) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const lang = langOf(from);
  const send = (text) =>
    tg(env, 'sendMessage', {
      chat_id: chat.id,
      text,
      parse_mode: 'HTML'
    }).catch(() => {});

  const senderId = String(from.id || '');
  if (!(await canManageGroup(env, chat.id, senderId))) {
    await send(t(lang, 'not_admin'));
    return;
  }

  const targetId = parseSetAdminTarget(msg);
  if (!targetId) {
    await send(t(lang, 'setadmin_usage'));
    return;
  }

  const rights = await getBotRights(env, chat.id);
  if (!rights?.isAdmin) {
    await send(t(lang, 'setadmin_bot_not_admin'));
    return;
  }
  if (!rights.canPromoteMembers) {
    await send(t(lang, 'setadmin_no_right'));
    return;
  }

  let name = targetId;
  try {
    const member = await tg(env, 'getChatMember', {
      chat_id: chat.id,
      user_id: targetId
    });
    name =
      [member.user?.first_name, member.user?.last_name]
        .filter(Boolean)
        .join(' ') ||
      member.user?.username ||
      targetId;
    if (['creator', 'administrator'].includes(member.status)) {
      await send(t(lang, 'setadmin_already', { name: escapeHtml(name) }));
      return;
    }
  } catch (err) {
    console.warn('setadmin getChatMember:', err.message);
    await send(t(lang, 'setadmin_not_member'));
    return;
  }

  try {
    await tg(env, 'promoteChatMember', {
      chat_id: chat.id,
      user_id: targetId,
      ...SETADMIN_RIGHTS
    });
    await send(t(lang, 'setadmin_ok', { name: escapeHtml(name) }));
    console.log(
      `setadmin: ${targetId} promu administrateur de ${chat.id} par ${senderId}.`
    );
  } catch (err) {
    console.error('setadmin promote:', err.message);
    await send(
      t(lang, 'setadmin_failed', {
        error: escapeHtml(String(err.message || '').slice(0, 200))
      })
    );
  }
}

function pickLargestPhoto(photos) {
  if (!Array.isArray(photos) || !photos.length) return null;
  // Telegram renvoie les tailles de la plus petite à la plus grande.
  return photos[photos.length - 1];
}

async function rememberGroupMedia(msg, db) {
  if (!['group', 'supergroup'].includes(msg.chat?.type)) return;
  if (!msg.from || msg.from.is_bot) return;
  const chatId = String(msg.chat.id);

  const docs = [];
  const photo = pickLargestPhoto(msg.photo);
  if (photo) {
    docs.push({
      file_id: photo.file_id,
      file_unique_id: photo.file_unique_id || photo.file_id,
      media_type: 'photo',
      mime_type: 'image/jpeg',
      file_name: null,
      caption: String(msg.caption || '').trim() || null
    });
  }
  const doc = msg.document;
  if (doc?.file_id) {
    const mime = String(doc.mime_type || '').toLowerCase();
    const name = String(doc.file_name || '').toLowerCase();
    const isPdf = mime.includes('pdf') || name.endsWith('.pdf');
    const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name);
    if (isPdf || isImage) {
      docs.push({
        file_id: doc.file_id,
        file_unique_id: doc.file_unique_id || doc.file_id,
        media_type: isPdf ? 'document' : 'photo',
        mime_type: doc.mime_type || (isPdf ? 'application/pdf' : null),
        file_name: doc.file_name || null,
        caption: String(msg.caption || '').trim() || null
      });
    }
  }

  for (const item of docs) {
    try {
      await db.execute({
        sql: `INSERT OR IGNORE INTO group_media
                (chat_id, message_id, file_id, file_unique_id, media_type, mime_type, file_name, caption, analyzed)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        args: [
          chatId,
          Number(msg.message_id),
          item.file_id,
          item.file_unique_id,
          item.media_type,
          item.mime_type,
          item.file_name,
          item.caption
        ]
      });
    } catch (err) {
      console.warn(`rememberGroupMedia: ${err?.message || err}`);
    }
  }
}

// Mémorise la dernière photo d'un membre dans le groupe : /secgroupe peut ainsi
// être utilisé juste après la photo, sans avoir à y répondre directement.
async function maybeHandleExamTimetablePhoto(msg, env, db, photo) {
  const chat = msg.chat || {};
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return false;
  if (!photo || !from.id || from.is_bot) return false;
  const senderId = String(from.id);
  const lang = langOf(from);
  const threadId = msg.message_thread_id ? Number(msg.message_thread_id) : null;
  const replyOptions = threadId ? { message_thread_id: threadId } : {};

  const row = (
    await db.execute({
      sql: `SELECT chat_id, mood, mood_pending FROM targets WHERE chat_id = ?`,
      args: [String(chat.id)]
    })
  ).rows[0];
  if (!row || String(row.mood_pending || '') !== 'exam_timetable') return false;

  if (!(await canManageGroup(env, chat.id, senderId))) {
    return false; // silencieux: un membre normal peut envoyer une photo
  }

  const captionCommand = String(msg.caption || '').trim().split(/\s+/)[0].toLowerCase();
  // Si c'est une commande secgroupe explicite, laisser le flux normal.
  if (/^\/secgroupe(@\w+)?$/.test(captionCommand)) return false;

  await db.execute({
    sql: `UPDATE targets SET mood_pending = NULL WHERE chat_id = ?`,
    args: [String(chat.id)]
  });

  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text:
      lang === 'ar'
        ? '⏳ جاري قراءة جدول الامتحانات...'
        : lang === 'en'
          ? '⏳ Reading exam timetable...'
          : '⏳ Lecture de l’emploi du temps des examens...',
    parse_mode: 'HTML',
    ...replyOptions
  }).catch(() => {});

  await dispatchWorkflow(env, {
    mode: 'secgroupe',
    chat_id: String(chat.id),
    photo_file_id: String(photo.file_id),
    photo_message_id: String(msg.message_id || ''),
    thread_id: threadId ? String(threadId) : '',
    topics: '0',
    timetable_kind: 'exam',
    lang,
    user_name:
      [from.first_name, from.last_name].filter(Boolean).join(' ') ||
      from.username ||
      ''
  });
  return true;
}

async function handleGroupPhoto(msg, env, db) {
  const chat = msg.chat || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  const from = msg.from || {};
  if (!from.id || from.is_bot) return;
  const photo = pickLargestPhoto(msg.photo);
  if (!photo) return;
  await db.execute({
    sql: `INSERT INTO pending_photos (chat_id, user_id, message_id, file_id, created_at)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(chat_id, user_id) DO UPDATE SET
            message_id = excluded.message_id,
            file_id = excluded.file_id,
            created_at = CURRENT_TIMESTAMP`,
    args: [
      String(chat.id),
      String(from.id),
      Number(msg.message_id),
      photo.file_id
    ]
  });
  await rememberGroupMedia(msg, db).catch(() => {});

  // Si le groupe attend la photo de l'emploi du temps des examens (mode exam),
  // on la traite automatiquement (admin/dev uniquement).
  await maybeHandleExamTimetablePhoto(msg, env, db, photo).catch((err) => {
    console.warn('exam timetable pending:', err?.message || err);
  });
}

// /secgroupe : lit une photo d'emploi du temps et crée un sujet (topic) par
// module dans le forum. Réservé aux administrateurs du groupe (et au
// développeur, même s'il n'est pas admin), utilisable dans n'importe quel
// groupe où le bot est présent.
async function handleSecgroupe(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const lang = langOf(from);
  const threadId = msg.message_thread_id
    ? Number(msg.message_thread_id)
    : null;
  const replyOptions = threadId ? { message_thread_id: threadId } : {};

  const senderId = String(from.id || '');
  const send = (text) =>
    tg(env, 'sendMessage', {
      chat_id: chat.id,
      text,
      parse_mode: 'HTML',
      ...replyOptions
    }).catch(() => {});

  // Commande sensible : réservée aux administrateurs du groupe (et au
  // développeur, même sans être admin, tant que le bot est admin).
  if (!(await canManageGroup(env, chat.id, senderId))) {
    await send(t(lang, 'not_admin'));
    return;
  }

  // Les sujets sont optionnels : l'emploi du temps est enregistré dans tous les
  // cas (il sert à /askdepinfo et au résumé du soir). Si le forum ou les droits
  // manquent, on prévient le développeur et on saute seulement la création des
  // sujets, car Telegram interdit à un bot d'activer l'option « Sujets ».
  const chatInfo = await tg(env, 'getChat', { chat_id: chat.id }).catch(() => null);
  const isForum = Boolean(chatInfo?.is_forum ?? chat.is_forum);
  const rights = await getBotRights(env, chat.id);
  const canCreateTopics = isForum && Boolean(rights?.isAdmin) && Boolean(rights?.canManageTopics);

  if (!canCreateTopics) {
    await send(t(lang, 'secgroupe_topics_skipped'));
  }

  // Priorité à la photo à laquelle la commande répond, puis à la photo
  // envoyée avec la commande en légende.
  let photo = pickLargestPhoto(msg.reply_to_message?.photo);
  let photoMessageId = photo ? msg.reply_to_message.message_id : null;

  if (!photo) {
    photo = pickLargestPhoto(msg.photo);
    photoMessageId = photo ? msg.message_id : null;
  }

  if (!photo) {
    const stored = await db.execute({
      sql: `SELECT message_id, file_id FROM pending_photos
            WHERE chat_id = ? AND user_id = ?
              AND created_at > datetime('now', '-30 minutes')`,
      args: [String(chat.id), senderId]
    });
    if (stored.rows[0]) {
      photo = { file_id: stored.rows[0].file_id };
      photoMessageId = stored.rows[0].message_id;
    }
  }

  if (!photo) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'secgroupe_need_photo'),
      parse_mode: 'HTML',
      ...replyOptions
    }).catch(() => {});
    return;
  }

  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text: t(lang, 'secgroupe_working'),
    parse_mode: 'HTML',
    ...replyOptions
  }).catch(() => {});

  try {
    await db.execute({
      sql: 'DELETE FROM pending_photos WHERE chat_id = ? AND user_id = ?',
      args: [String(chat.id), senderId]
    });
    const targetRow = (await db.execute({ sql: 'SELECT mood FROM targets WHERE chat_id = ?', args: [String(chat.id)] })).rows[0];
    const timetableKind = String(targetRow?.mood || 'normal') === 'exam' ? 'exam' : 'normal';
    await dispatchWorkflow(env, {
      mode: 'secgroupe',
      chat_id: String(chat.id),
      photo_file_id: String(photo.file_id),
      photo_message_id: String(photoMessageId || ''),
      thread_id: threadId ? String(threadId) : '',
      topics: (timetableKind === 'exam' ? false : canCreateTopics) ? '1' : '0',
      timetable_kind: timetableKind,
      lang,
      user_name:
        [from.first_name, from.last_name].filter(Boolean).join(' ') ||
        from.username ||
        ''
    });
  } catch (err) {
    console.error('dispatch secgroupe:', err);
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'secgroupe_error'),
      parse_mode: 'HTML',
      ...replyOptions
    }).catch(() => {});
  }
}

async function handleMood(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const lang = langOf(from);
  const senderId = String(from.id || '');
  const threadId = msg.message_thread_id ? Number(msg.message_thread_id) : null;
  const replyOptions = threadId ? { message_thread_id: threadId } : {};
  const send = (text, extra = {}) =>
    tg(env, 'sendMessage', {
      chat_id: chat.id,
      text,
      parse_mode: 'HTML',
      ...replyOptions,
      ...extra
    }).catch(() => {});

  if (!(await canManageGroup(env, chat.id, senderId))) {
    await send(t(lang, 'not_admin'));
    return;
  }

  const target = (
    await db.execute({ sql: 'SELECT chat_id, mood FROM targets WHERE chat_id = ?', args: [String(chat.id)] })
  ).rows[0];
  const current = String(target?.mood || 'normal');

  const labels = {
    normal: lang === 'ar' ? 'عادي' : lang === 'en' ? 'Normal' : 'Normal',
    vacation: lang === 'ar' ? 'عطلة' : lang === 'en' ? 'Vacation' : 'Vacances',
    exam: lang === 'ar' ? 'امتحانات' : lang === 'en' ? 'Exams' : 'Examens'
  };

  const text =
    lang === 'ar'
      ? `⚙️ <b>وضع البوت</b>\n\nالوضع الحالي: <b>${labels[current] || current}</b>\n\nاختر الوضع:`
      : lang === 'en'
        ? `⚙️ <b>Bot mood</b>\n\nCurrent mode: <b>${labels[current] || current}</b>\n\nChoose a mode:`
        : `⚙️ <b>Mode du bot</b>\n\nMode actuel : <b>${labels[current] || current}</b>\n\nChoisis un mode :`;

  await send(text, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: `🟢 ${labels.normal}`, callback_data: `mood:normal:${chat.id}` },
          { text: `🏖️ ${labels.vacation}`, callback_data: `mood:vacation:${chat.id}` }
        ],
        [
          { text: `📝 ${labels.exam}`, callback_data: `mood:exam:${chat.id}` }
        ]
      ]
    }
  });
}

async function handleResetDepinfo(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const lang = langOf(from);
  const senderId = String(from.id || '');
  const threadId = msg.message_thread_id ? Number(msg.message_thread_id) : null;
  const replyOptions = threadId ? { message_thread_id: threadId } : {};
  const send = (text) =>
    tg(env, 'sendMessage', { chat_id: chat.id, text, parse_mode: 'HTML', ...replyOptions }).catch(() => {});

  if (!(await canManageGroup(env, chat.id, senderId))) {
    await send(t(lang, 'not_admin'));
    return;
  }

  const chatId = String(chat.id);

  // Supprimer les sujets Telegram créés par le bot (best effort)
  let deletedTopics = 0;
  try {
    const topics = await db.execute({
      sql: 'SELECT topic_id, name FROM group_topics WHERE chat_id = ?',
      args: [chatId]
    });
    for (const row of topics.rows || []) {
      const topicId = Number(row.topic_id);
      if (!topicId) continue;
      try {
        // Telegram Bot API: deleteForumTopic
        await tg(env, 'deleteForumTopic', { chat_id: chat.id, message_thread_id: topicId });
        deletedTopics += 1;
      } catch (err) {
        console.warn(`reset topic ${topicId}: ${err?.message || err}`);
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  } catch (err) {
    console.warn('reset topics read:', err?.message || err);
  }

  // Nettoyage DB du groupe (données bot)
  const statements = [
    { sql: 'DELETE FROM group_topics WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM group_timetables WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM group_exam_timetables WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM group_media WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM ask_cache WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM ask_locks WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM ask_prompts WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM pending_photos WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM daily_summaries WHERE chat_id = ?', args: [chatId] },
    { sql: 'DELETE FROM deliveries WHERE chat_id = ?', args: [chatId] },
    { sql: `UPDATE targets SET mood = 'normal', mood_pending = NULL, last_scheduled_scan_at = NULL WHERE chat_id = ?`, args: [chatId] }
  ];
  for (const stmt of statements) {
    try { await db.execute(stmt); } catch (err) { console.warn('reset sql:', stmt.sql, err?.message || err); }
  }

  const msgText =
    lang === 'ar'
      ? `♻️ <b>تمت إعادة ضبط البوت لهذه المجموعة.</b>\n\n• تم حذف بيانات المجموعة (البرنامج، برنامج الامتحانات، الوسائط، الكاش، التذكيرات/السجل)\n• تم حذف المواضيع التي أنشأها البوت: <b>${deletedTopics}</b>\n• الوضع: <b>عادي</b>\n\nيمكنك البدء من جديد للفصل الجديد.`
      : lang === 'en'
        ? `♻️ <b>Bot reset for this group.</b>\n\n• Group data cleared (timetable, exam timetable, media, cache, reminders/history)\n• Bot-created topics deleted: <b>${deletedTopics}</b>\n• Mood: <b>Normal</b>\n\nYou can set up everything again for the new semester.`
        : `♻️ <b>Bot réinitialisé pour ce groupe.</b>\n\n• Données du groupe supprimées (emploi du temps, emploi du temps examens, médias, cache, rappels/historique)\n• Sujets créés par le bot supprimés : <b>${deletedTopics}</b>\n• Mode : <b>Normal</b>\n\nTu peux tout reconfigurer pour le nouveau semestre.`;

  await send(msgText);
}

async function handleDepanalyse(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const lang = langOf(from);
  const senderId = String(from.id || '');
  if (!senderId) return;

  const devId = String(env.ADMIN_CHAT_ID || '');
  const isDev = devId && senderId === devId;
  const threadId = msg.message_thread_id ? Number(msg.message_thread_id) : null;
  const replyOptions = threadId ? { message_thread_id: threadId } : {};
  const send = (text) =>
    tg(env, 'sendMessage', {
      chat_id: chat.id,
      text,
      parse_mode: 'HTML',
      ...replyOptions
    }).catch(() => {});

  if (!isDev) {
    let isAdmin = false;
    try {
      const member = await tg(env, 'getChatMember', {
        chat_id: chat.id,
        user_id: senderId
      });
      isAdmin = ['creator', 'administrator'].includes(String(member?.status || ''));
    } catch {
      isAdmin = false;
    }
    if (!isAdmin) {
      await send(t(lang, 'secgroupe_admin_only')); // même règle
      return;
    }
  }

  await send(
    lang === 'ar'
      ? '⏳ <b>بدأ التحليل...</b>\nسأحلل الصور/الملفات (PDF) واحداً تلو الآخر ثم أحفظها في قاعدة المجموعة. هذا قد يأخذ وقتاً. سأرسل رسالة عندما ينتهي التحليل.'
      : lang === 'en'
        ? '⏳ <b>Analysis started...</b>\nI will analyze photos/PDFs one by one and store them in the group database. This may take time. I will send a message when done.'
        : '⏳ <b>Analyse démarrée...</b>\nJe vais analyser les photos/PDF un par un et les enregistrer dans la base du groupe. Ça peut prendre du temps (sans dépasser les limites API). Je t’enverrai un message quand l’analyse sera terminée.'
  );

  try {
    await dispatchWorkflow(env, {
      mode: 'depanalyse',
      chat_id: String(chat.id),
      lang,
      user_name:
        [from.first_name, from.last_name].filter(Boolean).join(' ') ||
        from.username ||
        ''
    });
  } catch (err) {
    console.error('dispatch depanalyse:', err);
    await send(t(lang, 'ask_error'));
  }
}

function askQuestionFromText(text) {
  return String(text || '')
    .trim()
    .replace(/^\/askdepinfo(@\w+)?\s*/i, '')
    .trim();
}

async function getAskContextKey(db, chatId, target) {
  let timetableUpdated = 'none';
  try {
    const mood = String(target?.mood || 'normal');
    const table = mood === 'exam' ? 'group_exam_timetables' : 'group_timetables';
    const tt = await db.execute({
      sql: `SELECT updated_at FROM ${table} WHERE chat_id = ?`,
      args: [String(chatId)]
    });
    timetableUpdated = String(tt.rows[0]?.updated_at || 'none');
  } catch {}
  let latestAnnouncementId = 0;
  try {
    const ann = await db.execute({
      sql: `SELECT a.id
            FROM announcements a
            LEFT JOIN announcement_variants v
              ON v.hash = a.hash AND v.section = ? AND v.groupe = ?
            WHERE a.annee = ?
              AND (v.is_relevant = 1 OR (v.hash IS NULL AND a.is_relevant = 1))
            ORDER BY a.id DESC LIMIT 1`,
      args: [
        String(target.section || '1'),
        String(target.groupe || '4'),
        String(target.annee)
      ]
    });
    latestAnnouncementId = Number(ann.rows[0]?.id || 0);
  } catch {}
  return `${String(target?.mood || 'normal')}|${timetableUpdated}|${latestAnnouncementId}`;
}

async function getAskModuleNames(db, chatId, mood = 'normal') {
  try {
    const table = mood === 'exam' ? 'group_exam_timetables' : 'group_timetables';
    const rows = await db.execute({
      sql: `SELECT timetable_json FROM ${table} WHERE chat_id = ?`,
      args: [String(chatId)]
    });
    const raw = rows.rows[0]?.timetable_json;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const slots = Array.isArray(parsed?.slots) ? parsed.slots : [];
    return [...new Set(slots.map((s) => String(s?.module || '').trim()).filter(Boolean))];
  } catch {
    return [];
  }
}

function escapeAskHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function findCachedAskAnswer(db, { chatId, question, target }) {
  const questionNorm = normalizeAskText(question);
  if (!questionNorm) return null;

  const contextKey = await getAskContextKey(db, chatId, target);

  // 1) Même question normalisée (hit exact)
  try {
    const exact = await db.execute({
      sql: `SELECT answer, signature FROM ask_cache
            WHERE chat_id = ? AND context_key = ? AND question_norm = ?
            ORDER BY id DESC LIMIT 1`,
      args: [String(chatId), contextKey, questionNorm]
    });
    if (exact.rows[0]?.answer) {
      return { answer: String(exact.rows[0].answer), hit: 'exact', contextKey, questionNorm };
    }
  } catch {}

  // 2) Même thème/raison (signature)
  try {
    const moduleNames = await getAskModuleNames(db, chatId, String(target?.mood || 'normal'));
    const signature = buildAskSignature(question, moduleNames);
    // ne pas réutiliser un cache trop générique
    const generic = signature.startsWith('intent=general|day=none|mods=none');
    if (!generic) {
      const bySig = await db.execute({
        sql: `SELECT answer FROM ask_cache
              WHERE chat_id = ? AND context_key = ? AND signature = ?
              ORDER BY id DESC LIMIT 1`,
        args: [String(chatId), contextKey, signature]
      });
      if (bySig.rows[0]?.answer) {
        return { answer: String(bySig.rows[0].answer), hit: 'signature', contextKey, questionNorm, signature };
      }
    }
    return { hit: null, contextKey, questionNorm, signature };
  } catch {
    return { hit: null, contextKey, questionNorm, signature: null };
  }
}

// /askdepinfo : ouvert à tous les membres du groupe. La question est traitée
// immédiatement par le Worker (message « vivant » + verrou de 60 s), puis le
// vrai travail (emploi du temps + annonces en cache + IA) est fait par le
// workflow GitHub en mode `ask`. Une photo peut accompagner la question.
async function handleAskDepinfo(msg, env, db) {
  const chat = msg.chat;
  const from = msg.from || {};
  if (!['group', 'supergroup'].includes(chat.type)) return;
  if (from.is_bot) return;

  const senderId = String(from.id || '');
  if (!senderId) return;

  const lang = langOf(from);
  const question = askQuestionFromText(msg.text || msg.caption);
  const photo = pickLargestPhoto(msg.photo);
  const photoFileId = photo ? String(photo.file_id) : '';
  const photoMessageId = photo ? String(msg.message_id) : '';
  const displayName =
    [from.first_name, from.last_name].filter(Boolean).join(' ') ||
    from.username ||
    'membre';

  const found = await db.execute({
    sql: `SELECT tg.*, u.status AS owner_status
          FROM targets tg
          LEFT JOIN users u ON u.user_id = tg.owner_user_id
          WHERE tg.chat_id = ?`,
    args: [String(chat.id)]
  });
  const target = found.rows[0];
  if (
    !target ||
    Number(target.active) !== 1 ||
    Number(target.bot_admin) !== 1 ||
    String(target.owner_status || '') !== 'approved'
  ) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'ask_not_running'),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  if (!question && !photoFileId) {
    // Telegram envoie la commande dès qu'on la tape dans la liste : on invite
    // l'utilisateur à répondre à ce message, ce qui évite de retaper la
    // commande (le bot ne peut pas pré-remplir la zone de saisie).
    const prompt = await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'ask_prompt'),
      parse_mode: 'HTML',
      reply_to_message_id: msg.message_id,
      allow_sending_without_reply: true
    }).catch((err) => {
      console.log(
        `Invite de question impossible dans ${chat.id} : ${err.message}`
      );
      return null;
    });
    if (prompt?.message_id) {
      await db
        .execute({
          sql: `INSERT OR REPLACE INTO ask_prompts
                  (chat_id, user_id, message_id, created_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
          args: [String(chat.id), senderId, Number(prompt.message_id)]
        })
        .catch((err) =>
          console.log(`Enregistrement de l'invite impossible : ${err.message}`)
        );
      await db
        .execute({
          sql: `DELETE FROM ask_prompts
                WHERE created_at <= datetime('now', '-15 minutes')`
        })
        .catch(() => {});
    }
    return;
  }

  if (question.length > ASK_MAX_LENGTH) {
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'ask_too_long', { max: ASK_MAX_LENGTH }),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  // Cache: si la même question (ou même thème) a déjà une réponse valide
  // pour ce groupe et le même contexte (emploi du temps/annonces), répondre
  // directement sans relancer le workflow.
  if (question && !photoFileId) {
    try {
      const cached = await findCachedAskAnswer(db, {
        chatId: String(chat.id),
        question,
        target
      });
      if (cached?.hit && cached?.answer) {
        await tg(env, 'sendMessage', {
          chat_id: chat.id,
          text:
            t(lang, 'ask_answer', {
              name: escapeAskHtml(displayName),
              answer: String(cached.answer)
            }) +
            `\n\n<i>${lang === 'ar' ? '⚡ إجابة من الذاكرة (نفس السؤال/نفس الموضوع).' : lang === 'en' ? '⚡ Cached answer (same question/topic).' : '⚡ Réponse en cache (même question/sujet).'}</i>`,
          parse_mode: 'HTML',
          reply_to_message_id: msg.message_id,
          allow_sending_without_reply: true,
          disable_web_page_preview: true
        });
        console.log(`ASK cache hit (${cached.hit}) pour ${chat.id}: ${question}`);
        return;
      }
    } catch (err) {
      console.warn(`ASK cache lookup failed: ${err?.message || err}`);
    }
  }

  // Verrou atomique : une seule question acceptée par groupe toutes les 60 s.
  const lock = await db.execute({
    sql: `INSERT INTO ask_locks (chat_id, asked_at) VALUES (?, CURRENT_TIMESTAMP)
          ON CONFLICT(chat_id) DO UPDATE SET asked_at = CURRENT_TIMESTAMP
          WHERE ask_locks.asked_at <= datetime('now', '-${ASK_COOLDOWN_SECONDS} seconds')`,
    args: [String(chat.id)]
  });

  if (Number(lock.rowsAffected) === 0) {
    const remaining = await db.execute({
      sql: `SELECT MIN(${ASK_COOLDOWN_SECONDS}, MAX(1,
              ${ASK_COOLDOWN_SECONDS} -
              CAST(strftime('%s','now') - strftime('%s', asked_at) AS INTEGER)
            )) AS remaining
            FROM ask_locks WHERE chat_id = ?`,
      args: [String(chat.id)]
    });
    const seconds =
      Number(remaining.rows[0]?.remaining) || ASK_COOLDOWN_SECONDS;
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'ask_cooldown', { seconds }),
      parse_mode: 'HTML'
    }).catch(() => {});
    return;
  }

  // Message immédiat pour montrer que le bot est vivant.
  await tg(env, 'sendMessage', {
    chat_id: chat.id,
    text: t(lang, 'ask_alive', { name: escapeHtml(displayName) }),
    parse_mode: 'HTML',
    reply_to_message_id: msg.message_id,
    allow_sending_without_reply: true
  }).catch(() => {});

  try {
    await dispatchWorkflow(env, {
      mode: 'ask',
      chat_id: String(chat.id),
      user_id: senderId,
      user_name: displayName,
      question,
      question_message_id: String(msg.message_id),
      photo_file_id: photoFileId,
      photo_message_id: photoMessageId,
      lang
    });
  } catch (err) {
    console.error('dispatch ask:', err);
    await db.execute({
      sql: 'DELETE FROM ask_locks WHERE chat_id = ?',
      args: [String(chat.id)]
    }).catch(() => {});
    await tg(env, 'sendMessage', {
      chat_id: chat.id,
      text: t(lang, 'ask_error'),
      parse_mode: 'HTML'
    }).catch(() => {});
  }
}

// Quand un membre répond à l'invite « Quelle est ta question ? », on traite sa
// réponse comme la question d'un /askdepinfo (sans lui faire retaper la
// commande).
async function handleAskPromptReply(msg, env, db) {
  if (!['group', 'supergroup'].includes(msg.chat?.type)) return;
  if (!msg.from || msg.from.is_bot) return;
  const reply = msg.reply_to_message;
  if (!reply || !reply.from?.is_bot) return;
  const text = String(msg.text || msg.caption || '').trim();
  const hasPhoto = Boolean(pickLargestPhoto(msg.photo));
  if (!text && !hasPhoto) return;

  const chatId = String(msg.chat.id);
  const userId = String(msg.from.id);
  const promptId = Number(reply.message_id);

  const found = await db.execute({
    sql: `SELECT 1 FROM ask_prompts
          WHERE chat_id = ? AND user_id = ? AND message_id = ?
          LIMIT 1`,
    args: [chatId, userId, promptId]
  });
  if (!found.rows.length) return;

  await db.execute({
    sql: `DELETE FROM ask_prompts
          WHERE chat_id = ? AND user_id = ? AND message_id = ?`,
    args: [chatId, userId, promptId]
  });

  // On réutilise exactement le flux /askdepinfo (verrou 60 s, message vivant,
  // workflow ask) en préfixant le texte de la commande.
  await handleAskDepinfo(
    {
      ...msg,
      text: text ? `/askdepinfo ${text}` : '/askdepinfo'
    },
    env,
    db
  );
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
  if (!msg) return;

  if (!msg.text) {
    if (msg.photo) {
      // Une photo est mémorisée pour le prochain /secgroupe de ce membre.
      await handleGroupPhoto(msg, env, db);
      const captionCommand = String(msg.caption || '')
        .trim()
        .split(/\s+/)[0]
        .toLowerCase();
      if (msg.chat.type !== 'private') {
        if (/^\/secgroupe(@\w+)?$/.test(captionCommand)) {
          // /secgroupe peut être envoyé directement en légende de la photo.
          await handleSecgroupe(msg, env, db);
          return;
        }
        if (/^\/askdepinfo(@\w+)?$/.test(captionCommand)) {
          // /askdepinfo avec une photo en légende : la photo accompagne la question.
          await handleAskDepinfo(msg, env, db);
          return;
        }
        // Photo envoyée en réponse à l'invite « Quelle est ta question ? ».
        await handleAskPromptReply(msg, env, db);
      }
    } else if (msg.document && msg.chat?.type !== 'private') {
      await rememberGroupMedia(msg, db).catch(() => {});
      const captionCommand = String(msg.caption || '')
        .trim()
        .split(/\s+/)[0]
        .toLowerCase();
      if (/^\/depanalyse(@\w+)?$/.test(captionCommand)) {
        await handleDepanalyse(msg, env, db);
      }
    }
    return;
  }

  if (msg.chat.type === 'private') {
    await handlePrivateMessage(msg, env, db);
  } else {
    const command = msg.text.trim().split(/\s+/)[0].toLowerCase();
    if (/^\/(depinfoski|depinfo)(@\w+)?$/.test(command)) {
      await handleDepinfo(msg, env, db);
    } else if (/^\/stopdepinfo(@\w+)?$/.test(command)) {
      await handleStopDepinfo(msg, env, db);
    } else if (/^\/setadmin(@\w+)?$/.test(command)) {
      await handleSetAdmin(msg, env);
    } else if (/^\/askdepinfo(@\w+)?$/.test(command)) {
      await handleAskDepinfo(msg, env, db);
    } else if (/^\/secgroupe(@\w+)?$/.test(command)) {
      await handleSecgroupe(msg, env, db);
    } else if (/^\/depanalyse(@\w+)?$/.test(command)) {
      await handleDepanalyse(msg, env, db);
    } else if (/^\/mood(@\w+)?$/.test(command)) {
      await handleMood(msg, env, db);
    } else if (/^\/resetdepinfo(@\w+)?$/.test(command)) {
      await handleResetDepinfo(msg, env, db);
    } else {
      await handleAskPromptReply(msg, env, db);
    }
  }
}

export default {
  // Cloudflare Cron Trigger : filet de sécurité si le cron GitHub Actions
  // s'arrête. Le workflow fait le vrai scraping (Turso + Telegram + IA).
  // À 20:00 (heure d'Algérie), on envoie en plus le résumé du lendemain.
  async scheduled(event, env, ctx) {
    const mode = algeriaHour() === DAILY_SUMMARY_HOUR ? 'daily' : 'scheduled';
    ctx.waitUntil(
      dispatchWorkflow(env, { mode }).catch((err) =>
        console.error('Scheduled dispatch error:', err)
      )
    );
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/setup') {
      if (!safeEqual(requestSecret(request, url), env.WEBHOOK_SECRET)) {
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
      if (!safeEqual(requestSecret(request, url), env.WEBHOOK_SECRET)) {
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
          },
          {
            command: 'askdepinfo',
            description: t('fr', 'command_ask_desc')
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
            },
            {
              command: 'askdepinfo',
              description: t(lang, 'command_ask_desc')
            }
          ]
        );
      }

      // /secgroupe est réservé au développeur mais doit être disponible dans
      // tous les groupes de classe : on l'ajoute au scope « administrateurs de
      // groupe » (eux seuls voient la commande ; les autres membres non).
      for (const lang of LANGUAGES) {
        results[`secgroupe_${lang}`] = await setCommands(
          env,
          {
            type: 'all_chat_administrators',
            language_code: lang
          },
          [
            {
              command: 'depinfoski',
              description: t(lang, 'command_depinfoski_desc')
            },
            {
              command: 'stopdepinfo',
              description: t(lang, 'command_stopdepinfo_desc')
            },
            {
              command: 'askdepinfo',
              description: t(lang, 'command_ask_desc')
            },
            {
              command: 'secgroupe',
              description: t(lang, 'command_secgroupe_desc')
            },
            {
              command: 'setadmin',
              description: t(lang, 'command_setadmin_desc')
            }
          ]
        );
      }
      return Response.json(results);
    }

    if (url.pathname === '/dispatch') {
      if (!safeEqual(requestSecret(request, url), env.WEBHOOK_SECRET)) {
        return new Response('Forbidden', { status: 403 });
      }
      const mode = url.searchParams.get('mode') || 'scheduled';
      if (!DISPATCH_MODES.includes(mode)) {
        return Response.json(
          { ok: false, error: `mode invalide: ${mode}` },
          { status: 400 }
        );
      }
      const inputs = { mode };
      for (const key of [
        'action',
        'request_id',
        'user_id',
        'user_name',
        'chat_id',
        'lang',
        'question',
        'question_message_id'
      ]) {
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
    if (
      !safeEqual(
        request.headers.get('x-telegram-bot-api-secret-token'),
        env.WEBHOOK_SECRET
      )
    ) {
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
