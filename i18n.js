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
      '• Statut : <i>en attente de réponse</i>\n\n' +
      '💬 DM <b>@anisSarroub</b> pour plus d\'information.',
    pending_approval: '⏳ Ta demande est toujours <b>en attente d\'acceptation</b> par l\'administrateur.',
    access_active:
      '✅ Ton accès est actif (<b>{year} — Groupe {groupe}</b>).\n' +
      '1️⃣ Ajoute le bot en <b>administrateur</b> de ton groupe ou canal (avec le droit d\'envoyer des messages).\n' +
      '2️⃣ Tape <code>/depinfoski</code> dans ce groupe pour démarrer.',
    already_accepted:
      '✅ <b>Ta demande a déjà été acceptée !</b>\n' +
      'Configuration actuelle : <b>{year} — Groupe {groupe}</b>\n\n' +
      '{chats}\n\n' +
      'Pour modifier la configuration : <code>/config</code>.',
    no_admin_chats: 'Aucun groupe/canal où tu as ajouté le bot comme administrateur pour l\'instant. Ajoute-le dans un groupe, puis tape <code>/depinfoski</code>.',
    chat_list_header: 'Groupes / canaux où tu as ajouté le bot admin :',
    chat_group: 'groupe',
    chat_channel: 'canal',
    chat_running: 'en marche',
    chat_stopped: 'arrêté',
    config_choose_promotion:
      '⚙️ <b>Changement de configuration</b>\nChoisis d\'abord ta nouvelle promotion :',
    config_year_selected:
      '✅ Nouvelle année sélectionnée : <b>{year}</b>\n\n' +
      'Entre maintenant le <b>nouveau numéro de groupe</b> (ex: <code>4</code>) :',
    config_request_sent:
      '📨 <b>Demande de changement envoyée à l\'administrateur !</b>\n' +
      '• Promotion : <b>{year}</b>\n' +
      '• Groupe : <b>{groupe}</b>\n' +
      '• Statut : <i>en attente d\'acceptation</i>',
    config_pending: '⏳ Ton <b>changement de configuration</b> est toujours en attente d\'acceptation par l\'administrateur.',
    config_not_allowed: '⚠️ Ta demande n\'est pas encore acceptée. Envoie <code>/start</code> pour demander un accès.',
    pending_or_rejected: '🚫 Ta demande est <b>en attente ou refusée</b>. Le bot ne peut pas être lancé avant acceptation.',
    bot_added_pending: '⏳ Le bot est ajouté, mais ton accès est en attente ou refusé. Aucune commande ne fonctionnera avant acceptation.',
    bot_not_admin: '🚫 Le bot doit être <b>administrateur</b> de ce groupe pour fonctionner.',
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
    scan_done_none:
      '✅ <b>Analyse terminée.</b>\n' +
      'Aucune nouvelle annonce pertinente pour <b>{year} — Groupe {groupe}</b> pour le moment.',
    scan_done_sent:
      '✅ <b>Scan terminé</b> — {count} nouvelle(s) annonce(s) pour <b>{year} — Groupe {groupe}</b> :\n\n' +
      '{titles}\n\n' +
      'Les détails sont dans les messages ci-dessus.',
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
    admin_config_request:
      '⚙️ <b>Demande de changement de configuration (#{id})</b>\n' +
      '• Utilisateur : <b>{name}</b> ({username} / ID: <code>{uid}</code>)\n' +
      '• Nouvelle promotion : <b>{year}</b>\n' +
      '• Nouveau groupe : <b>{groupe}</b>',
    admin_approved: '✅ Demande #{id} acceptée pour <code>{uid}</code> ({year}, Groupe {groupe}).',
    admin_config_approved: '✅ Changement #{id} accepté pour <code>{uid}</code> ({year}, Groupe {groupe}).',
    admin_rejected: '❌ Demande #{id} refusée.',
    admin_config_rejected: '❌ Changement #{id} refusé.',
    admin_already: 'ℹ️ Demande #{id} déjà traitée ({status}).',
    admin_accept: '✅ Accepter',
    admin_reject: '❌ Refuser',
    accepted_user:
      '🎉 <b>Ta demande a été acceptée !</b>\n' +
      'Configuration validée : <b>{year} — Groupe {groupe}</b>\n\n' +
      'Pour démarrer le bot :\n' +
      '1️⃣ Ajoute <b>@depinfoski_bot</b> comme <b>administrateur</b> de ton groupe ou canal, avec l\'autorisation d\'envoyer des messages et d\'épingler des messages.\n' +
      '2️⃣ Tape <code>/depinfoski</code> dans ce groupe. Le bot répondra « DEP INFO SKI en marche » et lancera le scan des annonces.\n\n' +
      '💬 Développeur : <b>@anisSarroub</b>',
    config_accepted_user:
      '🎉 <b>Changement accepté !</b>\n' +
      'Nouvelle configuration : <b>{year} — Groupe {groupe}</b>\n\n' +
      'Le bot redémarre dans les groupes/canaux où tu l\'as ajouté admin.',
    rejected_user:
      '❌ <b>Ta demande n\'a pas été acceptée.</b>\n' +
      'Tu peux relancer <code>/start</code> pour soumettre une nouvelle demande.',
    config_rejected_user:
      '❌ <b>Changement refusé.</b>\n' +
      'Envoie <code>/config</code> pour proposer une autre configuration.',
    reminder:
      '⏰ <b>Rappel — l\'événement approche !</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'Plus que quelques heures avant le début.',
    reminder_date_only:
      '⏰ <b>Rappel — c\'est bientôt !</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'L\'événement est prévu demain (aucune heure précisée dans l\'annonce).',
    download_button: '📎 Télécharger',
    badge_info: '📢 INFO',
    badge_important: '⚠️ IMPORTANT',
    badge_urgent: '🚨 URGENT',
    author_label: 'Auteur',
    owner_status_left: 'a quitté le groupe',
    owner_status_demoted: 'n\'est plus administrateur',
    owner_lost_dm:
      '⚠️ <b>Changement d\'administrateur détecté</b>\n' +
      'Groupe : <b>{title}</b>\n' +
      'Ancien admin : <b>{owner}</b> ({status})\n\n' +
      'Nouveaux admins :\n{admins}\n\n' +
      'Le bot est arrêté dans ce groupe. Que veux-tu faire ?',
    keep_running: '▶️ Laisser le bot en marche',
    stop_group: '⏹ Arrêter le groupe',
    owner_lost_kept: '✅ <b>Le bot continue dans « {title} ».</b>',
    owner_lost_stopped: '⏹ <b>Le bot est arrêté dans « {title} ».</b>',
    stopped_by_former_admin:
      '🚫 <b>Le bot a été arrêté par l\'ancien administrateur du groupe.</b>\n' +
      'Pour le réactiver, contacte l\'administrateur : @anisSarroub',
    admin_duplicate_warning:
      '⚠️ <b>Un autre utilisateur utilise déjà le bot pour la même année et le même groupe ({year} — Groupe {groupe}) :</b>\n' +
      '{chats}\n\n' +
      'Vérifie qu\'il s\'agit bien d\'un autre groupe avant d\'accepter.',
    ask_prompt:
      '❓ <b>Quelle est ta question ?</b>\n' +
      'Réponds à ce message avec ta question (ou tape <code>/askdepinfo ta question</code>).\n' +
      'Tu peux aussi envoyer une <b>photo</b> avec ta question.',
    ask_photo_question:
      'Analyse cette photo et dis-moi ce qu\'elle change pour mon groupe (séances, salle, horaire).',
    ask_usage:
      '❓ <b>Utilisation :</b> <code>/askdepinfo ta question</code>\n' +
      'Exemple : <code>/askdepinfo est-ce qu\'on a un TD de gestion de projet demain ?</code>',
    ask_too_long:
      '⚠️ Ta question est trop longue (maximum <b>{max}</b> caractères).',
    ask_not_running: '🚫 Le bot n\'est pas en marche dans ce groupe.',
    ask_cooldown:
      '⏳ Une question vient d\'être posée dans ce groupe.\n' +
      'Réessaie dans <b>{seconds}s</b>.',
    ask_alive: '🤖 <b>{name}</b>, je vérifie ta question dans les données enregistrées (annonces et emploi du temps)…',
    ask_almost_done: '🔎 J\'ai presque fini, encore quelques secondes…',
    ask_answer: '🤖 <b>{name}</b>, voici ce que j\'ai trouvé :\n\n{answer}',
    ask_no_answer:
      '🤖 Je n\'ai trouvé aucune annonce récente qui répond à ta question.\n' +
      'Vérifie les annonces sur le site ou demande à un administrateur.',
    ask_refusal:
      '🚫 Je réponds uniquement aux questions sur les études et les annonces du département ' +
      '(cours, TD, TP, examens, contrôles, horaires, salles, groupes, documents).\n' +
      'Je ne peux pas répondre à ce type de question.',
    ask_developer:
      '💬 Pour toute question sur le développement du bot, contacte le développeur : <b>@anisSarroub</b>.',
    ask_error: '⚠️ Je n\'ai pas pu lancer la recherche. Réessaie dans un instant.',
    ask_service_error:
      '⚠️ Je n\'arrive pas à répondre pour le moment. Réessaie plus tard ou contacte <b>@anisSarroub</b>.',
    secgroupe_dev_only:
      '🔒 <b>Commande réservée au développeur.</b>\nSeul le développeur du bot peut utiliser <code>/secgroupe</code>.',
    secgroupe_topics_skipped:
      '⚙️ <b>Les sujets ne sont pas disponibles dans ce groupe.</b>\n' +
      'L\'emploi du temps va quand même être enregistré : il servira à <code>/askdepinfo</code> et au résumé du soir. Aucun sujet par module ne sera créé.\n' +
      'Pour les créer : active <b>Sujets</b> et donne au bot le droit <b>Gérer les sujets</b>, puis relance <code>/secgroupe</code>.',
    secgroupe_need_photo:
      '📸 Envoie d\'abord une <b>photo de l\'emploi du temps</b>, puis tape <code>/secgroupe</code> (ou réponds à la photo avec <code>/secgroupe</code>).',
    secgroupe_working: '📸 <b>J\'analyse l\'emploi du temps…</b>',
    secgroupe_error:
      '⚠️ Je n\'ai pas pu lancer l\'analyse. Réessaie dans un instant.',
    secgroupe_ai_error:
      '⚠️ Je n\'ai pas réussi à lire la photo. Réessaie avec une image plus nette.',
    secgroupe_no_modules:
      '⚠️ Je n\'ai trouvé aucun nom de module lisible sur cette photo.',
    secgroupe_created:
      '✅ <b>{count} sujet(s) créé(s)</b> à partir de l\'emploi du temps :\n{list}',
    secgroupe_exists:
      'ℹ️ Aucun nouveau sujet : tous les modules de cette photo existent déjà.',
    secgroupe_saved:
      '✅ Emploi du temps enregistré ({slots} créneau(x), {modules} module(s)). Aucun nouveau sujet à créer.',
    secgroupe_saved_created:
      '✅ Emploi du temps enregistré ({slots} créneau(x)).\n<b>{count} sujet(s) créé(s)</b> :\n{list}',
    secgroupe_create_failed:
      '⚠️ {count} sujet(s) n\'ont pas pu être créés :\n{list}',
    secgroupe_create_only_failed:
      '⚠️ Emploi du temps enregistré ({slots} créneau(x)), mais aucun sujet n\'a pu être créé :\n{list}',
    secgroupe_no_target:
      '⚠️ Ce groupe n\'est pas activé pour le bot : le résumé du soir ne sera pas envoyé. Active-le d\'abord (ajout du bot + approbation admin).',
    secgroupe_inactive_target:
      '⚠️ Le bot est arrêté dans ce groupe (ou son propriétaire n\'est plus admin) : le résumé du soir ne sera pas envoyé.',
    daily_title: '🗓️ <b>Résumé de demain — {date}</b>',
    daily_sessions_header: '📚 <b>Séances prévues</b>',
    daily_announcements_header: '📢 <b>Annonces pour demain</b>',
    daily_no_sessions:
      'Aucune séance prévue demain selon l\'emploi du temps enregistré.',
    daily_footer:
      'ℹ️ Programme prévu d\'après l\'emploi du temps et les dernières annonces — sous réserve de changement.',
    daily_room: 'Salle {room}',
    command_start_desc: 'Démarrer, statut ou demande d\'accès',
    command_config_desc: 'Changer la promotion et le groupe',
    command_depinfoski_desc: 'Démarrer / relancer le scan des annonces',
    command_stopdepinfo_desc: 'Arrêter le bot dans ce groupe',
    command_ask_desc: 'Poser une question sur les annonces',
    command_setadmin_desc: 'Promouvoir un membre administrateur du groupe',
    setadmin_usage:
      '👤 <b>Usage :</b> <code>/setadmin &lt;id Telegram&gt;</code>\n' +
      'Tu peux aussi répondre au message du membre avec <code>/setadmin</code>.',
    setadmin_bot_not_admin:
      '🚫 Le bot doit être <b>administrateur</b> du groupe pour promouvoir un membre.',
    setadmin_no_right:
      '🚫 Le bot n\'a pas le droit <b>« Ajouter des administrateurs »</b>. Donne-le-lui dans les droits d\'administrateur, puis réessaie.',
    setadmin_not_member:
      '⚠️ Impossible de trouver ce membre dans le groupe. Vérifie l\'ID Telegram.',
    setadmin_already:
      'ℹ️ <b>{name}</b> est déjà administrateur du groupe.',
    setadmin_ok:
      '✅ <b>{name}</b> est maintenant <b>administrateur</b> du groupe.',
    setadmin_failed:
      '⚠️ Promotion impossible : {error}',
    command_secgroupe_desc: 'Créer les sujets à partir d\'une photo d\'emploi du temps'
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
      '• Status: <i>waiting for a reply</i>\n\n' +
      '💬 DM <b>@anisSarroub</b> for more information.',
    pending_approval: '⏳ Your request is still <b>waiting for the administrator\'s approval</b>.',
    access_active:
      '✅ Your access is active (<b>{year} — Group {groupe}</b>).\n' +
      '1️⃣ Add the bot as an <b>administrator</b> of your group or channel (with permission to send messages).\n' +
      '2️⃣ Type <code>/depinfoski</code> in that group to start.',
    already_accepted:
      '✅ <b>Your request has already been accepted!</b>\n' +
      'Current configuration: <b>{year} — Group {groupe}</b>\n\n' +
      '{chats}\n\n' +
      'To change the configuration: <code>/config</code>.',
    no_admin_chats: 'No group/channel where you added the bot as administrator yet. Add it to a group, then type <code>/depinfoski</code>.',
    chat_list_header: 'Groups / channels where you added the bot as admin:',
    chat_group: 'group',
    chat_channel: 'channel',
    chat_running: 'running',
    chat_stopped: 'stopped',
    config_choose_promotion:
      '⚙️ <b>Configuration change</b>\nFirst choose your new year:',
    config_year_selected:
      '✅ New year selected: <b>{year}</b>\n\n' +
      'Now enter the <b>new group number</b> (e.g. <code>4</code>):',
    config_request_sent:
      '📨 <b>Change request sent to the administrator!</b>\n' +
      '• Year: <b>{year}</b>\n' +
      '• Group: <b>{groupe}</b>\n' +
      '• Status: <i>waiting for approval</i>',
    config_pending: '⏳ Your <b>configuration change</b> is still waiting for the administrator\'s approval.',
    config_not_allowed: '⚠️ Your request is not approved yet. Send <code>/start</code> to request access.',
    pending_or_rejected: '🚫 Your request is <b>pending or rejected</b>. The bot cannot be started before approval.',
    bot_added_pending: '⏳ The bot was added, but your access is pending or rejected. No command will work before approval.',
    bot_not_admin: '🚫 The bot must be an <b>administrator</b> of this group to work.',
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
    scan_done_none:
      '✅ <b>Scan complete.</b>\n' +
      'No new relevant announcement for <b>{year} — Group {groupe}</b> right now.',
    scan_done_sent:
      '✅ <b>Scan complete</b> — {count} new announcement(s) for <b>{year} — Group {groupe}</b>:\n\n' +
      '{titles}\n\n' +
      'Details are in the messages above.',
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
    admin_config_request:
      '⚙️ <b>Configuration change request (#{id})</b>\n' +
      '• User: <b>{name}</b> ({username} / ID: <code>{uid}</code>)\n' +
      '• New year: <b>{year}</b>\n' +
      '• New group: <b>{groupe}</b>',
    admin_approved: '✅ Request #{id} approved for <code>{uid}</code> ({year}, Group {groupe}).',
    admin_config_approved: '✅ Change #{id} approved for <code>{uid}</code> ({year}, Group {groupe}).',
    admin_rejected: '❌ Request #{id} rejected.',
    admin_config_rejected: '❌ Change #{id} rejected.',
    admin_already: 'ℹ️ Request #{id} already handled ({status}).',
    admin_accept: '✅ Approve',
    admin_reject: '❌ Reject',
    accepted_user:
      '🎉 <b>Your request has been accepted!</b>\n' +
      'Configuration confirmed: <b>{year} — Group {groupe}</b>\n\n' +
      'To start the bot:\n' +
      '1️⃣ Add <b>@depinfoski_bot</b> as an <b>administrator</b> of your group or channel, with permission to send and pin messages.\n' +
      '2️⃣ Type <code>/depinfoski</code> in that group. The bot will reply "DEP INFO SKI is running" and start scanning announcements.\n\n' +
      '💬 Developer: <b>@anisSarroub</b>',
    config_accepted_user:
      '🎉 <b>Change accepted!</b>\n' +
      'New configuration: <b>{year} — Group {groupe}</b>\n\n' +
      'The bot restarts in the groups/channels where you added it as admin.',
    rejected_user:
      '❌ <b>Your request was not accepted.</b>\n' +
      'You can send <code>/start</code> again to submit a new request.',
    config_rejected_user:
      '❌ <b>Change rejected.</b>\n' +
      'Send <code>/config</code> to propose another configuration.',
    reminder:
      '⏰ <b>Reminder — the event is coming!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'Less than a few hours left before it starts.',
    reminder_date_only:
      '⏰ <b>Reminder — it is soon!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'The event is planned for tomorrow (no time given in the announcement).',
    download_button: '📎 Download',
    badge_info: '📢 INFO',
    badge_important: '⚠️ IMPORTANT',
    badge_urgent: '🚨 URGENT',
    author_label: 'Author',
    owner_status_left: 'left the group',
    owner_status_demoted: 'is no longer an administrator',
    owner_lost_dm:
      '⚠️ <b>Administrator change detected</b>\n' +
      'Group: <b>{title}</b>\n' +
      'Previous admin: <b>{owner}</b> ({status})\n\n' +
      'New admins:\n{admins}\n\n' +
      'The bot is stopped in this group. What do you want to do?',
    keep_running: '▶️ Keep the bot running',
    stop_group: '⏹ Stop the group',
    owner_lost_kept: '✅ <b>The bot keeps running in “{title}”.</b>',
    owner_lost_stopped: '⏹ <b>The bot is stopped in “{title}”.</b>',
    stopped_by_former_admin:
      '🚫 <b>The bot was stopped by the group\'s former administrator.</b>\n' +
      'To reactivate it, contact the administrator: @anisSarroub',
    admin_duplicate_warning:
      '⚠️ <b>Another user already uses the bot for the same year and group ({year} — Group {groupe}):</b>\n' +
      '{chats}\n\n' +
      'Check that this is really a different group before approving.',
    ask_prompt:
      '❓ <b>What is your question?</b>\n' +
      'Reply to this message with your question (or type <code>/askdepinfo your question</code>).\n' +
      'You can also send a <b>photo</b> with your question.',
    ask_photo_question:
      'Analyse this photo and tell me what it changes for my group (sessions, room, time).',
    ask_usage:
      '❓ <b>Usage:</b> <code>/askdepinfo your question</code>\n' +
      'Example: <code>/askdepinfo is there a project management tutorial tomorrow?</code>',
    ask_too_long:
      '⚠️ Your question is too long (maximum <b>{max}</b> characters).',
    ask_not_running: '🚫 The bot is not running in this group.',
    ask_cooldown:
      '⏳ A question was just asked in this group.\n' +
      'Try again in <b>{seconds}s</b>.',
    ask_alive: '🤖 <b>{name}</b>, I\'m checking your question against the saved data (announcements and timetable)…',
    ask_almost_done: '🔎 I\'m almost done, just a few seconds…',
    ask_answer: '🤖 <b>{name}</b>, here is what I found:\n\n{answer}',
    ask_no_answer:
      '🤖 I couldn\'t find a recent announcement that answers your question.\n' +
      'Check the announcements on the website or ask an administrator.',
    ask_refusal:
      '🚫 I only answer questions about studies and department announcements ' +
      '(courses, tutorials, labs, exams, tests, schedules, rooms, groups, documents).\n' +
      'I cannot answer this type of question.',
    ask_developer:
      '💬 For any question about the bot\'s development, contact the developer: <b>@anisSarroub</b>.',
    ask_error: '⚠️ I couldn\'t start the search. Please try again in a moment.',
    ask_service_error:
      '⚠️ I can\'t answer right now. Please try again later or contact <b>@anisSarroub</b>.',
    secgroupe_dev_only:
      '🔒 <b>Developer-only command.</b>\nOnly the bot developer can use <code>/secgroupe</code>.',
    secgroupe_topics_skipped:
      '⚙️ <b>Topics are not available in this group.</b>\n' +
      'The timetable will still be saved: it is used by <code>/askdepinfo</code> and by the evening summary. No module topic will be created.\n' +
      'To create them: enable <b>Topics</b> and give the bot the <b>Manage topics</b> right, then run <code>/secgroupe</code> again.',
    secgroupe_need_photo:
      '📸 First send a <b>photo of the timetable</b>, then type <code>/secgroupe</code> (or reply to the photo with <code>/secgroupe</code>).',
    secgroupe_working: '📸 <b>I\'m reading the timetable…</b>',
    secgroupe_error:
      '⚠️ I couldn\'t start the analysis. Please try again in a moment.',
    secgroupe_ai_error:
      '⚠️ I couldn\'t read the photo. Please try again with a sharper image.',
    secgroupe_no_modules:
      '⚠️ I couldn\'t find any readable module name on this photo.',
    secgroupe_created:
      '✅ <b>{count} topic(s) created</b> from the timetable:\n{list}',
    secgroupe_exists:
      'ℹ️ No new topic: every module on this photo already exists.',
    secgroupe_saved:
      '✅ Timetable saved ({slots} slot(s), {modules} module(s)). No new topics to create.',
    secgroupe_saved_created:
      '✅ Timetable saved ({slots} slot(s)).\n<b>{count} topic(s) created</b>:\n{list}',
    secgroupe_create_failed:
      '⚠️ {count} topic(s) could not be created:\n{list}',
    secgroupe_create_only_failed:
      '⚠️ Timetable saved ({slots} slot(s)), but no topic could be created:\n{list}',
    secgroupe_no_target:
      '⚠️ This group is not enabled for the bot: the evening summary will not be sent. Enable it first (add the bot + admin approval).',
    secgroupe_inactive_target:
      '⚠️ The bot is stopped in this group (or its owner is no longer admin): the evening summary will not be sent.',
    daily_title: '🗓️ <b>Tomorrow\'s summary — {date}</b>',
    daily_sessions_header: '📚 <b>Planned sessions</b>',
    daily_announcements_header: '📢 <b>Announcements for tomorrow</b>',
    daily_no_sessions:
      'No session is planned tomorrow according to the saved timetable.',
    daily_footer:
      'ℹ️ Planned programme based on the timetable and the latest announcements — subject to change.',
    daily_room: 'Room {room}',
    command_start_desc: 'Start, status or request access',
    command_config_desc: 'Change year and group',
    command_depinfoski_desc: 'Start / restart announcement scan',
    command_stopdepinfo_desc: 'Stop the bot in this group',
    command_ask_desc: 'Ask a question about announcements',
    command_setadmin_desc: 'Promote a member to group administrator',
    setadmin_usage:
      '👤 <b>Usage:</b> <code>/setadmin &lt;Telegram id&gt;</code>\n' +
      'You can also reply to the member\'s message with <code>/setadmin</code>.',
    setadmin_bot_not_admin:
      '🚫 The bot must be a group <b>administrator</b> to promote a member.',
    setadmin_no_right:
      '🚫 The bot lacks the <b>“Add administrators”</b> right. Grant it in the administrator rights, then try again.',
    setadmin_not_member:
      '⚠️ Could not find this member in the group. Check the Telegram ID.',
    setadmin_already: 'ℹ️ <b>{name}</b> is already a group administrator.',
    setadmin_ok: '✅ <b>{name}</b> is now a group <b>administrator</b>.',
    setadmin_failed: '⚠️ Promotion failed: {error}',
    command_secgroupe_desc: 'Create topics from a timetable photo'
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
      '• الحالة: <i>في انتظار الرد</i>\n\n' +
      '💬 راسل <b>@anisSarroub</b> لمزيد من المعلومات.',
    pending_approval: '⏳ لا يزال طلبك <b>في انتظار موافقة المسؤول</b>.',
    access_active:
      '✅ تم تفعيل وصولك (<b>{year} — الفوج {groupe}</b>).\n' +
      '1️⃣ أضف البوت كـ <b>مسؤول</b> في مجموعتك أو قناتك (صلاحية إرسال الرسائل).\n' +
      '2️⃣ اكتب <code>/depinfoski</code> في المجموعة للتشغيل.',
    already_accepted:
      '✅ <b>تمت الموافقة على طلبك من قبل!</b>\n' +
      'الإعدادات الحالية: <b>{year} — الفوج {groupe}</b>\n\n' +
      '{chats}\n\n' +
      'لتغيير الإعدادات: <code>/config</code>.',
    no_admin_chats: 'لا توجد مجموعات/قنوات أضفت فيها البوت كمسؤول بعد. أضفه في مجموعة ثم اكتب <code>/depinfoski</code>.',
    chat_list_header: 'المجموعات / القنوات التي أضفت فيها البوت مسؤولا:',
    chat_group: 'مجموعة',
    chat_channel: 'قناة',
    chat_running: 'يعمل',
    chat_stopped: 'متوقف',
    config_choose_promotion:
      '⚙️ <b>تغيير الإعدادات</b>\nاختر أولا السنة الدراسية الجديدة:',
    config_year_selected:
      '✅ تم اختيار السنة الجديدة: <b>{year}</b>\n\n' +
      'أدخل الآن <b>رقم الفوج الجديد</b> (مثال: <code>4</code>):',
    config_request_sent:
      '📨 <b>تم إرسال طلب التغيير إلى المسؤول!</b>\n' +
      '• السنة: <b>{year}</b>\n' +
      '• الفوج: <b>{groupe}</b>\n' +
      '• الحالة: <i>في انتظار الموافقة</i>',
    config_pending: '⏳ لا يزال <b>تغيير الإعدادات</b> في انتظار موافقة المسؤول.',
    config_not_allowed: '⚠️ لم تتم الموافقة على طلبك بعد. أرسل <code>/start</code> لطلب الوصول.',
    pending_or_rejected: '🚫 طلبك <b>قيد الانتظار أو مرفوض</b>. لا يمكن تشغيل البوت قبل الموافقة.',
    bot_added_pending: '⏳ تمت إضافة البوت، لكن وصولك قيد الانتظار أو مرفوض. لن تعمل أي أمر قبل الموافقة.',
    bot_not_admin: '🚫 يجب أن يكون البوت <b>مسؤولا</b> في هذه المجموعة ليعمل.',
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
    scan_done_none:
      '✅ <b>انتهى الفحص.</b>\n' +
      'لا يوجد إعلان جديد ذو صلة بـ <b>{year} — الفوج {groupe}</b> حالياً.',
    scan_done_sent:
      '✅ <b>انتهى الفحص</b> — {count} إعلان(ات) جديد(ة) لـ <b>{year} — الفوج {groupe}</b>:\n\n' +
      '{titles}\n\n' +
      'التفاصيل في الرسائل أعلاه.',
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
    admin_config_request:
      '⚙️ <b>طلب تغيير الإعدادات (#{id})</b>\n' +
      '• المستخدم: <b>{name}</b> ({username} / المعرّف: <code>{uid}</code>)\n' +
      '• السنة الجديدة: <b>{year}</b>\n' +
      '• الفوج الجديد: <b>{groupe}</b>',
    admin_approved: '✅ تمت الموافقة على الطلب #{id} لـ <code>{uid}</code> ({year}, الفوج {groupe}).',
    admin_config_approved: '✅ تمت الموافقة على التغيير #{id} لـ <code>{uid}</code> ({year}, الفوج {groupe}).',
    admin_rejected: '❌ تم رفض الطلب #{id}.',
    admin_config_rejected: '❌ تم رفض التغيير #{id}.',
    admin_already: 'ℹ️ تمت معالجة الطلب #{id} بالفعل ({status}).',
    admin_accept: '✅ موافقة',
    admin_reject: '❌ رفض',
    accepted_user:
      '🎉 <b>تمت الموافقة على طلبك!</b>\n' +
      'الإعدادات المؤكدة: <b>{year} — الفوج {groupe}</b>\n\n' +
      'لتشغيل البوت:\n' +
      '1️⃣ أضف <b>@depinfoski_bot</b> كـ <b>مسؤول</b> في مجموعتك أو قناتك، مع صلاحية إرسال الرسائل وتثبيت الرسائل.\n' +
      '2️⃣ اكتب <code>/depinfoski</code> في المجموعة. سيجيب البوت "DEP INFO SKI يعمل الآن" ويبدأ فحص الإعلانات.\n\n' +
      '💬 المطوّر: <b>@anisSarroub</b>',
    config_accepted_user:
      '🎉 <b>تم قبول التغيير!</b>\n' +
      'الإعدادات الجديدة: <b>{year} — الفوج {groupe}</b>\n\n' +
      'يعود البوت للعمل في المجموعات/القنوات التي أضفته فيها مسؤولا.',
    rejected_user:
      '❌ <b>لم تتم الموافقة على طلبك.</b>\n' +
      'يمكنك إرسال <code>/start</code> من جديد لتقديم طلب جديد.',
    config_rejected_user:
      '❌ <b>تم رفض التغيير.</b>\n' +
      'أرسل <code>/config</code> لاقتراح إعدادات أخرى.',
    reminder:
      '⏰ <b>تذكير — الحدث يقترب!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'لم يتبقَّ سوى ساعات قليلة قبل البداية.',
    reminder_date_only:
      '⏰ <b>تذكير — الموعد قريب!</b>\n' +
      '{title}\n📅 {when}\n\n' +
      'الحدث مبرمج غداً (لم يُذكر أي توقيت في الإعلان).',
    download_button: '📎 تحميل',
    badge_info: '📢 إعلان',
    badge_important: '⚠️ مهم',
    badge_urgent: '🚨 عاجل',
    author_label: 'المصدر',
    owner_status_left: 'غادر المجموعة',
    owner_status_demoted: 'لم يعد مسؤولاً',
    owner_lost_dm:
      '⚠️ <b>تم اكتشاف تغيير المسؤول</b>\n' +
      'المجموعة: <b>{title}</b>\n' +
      'المسؤول السابق: <b>{owner}</b> ({status})\n\n' +
      'المسؤولون الجدد:\n{admins}\n\n' +
      'تم إيقاف البوت في هذه المجموعة. ماذا تريد أن تفعل؟',
    keep_running: '▶️ إبقاء البوت يعمل',
    stop_group: '⏹ إيقاف المجموعة',
    owner_lost_kept: '✅ <b>البوت يستمر في «{title}».</b>',
    owner_lost_stopped: '⏹ <b>تم إيقاف البوت في «{title}».</b>',
    stopped_by_former_admin:
      '🚫 <b>تم إيقاف البوت من طرف المسؤول السابق للمجموعة.</b>\n' +
      'لإعادة تشغيله، تواصل مع المسؤول: @anisSarroub',
    admin_duplicate_warning:
      '⚠️ <b>يستخدم مستخدم آخر البوت بالفعل لنفس السنة ونفس الفوج ({year} — الفوج {groupe}):</b>\n' +
      '{chats}\n\n' +
      'تأكد من أنها مجموعة مختلفة قبل الموافقة.',
    ask_prompt:
      '❓ <b>ما هو سؤالك؟</b>\n' +
      'أجب على هذه الرسالة بسؤالك (أو اكتب <code>/askdepinfo سؤالك</code>).\n' +
      'يمكنك أيضا إرسال <b>صورة</b> مع سؤالك.',
    ask_photo_question:
      'حلل هذه الصورة وأخبرني بما تغيره لمجموعتي (الحصص، القاعة، التوقيت).',
    ask_usage:
      '❓ <b>الاستخدام:</b> <code>/askdepinfo سؤالك</code>\n' +
      'مثال: <code>/askdepinfo هل لدينا حصة أعمال موجهة في تسيير المشاريع غدا؟</code>',
    ask_too_long:
      '⚠️ سؤالك طويل جدا (الحد الأقصى <b>{max}</b> حرفا).',
    ask_not_running: '🚫 البوت لا يعمل في هذه المجموعة.',
    ask_cooldown:
      '⏳ تم طرح سؤال للتو في هذه المجموعة.\n' +
      'أعد المحاولة بعد <b>{seconds} ثانية</b>.',
    ask_alive: '🤖 <b>{name}</b>، سأتحقق من سؤالك في البيانات المحفوظة (الإعلانات وجدول التوقيت)…',
    ask_almost_done: '🔎 أوشكت على الانتهاء، بضع ثوان فقط…',
    ask_answer: '🤖 <b>{name}</b>، هذا ما وجدته:\n\n{answer}',
    ask_no_answer:
      '🤖 لم أجد إعلانا حديثا يجيب على سؤالك.\n' +
      'تحقق من الإعلانات على الموقع أو اسأل المسؤول.',
    ask_refusal:
      '🚫 أجيب فقط عن الأسئلة المتعلقة بالدراسة وإعلانات القسم ' +
      '(الدروس، الأعمال الموجهة، الأعمال التطبيقية، الامتحانات، الاختبارات، التوقيت، القاعات، الأفواج، الوثائق).\n' +
      'لا يمكنني الإجابة عن هذا النوع من الأسئلة.',
    ask_developer:
      '💬 لأي سؤال حول تطوير البوت، تواصل مع المطوّر: <b>@anisSarroub</b>.',
    ask_error: '⚠️ لم أتمكن من بدء البحث. أعد المحاولة بعد قليل.',
    ask_service_error:
      '⚠️ لا أستطيع الإجابة حاليا. أعد المحاولة لاحقا أو تواصل مع <b>@anisSarroub</b>.',
    secgroupe_dev_only:
      '🔒 <b>الأمر مخصص للمطور فقط.</b>\nلا يمكن إلا لمطور البوت استخدام <code>/secgroupe</code>.',
    secgroupe_topics_skipped:
      '⚙️ <b>المواضيع غير متوفرة في هذه المجموعة.</b>\n' +
      'سيتم حفظ جدول التوقيت على أي حال: سيُستعمل في <code>/askdepinfo</code> وفي ملخص المساء. لن يُنشأ أي موضوع للوحدات.\n' +
      'لإنشائها: فعّل <b>المواضيع</b> وامنح البوت صلاحية <b>إدارة المواضيع</b>، ثم أعد تنفيذ <code>/secgroupe</code>.',
    secgroupe_need_photo:
      '📸 أرسل أولا <b>صورة جدول التوقيت</b> ثم اكتب <code>/secgroupe</code> (أو رد على الصورة بـ <code>/secgroupe</code>).',
    secgroupe_working: '📸 <b>أقوم بتحليل جدول التوقيت…</b>',
    secgroupe_error: '⚠️ لم أتمكن من بدء التحليل. أعد المحاولة بعد قليل.',
    secgroupe_ai_error:
      '⚠️ لم أتمكن من قراءة الصورة. أعد المحاولة بصورة أوضح.',
    secgroupe_no_modules:
      '⚠️ لم أجد أسماء وحدات واضحة في هذه الصورة.',
    secgroupe_created:
      '✅ <b>تم إنشاء {count} موضوع/مواضيع</b> من جدول التوقيت:\n{list}',
    secgroupe_exists:
      'ℹ️ لا يوجد موضوع جديد: كل وحدات هذه الصورة موجودة بالفعل.',
    secgroupe_saved:
      '✅ تم حفظ جدول التوقيت ({slots} حصة، {modules} وحدة). لا توجد مواضيع جديدة.',
    secgroupe_saved_created:
      '✅ تم حفظ جدول التوقيت ({slots} حصة).\n<b>تم إنشاء {count} موضوع/مواضيع</b>:\n{list}',
    secgroupe_create_failed:
      '⚠️ تعذّر إنشاء {count} موضوع/مواضيع:\n{list}',
    secgroupe_create_only_failed:
      '⚠️ تم حفظ جدول التوقيت ({slots} حصة)، لكن تعذّر إنشاء أي موضوع:\n{list}',
    secgroupe_no_target:
      '⚠️ هذا الفوج غير مفعّل في البوت: لن يُرسل ملخص المساء. فعّله أولاً (إضافة البوت + موافقة المسؤول).',
    secgroupe_inactive_target:
      '⚠️ البوت متوقف في هذا الفوج (أو صاحبه لم يعد مسؤولاً): لن يُرسل ملخص المساء.',
    daily_title: '🗓️ <b>ملخص الغد — {date}</b>',
    daily_sessions_header: '📚 <b>الحصص المبرمجة</b>',
    daily_announcements_header: '📢 <b>إعلانات الغد</b>',
    daily_no_sessions: 'لا توجد حصة مبرمجة غدا حسب جدول التوقيت المحفوظ.',
    daily_footer:
      'ℹ️ البرنامج المتوقع حسب جدول التوقيت وآخر الإعلانات — قابل للتغيير.',
    daily_room: 'قاعة {room}',
    command_start_desc: 'التشغيل أو الحالة أو طلب الوصول',
    command_config_desc: 'تغيير السنة والفوج',
    command_depinfoski_desc: 'تشغيل / إعادة تشغيل فحص الإعلانات',
    command_stopdepinfo_desc: 'إيقاف البوت في هذه المجموعة',
    command_ask_desc: 'طرح سؤال حول الإعلانات',
    command_setadmin_desc: 'ترقية عضو إلى مسؤول في المجموعة',
    setadmin_usage:
      '👤 <b>الاستخدام:</b> <code>/setadmin &lt;معرّف Telegram&gt;</code>\n' +
      'يمكنك أيضا الرد على رسالة العضو بـ <code>/setadmin</code>.',
    setadmin_bot_not_admin:
      '🚫 يجب أن يكون البوت <b>مسؤولا</b> في المجموعة لترقية عضو.',
    setadmin_no_right:
      '🚫 لا يملك البوت صلاحية <b>«إضافة مسؤولين»</b>. امنحه إياها في حقوق المسؤول ثم أعد المحاولة.',
    setadmin_not_member:
      '⚠️ لم أجد هذا العضو في المجموعة. تحقق من معرّف Telegram.',
    setadmin_already: 'ℹ️ <b>{name}</b> مسؤول بالفعل في المجموعة.',
    setadmin_ok: '✅ <b>{name}</b> أصبح الآن <b>مسؤولا</b> في المجموعة.',
    setadmin_failed: '⚠️ فشلت الترقية: {error}',
    command_secgroupe_desc: 'إنشاء مواضيع من صورة جدول التوقيت'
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
