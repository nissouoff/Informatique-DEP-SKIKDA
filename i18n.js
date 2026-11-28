// Messages envoyés par le bot (hors annonces, qui restent rédigées par l'IA).
// La langue est celle du compte Telegram de l'utilisateur / de l'administrateur.

const DICT = {
  fr: {
    welcome:
      '👋 <b>Bienvenue sur le bot des annonces du Département d\'Informatique (Skikda) !</b>\n\n' +
      'Étape 1/2 : choisis obligatoirement ta <b>promotion</b> ci-dessous :',
    choose_promotion: '🚫 Choisis d\'abord ta promotion dans la liste ci-dessous :',
    year_selected:
      '✅ Année sélectionnée : <b>{year}</b>\n\n' +
      'Étape 2/2 : entre maintenant ton <b>numéro de groupe</b> (ex: <code>4</code>) :',
    invalid_group: '⚠️ Entre uniquement un <b>numéro de groupe valide</b> (ex: <code>4</code>).',
    request_sent:
      '📨 <b>Demande envoyée à l\'administrateur !</b>\n' +
      '• Promotion : <b>{year}</b>\n' +
      '• Groupe : <b>{groupe}</b>\n' +
      '• Statut : <i>en attente de réponse</i>',
    pending_approval: '⏳ Ta demande est toujours <b>en attente d\'acceptation</b> par l\'administrateur.',
    access_active:
      '✅ Ton accès est actif (<b>{year} — Groupe {groupe}</b>).\n' +
      '1️⃣ Ajoute le bot en <b>administrateur</b> de ton groupe ou canal (avec le droit d\'envoyer des messages).\n' +
      '2️⃣ Tape <code>/depinfoski</code> dans ce groupe pour démarrer.',
    bot_activated:
      '✅ <b>Bot activé dans ce groupe !</b>\n' +
      'Configuration liée : <b>{year} — Groupe {groupe}</b>\n' +
      'Tape <code>/depinfoski</code> pour démarrer.',
    group_not_active:
      '⚠️ Ce groupe n\'est pas activé, ou la demande de l\'utilisateur n\'a pas encore été acceptée par l\'admin.',
    not_admin: '🚫 Seuls les <b>administrateurs du groupe</b> peuvent utiliser cette commande.',
    already_running:
      '✅ <b>DEP INFO SKI est déjà en marche</b> dans ce groupe.\n' +
      '⏳ Scan lancé pour <b>{year} — Groupe {groupe}</b>...',
    started:
      '✅ <b>DEP INFO SKI en marche</b> !\n' +
      '⏳ Scan en cours pour <b>{year} — Groupe {groupe}</b>...',
    stopped:
      '🛑 <b>DEP INFO SKI HORS SERVICE</b>\n' +
      'Le bot n\'enverra plus d\'annonces dans ce groupe. Tape <code>/depinfoski</code> pour le relancer.',
    not_running: 'ℹ️ Le bot n\'était pas en marche dans ce groupe.',
    no_username: 'sans username',
    admin_request:
      '📥 <b>Nouvelle demande d\'accès (#{id})</b>\n' +
      '• Utilisateur : <b>{name}</b> ({username} / ID: <code>{uid}</code>)\n' +
      '• Promotion : <b>{year}</b>\n' +
      '• Groupe : <b>{groupe}</b>',
    admin_approved: '✅ Demande #{id} acceptée pour <code>{uid}</code> ({year}, Groupe {groupe}).',
    admin_rejected: '❌ Demande #{id} refusée.',
    admin_already: 'ℹ️ Demande #{id} déjà traitée ({status}).',
    admin_accept: '✅ Accepter',
    admin_reject: '❌ Refuser',
    accepted_user:
      '🎉 <b>Ta demande a été acceptée !</b>\n' +
      'Configuration validée : <b>{year} — Groupe {groupe}</b>\n\n' +
      'Pour démarrer le bot :\n' +
      '1️⃣ Ajoute <b>@depinfoski_bot</b> comme <b>administrateur</b> de ton groupe ou canal, avec l\'autorisation d\'envoyer des messages et d\'épingler des messages.\n' +
      '2️⃣ Tape <code>/depinfoski</code> dans ce groupe. Le bot répondra « DEP INFO SKI en marche » et lancera le scan des annonces.',
    rejected_user:
      '❌ <b>Ta demande n\'a pas été acceptée.</b>\n' +
      'Tu peux relancer <code>/start</code> pour soumettre une nouvelle demande.',
    reminder:
      '⏰ <b>Rappel — l\'événement approche !</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'Plus que quelques heures avant le début.',
    download_button: '📎 Télécharger',
    command_start_desc: 'Démarrer et demander un accès',
    command_depinfoski_desc: 'Démarrer / relancer le scan des annonces',
    command_stopdepinfo_desc: 'Arrêter le bot dans ce groupe'
  },

  en: {
    welcome:
      '👋 <b>Welcome to the announcement bot of the Computer Science Department (Skikda)!</b>\n\n' +
      'Step 1/2: please choose your <b>year</b> below:',
    choose_promotion: '🚫 First choose your year from the list below:',
    year_selected:
      '✅ Year selected: <b>{year}</b>\n\n' +
      'Step 2/2: now enter your <b>group number</b> (e.g. <code>4</code>):',
    invalid_group: '⚠️ Please enter a <b>valid group number</b> only (e.g. <code>4</code>).',
    request_sent:
      '📨 <b>Request sent to the administrator!</b>\n' +
      '• Year: <b>{year}</b>\n' +
      '• Group: <b>{groupe}</b>\n' +
      '• Status: <i>waiting for a reply</i>',
    pending_approval: '⏳ Your request is still <b>waiting for the administrator\'s approval</b>.',
    access_active:
      '✅ Your access is active (<b>{year} — Group {groupe}</b>).\n' +
      '1️⃣ Add the bot as an <b>administrator</b> of your group or channel (with permission to send messages).\n' +
      '2️⃣ Type <code>/depinfoski</code> in that group to start.',
    bot_activated:
      '✅ <b>Bot activated in this group!</b>\n' +
      'Linked configuration: <b>{year} — Group {groupe}</b>\n' +
      'Type <code>/depinfoski</code> to start.',
    group_not_active:
      '⚠️ This group is not activated, or the user\'s request has not been approved by the admin yet.',
    not_admin: '🚫 Only <b>group administrators</b> can use this command.',
    already_running:
      '✅ <b>DEP INFO SKI is already running</b> in this group.\n' +
      '⏳ Scan started for <b>{year} — Group {groupe}</b>...',
    started:
      '✅ <b>DEP INFO SKI is running</b>!\n' +
      '⏳ Scanning <b>{year} — Group {groupe}</b>...',
    stopped:
      '🛑 <b>DEP INFO SKI HORS SERVICE</b>\n' +
      'The bot will no longer send announcements here. Type <code>/depinfoski</code> to restart it.',
    not_running: 'ℹ️ The bot was not running in this group.',
    no_username: 'no username',
    admin_request:
      '📥 <b>New access request (#{id})</b>\n' +
      '• User: <b>{name}</b> ({username} / ID: <code>{uid}</code>)\n' +
      '• Year: <b>{year}</b>\n' +
      '• Group: <b>{groupe}</b>',
    admin_approved: '✅ Request #{id} approved for <code>{uid}</code> ({year}, Group {groupe}).',
    admin_rejected: '❌ Request #{id} rejected.',
    admin_already: 'ℹ️ Request #{id} already handled ({status}).',
    admin_accept: '✅ Approve',
    admin_reject: '❌ Reject',
    accepted_user:
      '🎉 <b>Your request has been accepted!</b>\n' +
      'Configuration confirmed: <b>{year} — Group {groupe}</b>\n\n' +
      'To start the bot:\n' +
      '1️⃣ Add <b>@depinfoski_bot</b> as an <b>administrator</b> of your group or channel, with permission to send and pin messages.\n' +
      '2️⃣ Type <code>/depinfoski</code> in that group. The bot will reply "DEP INFO SKI is running" and start scanning announcements.',
    rejected_user:
      '❌ <b>Your request was not accepted.</b>\n' +
      'You can send <code>/start</code> again to submit a new request.',
    reminder:
      '⏰ <b>Reminder — the event is coming!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'Less than a few hours left before it starts.',
    download_button: '📎 Download',
    command_start_desc: 'Start and request access',
    command_depinfoski_desc: 'Start / restart announcement scan',
    command_stopdepinfo_desc: 'Stop the bot in this group'
  },

  ar: {
    welcome:
      '👋 <b>مرحبا بك في بوت إعلانات قسم الإعلام الآلي (سكيكدة)!</b>\n\n' +
      'الخطوة 1/2: اختر <b>السنة الدراسية</b> من القائمة أدناه:',
    choose_promotion: '🚫 اختر أولا السنة الدراسية من القائمة أدناه:',
    year_selected:
      '✅ تم اختيار السنة: <b>{year}</b>\n\n' +
      'الخطوة 2/2: أدخل الآن <b>رقم الفوج</b> (مثال: <code>4</code>):',
    invalid_group: '⚠️ أدخل <b>رقم فوج صحيح</b> فقط (مثال: <code>4</code>).',
    request_sent:
      '📨 <b>تم إرسال الطلب إلى المسؤول!</b>\n' +
      '• السنة: <b>{year}</b>\n' +
      '• الفوج: <b>{groupe}</b>\n' +
      '• الحالة: <i>في انتظار الرد</i>',
    pending_approval: '⏳ لا يزال طلبك <b>في انتظار موافقة المسؤول</b>.',
    access_active:
      '✅ تم تفعيل وصولك (<b>{year} — الفوج {groupe}</b>).\n' +
      '1️⃣ أضف البوت كـ <b>مسؤول</b> في مجموعتك أو قناتك (صلاحية إرسال الرسائل).\n' +
      '2️⃣ اكتب <code>/depinfoski</code> في المجموعة للتشغيل.',
    bot_activated:
      '✅ <b>تم تفعيل البوت في هذه المجموعة!</b>\n' +
      'الإعدادات: <b>{year} — الفوج {groupe}</b>\n' +
      'اكتب <code>/depinfoski</code> للتشغيل.',
    group_not_active:
      '⚠️ هذه المجموعة غير مفعّلة، أو لم تتم الموافقة على طلب المستخدم بعد.',
    not_admin: '🚫 <b>مسؤولو المجموعة فقط</b> يمكنهم استخدام هذا الأمر.',
    already_running:
      '✅ <b>DEP INFO SKI يعمل بالفعل</b> في هذه المجموعة.\n' +
      '⏳ بدء الفحص لـ <b>{year} — الفوج {groupe}</b>...',
    started:
      '✅ <b>DEP INFO SKI يعمل الآن!</b>\n' +
      '⏳ جاري فحص <b>{year} — الفوج {groupe}</b>...',
    stopped:
      '🛑 <b>DEP INFO SKI HORS SERVICE</b>\n' +
      'لن يرسل البوت أي إعلانات في هذه المجموعة. اكتب <code>/depinfoski</code> لإعادة التشغيل.',
    not_running: 'ℹ️ لم يكن البوت يعمل في هذه المجموعة.',
    no_username: 'بدون اسم مستخدم',
    admin_request:
      '📥 <b>طلب وصول جديد (#{id})</b>\n' +
      '• المستخدم: <b>{name}</b> ({username} / المعرّف: <code>{uid}</code>)\n' +
      '• السنة: <b>{year}</b>\n' +
      '• الفوج: <b>{groupe}</b>',
    admin_approved: '✅ تمت الموافقة على الطلب #{id} لـ <code>{uid}</code> ({year}, الفوج {groupe}).',
    admin_rejected: '❌ تم رفض الطلب #{id}.',
    admin_already: 'ℹ️ تمت معالجة الطلب #{id} بالفعل ({status}).',
    admin_accept: '✅ موافقة',
    admin_reject: '❌ رفض',
    accepted_user:
      '🎉 <b>تمت الموافقة على طلبك!</b>\n' +
      'الإعدادات المؤكدة: <b>{year} — الفوج {groupe}</b>\n\n' +
      'لتشغيل البوت:\n' +
      '1️⃣ أضف <b>@depinfoski_bot</b> كـ <b>مسؤول</b> في مجموعتك أو قناتك، مع صلاحية إرسال الرسائل وتثبيت الرسائل.\n' +
      '2️⃣ اكتب <code>/depinfoski</code> في المجموعة. سيجيب البوت "DEP INFO SKI يعمل الآن" ويبدأ فحص الإعلانات.',
    rejected_user:
      '❌ <b>لم تتم الموافقة على طلبك.</b>\n' +
      'يمكنك إرسال <code>/start</code> من جديد لتقديم طلب جديد.',
    reminder:
      '⏰ <b>تذكير — الحدث يقترب!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'لم يتبقَّ سوى ساعات قليلة قبل البداية.',
    download_button: '📎 تحميل',
    command_start_desc: 'التشغيل وطلب الوصول',
    command_depinfoski_desc: 'تشغيل / إعادة تشغيل فحص الإعلانات',
    command_stopdepinfo_desc: 'إيقاف البوت في هذه المجموعة'
  }
};

export function normalizeLang(code) {
  const base = String(code || '').toLowerCase().split(/[-_]/)[0];
  return ['fr', 'en', 'ar'].includes(base) ? base : 'fr';
}

export function t(lang, key, vars = {}) {
  const dictionary = DICT[normalizeLang(lang)] || DICT.fr;
  let text = dictionary[key] || DICT.fr[key] || key;
  for (const [name, value] of Object.entries(vars)) {
    text = text.split(`{${name}}`).join(String(value ?? ''));
  }
  return text;
}

export function langOf(from) {
  return normalizeLang(from?.language_code);
}

export const LANGUAGES = ['fr', 'en', 'ar'];
