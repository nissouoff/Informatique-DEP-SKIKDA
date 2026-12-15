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
  lang TEXT DEFAULT 'fr',
  pending_annee TEXT,
  pending_groupe TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  annee TEXT NOT NULL,
  groupe TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  kind TEXT DEFAULT 'access',
  admin_message_id INTEGER,
  decision_notified INTEGER DEFAULT 0,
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
  active INTEGER DEFAULT 1,
  bot_admin INTEGER DEFAULT 1,
  admin_override INTEGER DEFAULT 0,
  lang TEXT DEFAULT 'fr',
  mood TEXT DEFAULT 'normal',
  last_scheduled_scan_at DATETIME,
  mood_pending TEXT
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
  is_important INTEGER DEFAULT 0,
  event_at TEXT,
  download_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Résumé IA propre à un groupe : une annonce peut citer plusieurs groupes
-- (G1, G2, G3, G4), chaque groupe ne doit recevoir que SA ligne, reformulée
-- par l'IA. La clé est (hash de l'annonce, section, groupe).
CREATE TABLE IF NOT EXISTS announcement_variants (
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
);

CREATE INDEX IF NOT EXISTS idx_variants_target
  ON announcement_variants (annee, section, groupe);

CREATE TABLE IF NOT EXISTS deliveries (
  announcement_id INTEGER NOT NULL,
  chat_id TEXT NOT NULL,
  sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  message_id INTEGER,
  pinned INTEGER DEFAULT 0,
  reminded INTEGER DEFAULT 0,
  PRIMARY KEY (announcement_id, chat_id)
);

-- Limite d'une question /askdepinfo par groupe (60 secondes).
CREATE TABLE IF NOT EXISTS ask_locks (
  chat_id TEXT PRIMARY KEY,
  asked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Cache des réponses /askdepinfo par groupe (réponse réutilisable).
CREATE TABLE IF NOT EXISTS ask_cache (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  question_norm TEXT NOT NULL,
  signature TEXT NOT NULL,
  answer TEXT NOT NULL,
  context_key TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ask_cache_chat_sig ON ask_cache(chat_id, signature);
CREATE INDEX IF NOT EXISTS idx_ask_cache_chat_q ON ask_cache(chat_id, question_norm);

-- Invite envoyée quand /askdepinfo est utilisé sans question : le membre peut
-- répondre à ce message avec sa question au lieu de retaper la commande.
CREATE TABLE IF NOT EXISTS ask_prompts (
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chat_id, user_id, message_id)
);

-- Dernière photo envoyée par un membre dans un groupe : elle sert à /secgroupe
-- quand la commande n'est pas envoyée en réponse directe à la photo.
CREATE TABLE IF NOT EXISTS pending_photos (
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  file_id TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chat_id, user_id)
);

-- Sujets (topics) créés dans un forum à partir de l'emploi du temps.
CREATE TABLE IF NOT EXISTS group_topics (
  chat_id TEXT NOT NULL,
  topic_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  module TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chat_id, topic_id)
);

-- Emploi du temps extrait par l'IA à partir de la photo envoyée avec /secgroupe.
-- Lié au groupe : la commande /askdepinfo s'en sert pour répondre aux questions.
CREATE TABLE IF NOT EXISTS group_timetables (
  chat_id TEXT PRIMARY KEY,
  timetable_json TEXT NOT NULL,
  source_file_id TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Emploi du temps des examens (mode exam). Séparé du programme normal.
CREATE TABLE IF NOT EXISTS group_exam_timetables (
  chat_id TEXT PRIMARY KEY,
  timetable_json TEXT NOT NULL,
  source_file_id TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Médias (photos/PDF) détectés dans les groupes pour /depanalyse et /askdepinfo.
CREATE TABLE IF NOT EXISTS group_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  chat_id TEXT NOT NULL,
  message_id INTEGER,
  file_id TEXT NOT NULL,
  file_unique_id TEXT,
  media_type TEXT NOT NULL, -- photo | document
  mime_type TEXT,
  file_name TEXT,
  caption TEXT,
  kind TEXT,                -- cours | td | tp | examen | sujet | autre
  module TEXT,
  description TEXT,
  analyzed INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_group_media_chat ON group_media(chat_id, analyzed, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_group_media_unique ON group_media(chat_id, file_unique_id);

-- Résumé du lendemain envoyé chaque soir (20:00 heure d'Algérie) aux groupes
-- qui possèdent un emploi du temps. La clé (groupe, date du lendemain) évite
-- d'envoyer deux fois le même résumé si le job est relancé.
CREATE TABLE IF NOT EXISTS daily_summaries (
  chat_id TEXT NOT NULL,
  summary_date TEXT NOT NULL,
  sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (chat_id, summary_date)
);
