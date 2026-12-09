# Déploiement (Cloudflare Worker + Turso)

Le Worker répond **instantanément** à Telegram (`/start`, choix de la promotion, numéro de groupe, boutons ✅/❌, `/depinfoski`, `/askdepinfo`).
Le workflow GitHub ne garde que les jobs déclenchés par le Worker : notification à l'admin, message d'acceptation, scraping/envoi des annonces et réponse aux questions.

## 1. Base Turso

```bash
curl -sSf https://install.turso.tech | sh
turso auth signup        # ou: turso auth login
turso db create depinfo-skikda
turso db show depinfo-skikda --url
turso db tokens create depinfo-skikda
```

Garde la URL (`libsql://...`) et le token.

## 2. Initialiser le schéma

```bash
npm install
export TURSO_DATABASE_URL="libsql://..."
export TURSO_AUTH_TOKEN="..."
npm run db:init
```

## 3. Secrets GitHub (déjà en place sauf Turso)

```bash
gh secret set TURSO_DATABASE_URL -R nissouoff/Informatique-DEP-SKIKDA --body "$TURSO_DATABASE_URL"
gh secret set TURSO_AUTH_TOKEN  -R nissouoff/Informatique-DEP-SKIKDA --body "$TURSO_AUTH_TOKEN"
```

Déjà présents : `TELEGRAM_TOKEN`, `OPENROUTER_API_KEY`, `ADMIN_CHAT_ID`.

## 4. Worker Cloudflare

```bash
npx wrangler login
npx wrangler secret put TELEGRAM_TOKEN      # token du bot @depinfoski_bot
npx wrangler secret put WEBHOOK_SECRET      # ex: openssl rand -hex 16
npx wrangler secret put TURSO_DATABASE_URL
npx wrangler secret put TURSO_AUTH_TOKEN
npx wrangler secret put GITHUB_REPO         # nissouoff/Informatique-DEP-SKIKDA
npx wrangler secret put GITHUB_TOKEN        # PAT avec l'permission "Actions: write" sur le repo
npx wrangler secret put ADMIN_CHAT_ID       # identifiant Telegram du développeur/admin (DM + boutons)
npx wrangler deploy
```

`GITHUB_TOKEN` doit être un Personal Access Token (classique avec `repo`/`workflow`, ou fine-grained avec **Actions: write**), sinon le Worker ne pourra pas déclencher `workflow_dispatch`.

Le `wrangler.toml` contient un **Cron Trigger Cloudflare** (`0 * * * *`) : le Worker déclenche lui-même le workflow `scheduled` une fois par heure, même si le cron GitHub Actions s'arrête. Le cron GitHub reste en secours (même cadence horaire). Un déclenchement manuel est aussi possible :

```bash
# Le secret passe par un en-tête (recommandé), plus par l'URL.
curl -H "Authorization: Bearer TON_WEBHOOK_SECRET" \
  "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/dispatch?mode=scheduled"

curl -H "Authorization: Bearer TON_WEBHOOK_SECRET" \
  "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/dispatch?mode=scrape&chat_id=-5588620665"

# Réponse à une question /askdepinfo (mode `ask`)
curl -H "Authorization: Bearer TON_WEBHOOK_SECRET" \
  "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/dispatch?mode=ask&chat_id=-1005660560193&user_id=6429054089&user_name=Test&lang=fr&question=Y%20a-t-il%20un%20TD%20demain%20%3F"
```

`x-webhook-secret: TON_WEBHOOK_SECRET` est aussi accepté. L'ancien paramètre `?secret=` reste toléré pour compatibilité mais **ne doit plus être utilisé** : il apparaît dans les logs et l'historique.

### Contrôle de l'admin propriétaire

Avant chaque envoi (scan horaire ou `/depinfoski`), le bot vérifie que l'utilisateur approuvé qui a ajouté le bot (`targets.owner_user_id`) est toujours `creator`/`administrator` du groupe.

- Si l'admin a **quitté** le groupe ou a été **rétrogradé** : le groupe est arrêté (`targets.active = 0`) et **le propriétaire qui a activé le bot** (`targets.owner_user_id`) reçoit un DM avec l'ancien admin, les admins actuels et deux boutons :
  - **Laisser le bot en marche** → `targets.admin_override = 1`, le bot continue ;
  - **Arrêter le groupe** → le bot reste arrêté et poste dans le groupe le message « arrêté par l'ancien administrateur ».
  - Si le DM au propriétaire échoue (bot bloqué ou jamais démarré en privé), le développeur (`ADMIN_CHAT_ID`) reçoit le même message en secours.
- Seuls le propriétaire du groupe et le développeur peuvent utiliser ces deux boutons.
- Si le bot lui-même n'est plus administrateur (`member`/`restricted`), `bot_admin = 0` et les envois s'arrêtent.
- En cas d'erreur réseau pendant la vérification, rien n'est coupé.

`ADMIN_CHAT_ID` (secret Worker) sert uniquement de secours pour ce DM et d'autorisation pour les boutons d'acceptation/refus des demandes.

### Commandes du développeur et `/setadmin`

Le **développeur** (`DEV_USER_ID = 1345575045` dans `worker.js`) peut exécuter les commandes de groupe (`/depinfoski`, `/stopdepinfo`, `/secgroupe`, `/setadmin`) **même s'il n'est pas administrateur du groupe**, à condition que **le bot soit lui-même administrateur**. Il est aussi dispensé de la demande d'accès (approbation admin).

`/setadmin <id Telegram>` (ou en **réponse** au message du membre, sans argument) promeut ce membre **administrateur du groupe**. Conditions :

- l'auteur doit être administrateur du groupe **ou** le développeur (avec le bot admin) ;
- le bot doit être admin avec le droit **« Ajouter des administrateurs »** (`can_promote_members`), sinon le bot explique le droit manquant ;
- les droits accordés sont ceux d'un administrateur classique, **sans** « Ajouter des administrateurs » (pas de promotion en cascade) ;
- si le membre est déjà admin, le bot le signale sans rien changer.

La commande apparaît dans le menu Telegram des **administrateurs** de groupe (comme `/secgroupe`) ; le développeur peut toujours la taper à la main.

### Résumé IA et variantes par groupe

Chaque annonce est lue par l'IA, qui la **reformule en un résumé clair et fidèle** (elle n'est plus recopiée mot pour mot) **dans la langue du groupe destinataire**. Le bot conserve les faits utiles (matière, type d'épreuve, date, heure, salle, consignes) et supprime les liens, l'auteur et les en-têtes. Le titre est lui aussi traduit quand l'annonce est dans une autre langue.

Quand une annonce cite plusieurs groupes (ex. une micro-interrogation avec `Groupe 1`, `Groupe 2`, `Groupe 3`, `Groupe 4`), le bot génère **un résumé différent par groupe** dans la table `announcement_variants` (clé `hash + section + groupe`) :

- chaque groupe ne reçoit **que sa ligne** (sa date, son heure, sa salle) ;
- un groupe non cité par l'annonce ne la reçoit pas ;
- la date d'épinglage/rappel est celle du groupe concerné, pas celle d'un autre groupe ;
- si la date du groupe concerné est **déjà passée**, l'annonce est marquée non pertinente pour ce groupe : elle n'est ni envoyée ni rappelée, même si d'autres groupes ont une date future. Le bot ne retombe jamais sur la date d'un autre groupe (cause du faux rappel « 8 décembre » pour le groupe 4) et n'utilise pas la date renvoyée par l'IA quand l'annonce cite plusieurs groupes sans date identifiable pour le groupe ciblé.

Les dates **sans année** sont résolues par rapport à la **date de publication** de l'annonce, jamais par rapport au jour du scan. Une annonce publiée le `02/11/2026` qui parle du « 3 novembre » reste donc le `03/11/2026` (événement passé), même si le scan tourne un mois plus tard : elle n'est pas projetée sur novembre 2027. Une année écrite explicitement (`November 2,2026`, `2 novembre 2026`) est toujours respectée.

Un mode **`DRY_RUN`** permet de tester sans rien envoyer : le workflow génère et enregistre les résumés, affiche dans les logs ce qui *aurait* été envoyé et n'appelle ni `sendMessage` ni `pinChatMessage`. Il s'active avec `dry_run=1` sur le workflow manuel (ou `DRY_RUN=1` en local). Combiné à `chat_id`, il permet de valider un nouveau modèle uniquement dans le groupe d'essai.

Si l'annonce ne donne **aucune heure**, la date est stockée sans heure (`AAAA-MM-JJ`) : le rappel est envoyé la veille au soir et n'affiche jamais un faux `00:00`. Aucun rappel n'est envoyé pour une annonce qui **annule ou reporte** un événement. L'annonce reste épinglée jusqu'à la fin de la journée concernée.

L'annonce de base reste stockée une fois dans `announcements` (contexte de `/askdepinfo`), et les résumés par groupe dans `announcement_variants`. Si l'IA est momentanément indisponible, un secours déterministe limite le texte au groupe ciblé (jamais le texte complet d'une annonce multi-groupes) et sera retenté au prochain `/depinfoski`.

### `/askdepinfo` (questions des membres)

`/askdepinfo <question>` est ouvert à **tous les membres** des groupes où le bot tourne (pas seulement aux admins).

Si le membre tape `/askdepinfo` **sans question**, le bot répond « Quelle est ta question ? » et il suffit de **répondre à ce message** avec la question (texte ou **photo**) : elle est traitée comme un `/askdepinfo`, sans retaper la commande. On peut aussi envoyer directement une photo avec `/askdepinfo` en légende, ou joindre une photo à la question. (Telegram envoie la commande dès qu'on la choisit dans la liste : le bot ne peut pas pré-remplir la zone de saisie, d'où ce système de réponse.)

1. Le Worker vérifie que le groupe est actif, que le bot est admin et que le propriétaire approuvé est toujours admin du groupe.
2. Il pose un **verrou atomique de 60 secondes par groupe** dans la table `ask_locks` : une seule question acceptée par minute et par groupe. Une question refusée (trop longue, hors sujet) ne consomme pas le verrou.
3. Il envoie immédiatement un message « vivant » (`🤖 <nom>, attends je vérifie…`), puis déclenche le workflow en mode `ask`.
4. Le workflow **ne fait aucun scrape en direct**. Il combine :
   - l'**emploi du temps structuré** du groupe, enregistré en JSON par `/secgroupe` dans `group_timetables` (module, type Cours/TD/TP, enseignant, salle, jour, heure) ;
   - les **dernières annonces déjà en cache** dans la base (les variantes propres au groupe) ;
   - la **photo éventuelle**, transcrite par un modèle de vision puis traitée comme donnée non fiable.
5. L'IA répond dans la langue de la question en appliquant ces priorités :
   - les **TD et TP** sont prioritaires et obligatoires ; les **Cours** ont une influence faible ;
   - une annonce qui annule, reporte ou change une séance, une salle ou une heure **remplace** l'emploi du temps pour la date concernée, avec une annonce professionnelle et détaillée (ancienne et nouvelle information) ;
   - elle n'invente jamais de module, prof, salle, heure ou date, ne présente pas une annonce passée comme une nouveauté et ne transforme pas un événement annulé/reporté en rappel ;
   - si l'emploi du temps répond sans annonce contraire, la réponse s'appuie dessus en précisant que c'est le programme prévu ;
   - si aucune source ne contient l'information, le bot répond qu'il n'a rien trouvé.
6. La réponse est nettoyée (HTML limité à `<b>`, `<i>`, `<code>`, liens supprimés) et la question est limitée à **500 caractères**.

Le mode `ask` a sa **propre concurrence** (`depinfo-<chat_id>`) : les questions de groupes différents ne se bloquent pas et ne retardent pas le scan horaire.

### `/secgroupe` (sujets du forum à partir de l'emploi du temps)

Dans un groupe transformé en **forum**, un **administrateur du groupe** (ou le développeur `DEV_USER_ID = 1345575045`, même sans être admin) envoie une **photo de l'emploi du temps**, puis tape `/secgroupe` (ou répond à la photo avec `/secgroupe`, ou met la commande en légende de la photo). La dernière photo envoyée par ce membre est mémorisée 30 minutes dans `pending_photos`.

La commande est **réservée aux administrateurs du groupe** (et au développeur, même s'il n'est ni administrateur ni utilisateur approuvé du groupe, tant que le bot est admin). Les autres membres reçoivent un refus. Elle fonctionne dans **n'importe quel groupe** où le bot est présent : chaque groupe de classe peut enregistrer son propre emploi du temps (la commande apparaît pour les administrateurs du groupe dans la liste Telegram).

1. Le Worker vérifie si les **sujets sont actifs** (`is_forum`) et si le bot est admin avec le droit **Gérer les sujets**. Les sujets sont **optionnels** : s'ils manquent, Telegram n'autorise pas un bot à activer l'option « Sujets » lui-même, donc le bot prévient le développeur, **enregistre quand même l'emploi du temps** (utilisé par `/askdepinfo` et le résumé du soir) et saute seulement la création des sujets de module.
2. Il déclenche le workflow en mode `secgroupe`.
3. Le workflow télécharge la photo (`getFile`), l'envoie à un modèle de vision (OrcaRouter, puis OpenRouter en secours) et récupère l'**emploi du temps structuré** : module, enseignant, salle, jour, heure, type (Cours/TD/TP). Il est enregistré dans `group_timetables`, **lié au groupe** (`chat_id`) ; c'est cette donnée qui sert à `/askdepinfo` et au résumé du soir.
4. Les noms de modules sont nettoyés et dédupliqués. Un **sujet est créé par module absent** de `group_topics` ; le sujet intégré `General` n'est jamais recréé. Telegram ne prévient pas le bot quand un sujet est supprimé à la main : avant de considérer un module comme déjà présent, le bot vérifie que son sujet existe encore (`editForumTopic`) et retire de `group_topics` les lignes orphelines, puis recrée le sujet. Un échec de création est signalé par un **message d'erreur dédié** (et non plus seulement dans les logs).
5. Le bot répond avec la liste des sujets créés, ou indique qu'aucun module nouveau n'a été trouvé. Si le groupe n'est pas encore activé pour le bot (ou si le bot y est arrêté), il prévient que **le résumé du soir ne sera pas envoyé** tant que ce n'est pas réglé.

`DRY_RUN=1` (entrée `dry_run=1` du workflow) lit la photo et journalise les modules **sans créer ni envoyer** quoi que ce soit.

### Routage des annonces vers les sujets

Pour **tous les groupes** qui possèdent des sujets créés par `/secgroupe` (table `group_topics`), **avant chaque envoi**, le bot demande au modèle de texte (`topic-router.js`) si l'annonce concerne clairement un des sujets :

- si un module est identifié de façon sûre (nom complet, sigle, abréviation, examen/TD/TP/notes de ce module), l'annonce est publiée **dans ce sujet** (`message_thread_id`) ;
- si l'annonce concerne plusieurs modules, des informations générales, ou en cas de doute, elle est publiée dans **General** ;
- si l'IA de routage échoue, ou si le sujet a été supprimé entre-temps, l'annonce est publiée dans **General** (jamais perdue).

Le modèle ne renvoie qu'un **numéro de sujet** ; le nom et l'identifiant du topic viennent uniquement de la table `group_topics`, donc il ne peut pas inventer un sujet. Les groupes sans sujets (non forums, ou sans `/secgroupe`) ne sont pas concernés.

### Alerte doublon à l'admin

Quand une demande d'accès (ou de changement de config) concerne une année + un groupe déjà utilisés par **un autre propriétaire**, le message envoyé au développeur ajoute une alerte listant ces groupes, leur propriétaire et leur état (en marche / arrêté). Cela permet de vérifier qu'il ne s'agit pas du même groupe avant d'accepter. Les groupes du demandeur lui-même et les autres groupes ne sont pas listés.

## 5. Brancher le webhook Telegram

Remplace `TON_WEBHOOK_SECRET` par la même valeur que dans `wrangler secret put WEBHOOK_SECRET` :

```bash
curl -H "Authorization: Bearer TON_WEBHOOK_SECRET" \
  "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/setup"
```

La réponse JSON doit contenir `"ok":true` et l'URL `https://.../webhook`.

Rafraîchis aussi le menu des commandes (ajoute `/askdepinfo` dans les groupes) :

```bash
curl -H "Authorization: Bearer TON_WEBHOOK_SECRET" \
  "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/commands"
```

## 6. Test

Envoie `/start` au bot : le message de bienvenue et les boutons arrivent immédiatement. Si la demande est déjà acceptée, le bot renvoie la configuration actuelle et la liste des groupes/canaux où **tu** as ajouté le bot comme administrateur.
Choisis une promotion, envoie le numéro de groupe : la demande part à l'admin via le workflow.
Quand l'admin clique sur ✅, le workflow déclenche l'acceptation et le message à l'utilisateur.
`/config` (utilisateur accepté) permet de soumettre une nouvelle promotion/groupe. Le bot s'arrête partout jusqu'à acceptation du changement par l'admin.
`/depinfoski` dans un groupe où le bot est admin lance le scraping immédiatement, puis le workflow rescane le site toutes les heures. Seuls les administrateurs du groupe peuvent l'utiliser ; si le bot est déjà en marche, il le signale. Le bot envoie **uniquement les annonces** : aucun récapitulatif « scan terminé » n'est posté après l'envoi. S'il n'y a **rien de nouveau**, le bot reste totalement silencieux. `/stopdepinfo` (admin du groupe uniquement) l'arrête dans ce groupe et affiche « DEP INFO SKI HORS SERVICE ». Pour que les annonces importantes soient épinglées, le bot doit aussi avoir le droit **« épingler des messages »** dans les droits d'administrateur du groupe.

### Résumé quotidien du lendemain (20:00, heure d'Algérie)

Chaque soir à **20:00 (heure d'Algérie, UTC+1)**, le Cloudflare Cron du Worker déclenche le mode `daily` (à la place du scan horaire de cette heure-là). Ce mode :

1. lance un **scan automatique des annonces** (même logique que le scan horaire : les nouvelles annonces sont envoyées normalement) ;
2. pour chaque groupe **qui possède un emploi du temps enregistré** par `/secgroupe`, envoie un **résumé du lendemain** dans le sujet General :
   - les **séances de demain** tirées de l'emploi du temps (module, type Cours/TD/TP, horaire, salle, enseignant), TD/TP mis en avant ;
   - les **annonces qui concernent demain** (date d'événement = demain, ou annonce récente qui parle explicitement de « demain ») ; une annonce qui annule/reporte/change une séance remplace l'emploi du temps pour demain ;
   - s'il n'y a **aucune annonce**, le message se limite aux séances de l'emploi du temps (« petit rappel »).

Garde-fous :
- un groupe **sans emploi du temps** ne reçoit rien ;
- un seul résumé par groupe et par date, verrouillé dans `daily_summaries` (un redémarrage du job ne renvoie pas le message) ;
- si l'IA échoue, une version **déterministe** est envoyée : elle ne contient que les données de l'emploi du temps et le texte des annonces déjà en cache, donc aucune invention possible ;
- l'IA n'a le droit d'utiliser que les séances et annonces fournies : pas de module, salle, heure ou date inventés, pas d'annonce passée présentée comme nouvelle.

Le résumé n'est envoyé que dans les groupes qui ont lancé `/secgroupe` avec une photo. Un lancement manuel pour tester : `gh workflow run bot.yml -f mode=daily -f dry_run=1` (le texte est écrit dans les logs, rien n'est envoyé). Pour prévisualiser un autre jour avec les vraies séances de l'emploi du temps, ajouter `-f daily_date=AAAA-MM-JJ` (pris en compte uniquement avec `dry_run=1`).

Les jours de l'emploi du temps sont reconnus en français, en anglais et en arabe (`jeudi`, `Thursday`, `الخميس`…), avec ou sans hamza/harakat.

> Dans un groupe, quand on choisit une commande dans la liste Telegram, le client ajoute automatiquement le nom du bot : `/depinfoski@depinfoski_bot`. C'est le comportement normal de Telegram (pour router la commande vers le bon bot) et le bot accepte les deux formes. On peut aussi taper la commande à la main pour qu'elle parte sans suffixe.

`/askdepinfo est-ce qu'on a un TD demain ?` peut être envoyé par n'importe quel membre : le bot répond « attends je vérifie », puis donne la réponse (ou un refus). Une deuxième question dans la même minute reçoit le temps d'attente restant.

Tant qu'une demande est en attente ou refusée, ajouter le bot admin dans un groupe ne le démarre pas : `/depinfoski` refuse de lancer le scan jusqu'à acceptation.

Les messages générés par le bot (hors texte des annonces) et les descriptions des commandes suivent la langue de l'interface Telegram de chaque utilisateur (`fr`, `en`, `ar`, sinon `fr`).

> `depinfo.sqlite` n'est plus utilisé : l'état est maintenant dans Turso, partagé par le Worker et GitHub Actions.

## 7. Sécurité

- Le webhook Telegram est protégé par `x-telegram-bot-api-secret-token` (comparaison à temps constant).
- `/setup`, `/commands` et `/dispatch` exigent le secret en en-tête (`Authorization: Bearer ...` ou `x-webhook-secret`). Le paramètre `?secret=` n'est conservé que pour compatibilité.
- `/dispatch` n'accepte qu'une liste fermée de modes (`scheduled`, `admin_request`, `admin_decision`, `scrape`, `refresh`, `ask`).
- Les boutons ✅/❌ ne fonctionnent que pour `ADMIN_CHAT_ID` ; les boutons `adminchk:*` (relancer/arrêter après départ de l'admin propriétaire) sont réservés au propriétaire du groupe (`targets.owner_user_id`) et au développeur en secours ; les commandes de groupe (`/depinfoski`, `/stopdepinfo`) vérifient les droits admin du groupe.
- Toutes les requêtes SQL sont paramétrées et les textes injectés dans les messages HTML sont échappés.
- `/askdepinfo` est limité à 500 caractères, verrouillé 60 s par groupe, et le prompt IA traite la question et les annonces comme des **données non fiables** (pas d'instructions exécutées, pas de liens).

> **Rotation recommandée** : l'ancien `WEBHOOK_SECRET` a circulé dans des URLs de test. Génère-en un nouveau (`openssl rand -hex 16`), mets à jour le secret Worker (`npx wrangler secret put WEBHOOK_SECRET`), redéploie, puis relance `/setup` et `/commands` avec le nouveau secret. Les anciens liens `?secret=` cessent alors de fonctionner.
