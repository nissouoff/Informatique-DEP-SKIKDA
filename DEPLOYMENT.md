# Déploiement (Cloudflare Worker + Turso)

Le Worker répond **instantanément** à Telegram (`/start`, choix de la promotion, numéro de groupe, boutons ✅/❌, `/depinfoski`).
Le workflow GitHub ne garde que les jobs déclenchés par le Worker : notification à l'admin, message d'acceptation, scraping et envoi des annonces.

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
curl "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/dispatch?secret=TON_WEBHOOK_SECRET&mode=scheduled"
curl "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/dispatch?secret=TON_WEBHOOK_SECRET&mode=scrape&chat_id=-5588620665"
```

### Contrôle de l'admin propriétaire

Avant chaque envoi (scan horaire ou `/depinfoski`), le bot vérifie que l'utilisateur approuvé qui a ajouté le bot (`targets.owner_user_id`) est toujours `creator`/`administrator` du groupe.

- Si l'admin a **quitté** le groupe ou a été **rétrogradé** : le groupe est arrêté (`targets.active = 0`) et le développeur reçoit un DM avec l'ancien admin, les admins actuels et deux boutons :
  - **Laisser le bot en marche** → `targets.admin_override = 1`, le bot continue ;
  - **Arrêter le groupe** → le bot reste arrêté et poste dans le groupe le message « arrêté par l'ancien administrateur ».
- Si le bot lui-même n'est plus administrateur (`member`/`restricted`), `bot_admin = 0` et les envois s'arrêtent.
- En cas d'erreur réseau pendant la vérification, rien n'est coupé.

Nécessite le secret Worker `ADMIN_CHAT_ID` (déjà utilisé par le workflow GitHub).

## 5. Brancher le webhook Telegram

Remplace `TON_WEBHOOK_SECRET` par la même valeur que dans `wrangler secret put WEBHOOK_SECRET` :

```bash
curl "https://depinfo-skikda-bot.<TON-SOUS-DOMAINE>.workers.dev/setup?secret=TON_WEBHOOK_SECRET"
```

La réponse JSON doit contenir `"ok":true` et l'URL `https://.../webhook`.

## 6. Test

Envoie `/start` au bot : le message de bienvenue et les boutons arrivent immédiatement. Si la demande est déjà acceptée, le bot renvoie la configuration actuelle et la liste des groupes/canaux où **tu** as ajouté le bot comme administrateur.
Choisis une promotion, envoie le numéro de groupe : la demande part à l'admin via le workflow.
Quand l'admin clique sur ✅, le workflow déclenche l'acceptation et le message à l'utilisateur.
`/config` (utilisateur accepté) permet de soumettre une nouvelle promotion/groupe. Le bot s'arrête partout jusqu'à acceptation du changement par l'admin.
`/depinfoski` dans un groupe où le bot est admin lance le scraping immédiatement, puis le workflow rescane le site toutes les heures. Seuls les administrateurs du groupe peuvent l'utiliser ; si le bot est déjà en marche, il le signale. `/stopdepinfo` (admin du groupe uniquement) l'arrête dans ce groupe et affiche « DEP INFO SKI HORS SERVICE ». Pour que les annonces importantes soient épinglées, le bot doit aussi avoir le droit **« épingler des messages »** dans les droits d'administrateur du groupe.

Tant qu'une demande est en attente ou refusée, ajouter le bot admin dans un groupe ne le démarre pas : `/depinfoski` refuse de lancer le scan jusqu'à acceptation.

Les messages générés par le bot (hors texte des annonces) et les descriptions des commandes suivent la langue de l'interface Telegram de chaque utilisateur (`fr`, `en`, `ar`, sinon `fr`).

> `depinfo.sqlite` n'est plus utilisé : l'état est maintenant dans Turso, partagé par le Worker et GitHub Actions.
