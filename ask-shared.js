const MONTHS = {
  janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6,
  juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11,
  decembre: 12, décembre: 12
};

function normalizeBase(value) {
  return String(value || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

export function normalizeAskText(value) {
  return normalizeBase(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeAsk(value) {
  return normalizeAskText(value)
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

export function compactAskText(value) {
  return normalizeAskText(value).replace(/\s+/g, ' ').trim();
}

const ASK_DAY_ALIASES = [
  { day: 'dimanche', keys: ['dimanche', 'sunday', 'الاحد', 'الأحد', 'had', 'lhad', '7ad', 'ahad'] },
  { day: 'lundi', keys: ['lundi', 'monday', 'الاثنين', 'الإثنين', 'tnin', 'letnin', 'ltenin', 'tniin'] },
  { day: 'mardi', keys: ['mardi', 'tuesday', 'الثلاثاء', 'tlat', 'tlata', 'letlat', 'tlatha'] },
  { day: 'mercredi', keys: ['mercredi', 'wednesday', 'الاربعاء', 'الأربعاء', 'larb3a', 'larbaa', 'lebr3a', 'arbaa'] },
  { day: 'jeudi', keys: ['jeudi', 'thursday', 'الخميس', 'khmis', 'lkhmis', '5mis', 'khamis'] },
  { day: 'vendredi', keys: ['vendredi', 'friday', 'الجمعة', 'jmaa', 'djemaa', 'jemaa', 'joumoua'] },
  { day: 'samedi', keys: ['samedi', 'saturday', 'السبت', 'sbt', 'sebt', 'sabet'] }
];

const ASK_SIGNAL_PATTERNS = {
  when: ['quand', 'when', 'what time', 'heure', 'horaire', 'time', 'وقتاش', 'وكتاش', 'وقتاه', 'وين وقت', 'وقت', 'متى', 'شحال', 'شوقت', 'win', 'wktah', 'waktech', 'waktach', 'wektach', 'waktah', 'wkteh', 'chhal'],
  today: ['aujourdhui', "aujourd hui", 'today', 'اليوم', 'ليوم', 'lyoum', 'lyom', 'el youm', 'elyoum'],
  tomorrow: ['demain', 'tomorrow', 'غدا', 'غدوة', 'بكرا', 'بكرة', 'ghodwa', 'ghedwa', 'ghada', 'bokra', 'boukra'],
  afterTomorrow: ['apres demain', 'after tomorrow', 'بعد غد', 'بعد غدا'],
  exam: ['micro', 'exam', 'examen', 'controle', 'control', 'interro', 'interrogation', 'test', 'devoir', 'partiel', 'cc', 'امتحان', 'اختبار', 'مراقبة', 'ميكرو', 'كونترول'],
  td: ['td', 'travaux diriges', 'dirige', 'اعمال موجهة', 'أعمال موجهة'],
  tp: ['tp', 'travaux pratiques', 'pratique', 'اعمال تطبيقية', 'أعمال تطبيقية'],
  cours: ['cours', 'course', 'lecture', 'محاضرة', 'درس', 'كور'],
  room: ['salle', 'room', 'local', 'labo', 'laboratoire', 'قاعة', 'مدرج', 'لابو'],
  teacher: ['prof', 'professeur', 'enseignant', 'teacher', 'doctor', 'dr', 'استاذ', 'أستاذ', 'بروف', 'يقرينا', 'يقري', 'y9rina', 'y9ri'],
  schedule: ['emploi', 'programme', 'program', 'schedule', 'planning', 'timetable', 'seance', 'séance', 'برنامج', 'مخطط', 'حصص', 'نقراو', 'نقرو', 'نقرا', 'نقرى', 'نديرو', 'عندنا', 'عندهم', '3ndna', '3andna', 'andna', 'n9raw', 'n9raou', 'n9rao', 'naqraw', 'nakraw', 'ne9raw', 'nchoufou', 'nchoufo'],
  change: ['annule', 'annulation', 'cancel', 'reporte', 'report', 'decale', 'changement', 'change', 'modifie', 'remplace', 'اجل', 'مؤجل', 'الغاء', 'إلغاء', 'تغيير', 'تبديل'],
  absence: ['absence', 'absent', 'غياب', 'غائب']
};

const MODULE_STOPWORDS = new Set([
  'des', 'les', 'pour', 'and', 'the', 'de', 'du', 'la', 'le', 'en', 'of',
  'et', 'a', 'au', 'aux', 'd', 'l', 'un', 'une', 'sur', 'par', 'avec',
  '1', '2', '3', '4', '5', 'i', 'ii', 'iii', 'iv'
]);

const MODULE_ALIAS_RULES = [
  { aliases: ['asd', 'algo', 'algorithmique'], patterns: ['algorithm', 'structure de donnee', 'asdonnee'] },
  { aliases: ['ao', 'aoc', 'archi', 'architecture'], patterns: ['architecture des ordinateur', 'architecture ordinateur', 'archi ord'] },
  { aliases: ['bdd', 'bd', 'sgbd'], patterns: ['base de donnee', 'systeme de gestion de base'] },
  { aliases: ['poo'], patterns: ['orientee objet', 'oriente objet', 'programmation objet'] },
  { aliases: ['se'], patterns: ['systeme d exploitation', 'systeme exploitation'] },
  { aliases: ['thl', 'tl'], patterns: ['theorie des langage', 'theorie du langage'] },
  { aliases: ['gl'], patterns: ['genie logiciel'] },
  { aliases: ['ihm'], patterns: ['interface homme machine'] },
  { aliases: ['si'], patterns: ['systeme d information', 'systeme information'] },
  { aliases: ['reseau', 'reseaux', 'rs', 'rsx', 'rc'], patterns: ['reseau'] },
  { aliases: ['ia'], patterns: ['intelligence artificielle'] },
  { aliases: ['web', 'daw', 'pw'], patterns: ['developpement web', 'programmation web', 'application web'] },
  { aliases: ['mn', 'an'], patterns: ['methode numerique', 'analyse numerique'] },
  { aliases: ['ro'], patterns: ['recherche operationnelle'] },
  { aliases: ['lm', 'logique'], patterns: ['logique mathematique'] },
  { aliases: ['compil', 'compilation'], patterns: ['compilation'] },
  { aliases: ['probastat', 'proba', 'stat'], patterns: ['probabilite', 'statistique'] },
  { aliases: ['algebre', 'alg'], patterns: ['algebre'] },
  { aliases: ['analyse', 'ana', 'math'], patterns: ['analyse'] },
  { aliases: ['anglais', 'ang', 'eng'], patterns: ['anglais', 'english'] },
  { aliases: ['tic'], patterns: ['tic', 'technologie de l information'] },
  { aliases: ['mbd', 'multimedia'], patterns: ['multimedia', 'base de donnee multimedia'] }
];

function hasAnyAskSignal(normalizedQuestion, keys) {
  return keys.some((key) => {
    const needle = compactAskText(key);
    if (!needle) return false;
    if (needle.length <= 3) {
      return new RegExp(`(^|\\s)${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'i').test(normalizedQuestion);
    }
    return normalizedQuestion.includes(needle);
  });
}

export function detectAskTimeframe(question) {
  const q = compactAskText(question);
  if (hasAnyAskSignal(q, ASK_SIGNAL_PATTERNS.afterTomorrow)) return { kind: 'after_tomorrow' };
  if (hasAnyAskSignal(q, ASK_SIGNAL_PATTERNS.tomorrow)) return { kind: 'tomorrow' };
  if (hasAnyAskSignal(q, ASK_SIGNAL_PATTERNS.today)) return { kind: 'today' };
  for (const entry of ASK_DAY_ALIASES) {
    if (hasAnyAskSignal(q, entry.keys)) return { kind: 'day', day: entry.day };
  }
  return { kind: null };
}

export function detectAskWants(question) {
  const q = compactAskText(question);
  const wants = [];
  for (const [name, keys] of Object.entries(ASK_SIGNAL_PATTERNS)) {
    if (['today', 'tomorrow', 'afterTomorrow'].includes(name)) continue;
    if (hasAnyAskSignal(q, keys)) wants.push(name);
  }
  return wants;
}

export function buildModuleAliases(moduleName) {
  const modNorm = compactAskText(moduleName);
  if (!modNorm) return { norm: '', aliases: [], tokens: [] };
  const rawTokens = tokenizeAsk(modNorm);
  const tokens = rawTokens.filter((t) => t.length >= 2 && !MODULE_STOPWORDS.has(t));
  const aliases = new Set();
  aliases.add(modNorm);
  if (tokens.length) aliases.add(tokens.join(' '));
  if (tokens.length >= 2) {
    const acronym = tokens.map((t) => t[0]).join('');
    if (acronym.length >= 2 && acronym.length <= 6) aliases.add(acronym);
  }
  const tokensWithNums = rawTokens.filter((t) => !MODULE_STOPWORDS.has(t));
  if (tokensWithNums.length >= 2) {
    const acronymNum = tokensWithNums.map((t) => t[0]).join('');
    if (acronymNum.length >= 2 && acronymNum.length <= 7) aliases.add(acronymNum);
  }
  if (tokens[0] && tokens[0].length >= 4) aliases.add(tokens[0]);
  if (tokens.length >= 2) aliases.add(tokens.slice(0, 2).join(' '));
  for (const rule of MODULE_ALIAS_RULES) {
    const patternHit = rule.patterns.some((pattern) => modNorm.includes(compactAskText(pattern)));
    const aliasHit = rule.aliases.some((alias) => {
      const a = compactAskText(alias);
      return a && (modNorm === a || modNorm.includes(a));
    });
    if (patternHit || aliasHit) {
      for (const alias of rule.aliases) aliases.add(compactAskText(alias));
    }
  }
  return { norm: modNorm, aliases: [...aliases].filter((a) => a && a.length >= 2), tokens };
}

function questionHasAliasToken(questionNorm, alias) {
  const a = compactAskText(alias);
  if (!a) return false;
  if (a.includes(' ')) return questionNorm.includes(a);
  const re = new RegExp(`(^|\\s)${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'i');
  return re.test(questionNorm);
}

export function scoreModuleMatch(questionNorm, moduleName, moduleMeta = null) {
  const meta = moduleMeta || buildModuleAliases(moduleName);
  const modNorm = meta.norm || compactAskText(moduleName);
  if (!modNorm) return 0;
  if (questionNorm.includes(modNorm)) return 120 + Math.min(modNorm.length, 30);
  let aliasScore = 0;
  for (const alias of meta.aliases || []) {
    if (!questionHasAliasToken(questionNorm, alias)) continue;
    const compact = alias.replace(/\s+/g, '');
    let score = 0;
    if (compact.length <= 2) score = 70;
    else if (compact.length <= 4) score = 95;
    else score = 85;
    if (compact.length >= 2 && compact.length <= 5) score += 5;
    if (score > aliasScore) aliasScore = score;
  }
  if (aliasScore > 0) return aliasScore;
  const modTokens = (meta.tokens || tokenizeAsk(modNorm)).filter((t) => t.length >= 3 && !MODULE_STOPWORDS.has(t));
  if (!modTokens.length) return 0;
  let hits = 0;
  for (const token of modTokens) if (questionNorm.includes(token)) hits += 1;
  if (hits === 0) return 0;
  if (hits === modTokens.length) return 80 + hits * 5;
  const ratio = hits / modTokens.length;
  if (hits >= 2 && ratio >= 0.5) return 55 + hits * 5;
  if (hits === 1 && modTokens.length === 1 && modTokens[0].length >= 5) return 45;
  if (hits === 1) {
    const hitToken = modTokens.find((t) => questionNorm.includes(t));
    if (hitToken && hitToken.length >= 6) return 50;
  }
  return 0;
}

export function detectAskModules(question, moduleNames) {
  const q = compactAskText(question);
  const qTokens = new Set(tokenizeAsk(q));
  const modules = (moduleNames || [])
    .map((name) => {
      const meta = buildModuleAliases(name);
      return { name, score: scoreModuleMatch(q, name, meta), meta };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);
  for (const entry of modules) {
    let extra = 0;
    for (const alias of entry.meta.aliases || []) {
      if (alias.includes(' ')) continue;
      if (qTokens.has(alias) && alias.length >= 3) extra += 2;
    }
    entry.score += Math.min(extra, 6);
  }
  modules.sort((a, b) => b.score - a.score);
  const best = modules[0]?.score || 0;
  const minScore = best >= 90 ? 70 : 45;
  return modules
    .filter((entry) => entry.score >= best - 15 && entry.score >= minScore)
    .slice(0, 3)
    .map((entry) => entry.name);
}

export function buildAskSignature(question, moduleNames = []) {
  const wants = detectAskWants(question);
  const timeframe = detectAskTimeframe(question);
  const modules = detectAskModules(question, moduleNames).map((name) => compactAskText(name)).sort();

  const intent = wants.includes('exam')
    ? 'exam'
    : wants.includes('absence')
      ? 'absence'
      : wants.includes('change')
        ? 'change'
        : wants.includes('teacher')
          ? 'teacher'
          : wants.includes('room')
            ? 'room'
            : wants.includes('td')
              ? 'td'
              : wants.includes('tp')
                ? 'tp'
                : wants.includes('cours')
                  ? 'cours'
                  : (wants.includes('schedule') || wants.includes('when') || timeframe.kind)
                    ? 'schedule'
                    : 'general';

  const day = timeframe.kind === 'day'
    ? timeframe.day
    : (timeframe.kind || 'none');

  // Signature stable pour "même thème / même raison"
  return [
    `intent=${intent}`,
    `day=${day}`,
    `mods=${modules.join(',') || 'none'}`
  ].join('|');
}

export function buildAskCacheKey(chatId, questionNorm) {
  return `${String(chatId)}::${questionNorm}`;
}
