# Adurofie PMS - Admin Platform (nesi-pharma-admin)

Web platform Nesisoft uses to run the Adurofie PMS business: issue and revoke licence
keys, configure licence tiers and the features they unlock, register pharmacies, manage
Nesisoft staff accounts, and review the audit log. The desktop app (`nesi-pharma`)
activates and verifies its licence against this platform's public API.

- `server/` - Express + TypeScript + Prisma (PostgreSQL). Runs on Render,
  with the database on Supabase.
- `client/` - React + TypeScript + Vite + Tailwind + React Query, on Vercel at
  https://adurofie.nesisoft.com: the Adurofie PMS landing page at `/` (`client/src/landing/`)
  and the admin dashboard under `/admin`. Vercel forwards `/api/*` to the server.

## Getting started

Requirements: Node.js 22 LTS and a PostgreSQL database.

```bash
npm run install:all
cp server/.env.example server/.env    # set DATABASE_URL and the secrets
cp client/.env.example client/.env
npm run db:deploy                     # create the tables (server/prisma/migrations)
npm run db:seed                       # tiers, features and the first super admin
npm run dev                           # API on :5000, site on :3300 (landing /, admin /admin)
```

Locally the seed creates `admin@nesipharma.com` / `Admin@123456` unless `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are set; in production it refuses to run without them.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `dev:server` / `dev:client` | Run both, or one side |
| `npm run build` | Build server and client |
| `npm start` | Start the built server |
| `npm run db:deploy` | Bring the database up to this version (what a deploy runs) |
| `npm run db:migrate` | After a change to the schema: write the migration (below, Changing the database) |
| `npm run db:generate` / `db:seed` | Prisma's client; the plans, features and first super admin |

## Hosting

```
browser / desktop app ──> https://adurofie.nesisoft.com (Vercel, client/)
                              /          landing page
                              /admin/*   admin dashboard
                              /api/*  ──> https://nesisoft-pharma-api.onrender.com (Render, server/)
                                                └──> Supabase Postgres
```

Everyone, including installed desktop apps, uses `adurofie.nesisoft.com`, so the server
can move hosts without breaking anything: only the `/api/*` rewrite in
`client/vercel.json` names the Render URL. (Until 2026-11-29 the site was
`pharma.nesisoft.com`; desktop builds before 1.5.0 still call that retired address.)

### Search engines (Google)

The site tells search engines what to index: `client/public/robots.txt` and `sitemap.xml`
list the landing page, `client/index.html` names its address and describes the product, and
`/admin` answers `noindex`. Getting it into Google is done once, in
[Google Search Console](https://search.google.com/search-console):

1. Add a **Domain** property for `nesisoft.com` (it covers every site under it). Google gives
   a `TXT` record: add it in **Vercel** > Domains > `nesisoft.com`, which answers for the
   domain's DNS, then click Verify.
2. **Sitemaps**: submit `https://adurofie.nesisoft.com/sitemap.xml`.
3. **URL Inspection**: `https://adurofie.nesisoft.com/`, then **Test live URL** (it shows the
   page as Googlebot gets it, so it also shows whether Vercel's Firewall lets Googlebot
   through), then **Request indexing**.

### Database (Supabase)

Use the **Session pooler** connection string (Connect > Session pooler, port 5432). It
works over IPv4, which Render needs; the direct `db.<ref>.supabase.co` host is IPv6-only.

### Server (Render)

The live server is the web service **adurofie** on Render
(`https://nesisoft-pharma-api.onrender.com`), deployed on every push to `main`. Its settings
are changed by hand in Render's dashboard (Environment, then save **and deploy**): nothing in
this repository sets them. There was a `render.yaml` Blueprint until 2026-12-22; it made a
second service and never reached the live one.

To set up the server again: New > Web Service > this repository, on the free plan, in the
region closest to the Supabase project (Frankfurt for `eu-central-1`), with

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Build Command | `npm ci && npm run build && npm run db:deploy && npm run db:seed-if-empty` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

and these environment variables (copy the secrets from the old service, never make new ones
for a database in use):

| Variable | Value |
|---|---|
| `NODE_VERSION`, `NODE_ENV` | `22`, `production` |
| `DATABASE_URL` | the Supabase session pooler string, with the database password |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | two long random values |
| `LICENSE_SECRET_KEY` | a long random value |
| `LICENSE_SIGNING_KEY` | the private key that signs licences (`npm run licence:keygen` in `server/`); installed apps trust only its public half |
| `CORS_ORIGIN` | `https://adurofie.nesisoft.com` |
| `TRUST_PROXY` | see below |
| `CLOUD_URL`, `CLOUD_COMMAND_KEY` | optional: the cloud's address and this server's key for commands to it (`npm run cloud:keygen`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | the first super admin, created on a new database |

Each deploy builds the server, applies the migrations the database doesn't have yet
(`server/scripts/migrate.ts`), and seeds the database only if it has no admin user yet
(`prisma/seed-if-empty.ts`). When one of these fails, the version before goes on running.
Change the admin password after the first sign-in.

#### Changing the database

1. Change `server/prisma/schema.prisma`, then `npm run db:migrate -- --name <what-changes>`
   against a local database. It writes a folder in `server/prisma/migrations`: read its SQL
   and commit it with the change. The checks refuse a schema without its migration.
2. The version before still runs while the migration does, and must go on working: add first,
   and remove a column or table only in a later release, when nothing uses it.
3. Make a copy (Backups, below) before merging. Merging deploys.
4. Never edit a migration that was applied anywhere, and never run `prisma db push` on the live
   database: write another migration.

A database made before the migrations (with `prisma db push`) is taken over at the first
`db:deploy`: when it is exactly what the schema describes, the migrations are marked as
applied and nothing changes; when all it lacks is what the newest migrations make, those are
applied; otherwise it stops and says what differs. A migration that only corrects rows is
applied too: `prisma db push` never ran it.

#### Backups

Supabase's own backups depend on the plan (Database > Backups in its dashboard). A copy of
your own, on a PC with Docker:

1. Put the session pooler string, password included, in
   `%USERPROFILE%\.adurofie\admin-db-url.txt`.
2. `powershell -ExecutionPolicy Bypass -File server\scripts\backup-db.ps1`. It saves
   `%USERPROFILE%\.adurofie\admin-backups\admin-<date>.dump`, checks that it reads back, and
   keeps the newest 30.
3. Every day by itself, at 13:00 while you are signed in and Docker runs (PowerShell, in this
   repository's folder):

   ```powershell
   Register-ScheduledTask -TaskName "Adurofie admin database backup" -Trigger (New-ScheduledTaskTrigger -Daily -At 13:00) -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Action (New-ScheduledTaskAction -Execute powershell -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PWD\server\scripts\backup-db.ps1`"")
   ```

The copies hold customers' contact details: keep them on an encrypted drive (BitLocker).

To restore one into a **new** Supabase project (never over the live one): put the new
project's session pooler string in a file, and

```powershell
$env:PGURL = (Get-Content <that file> -Raw).Trim()
docker run --rm -e PGURL -v "$env:USERPROFILE\.adurofie\admin-backups:/in" postgres:17-alpine sh -c 'pg_restore --dbname="$PGURL" --no-owner --no-privileges --clean --if-exists --exit-on-error /in/<the copy>.dump'
```

Then set `DATABASE_URL` on Render to the new project and deploy. The other secrets stay as they
are: with other ones, licences already issued would stop working.

- The server refuses to start in production without `JWT_SECRET` and `JWT_REFRESH_SECRET`.
- Keep `LICENSE_SECRET_KEY` stable: it signs the checksum of every licence key, so
  changing it invalidates keys already issued.
- `TRUST_PROXY` is the number of proxies in front of the server: Vercel, Cloudflare (in
  front of every Render service) and Render's own. `GET /api/health` returns `ip`; through
  adurofie.nesisoft.com it must be your own public IP, or rate limits would count all
  visitors together. Use the lowest number that shows it.
- 5 wrong passwords in a row lock an admin account for 5 minutes, then 10, 20, 40 and 60.
  A super admin's Reset Password on the Admin Users page unlocks it at once.
- Signing out, changing a password and Reset Password end all of that admin's sign-ins, on
  every device.
- For a monitor that emails when the server can't work: `GET /api/health/ready` asks the
  database too, and answers 503 when it can't. Keep Render's Health Check Path on
  `/api/health`: restarting the server doesn't bring a database back.
- On the free plan the server sleeps after 15 minutes without requests and takes about a
  minute to wake. Vercel waits up to 120 seconds, so the first request is slow, not lost.

### Website (Vercel)

Import this repository with **Root Directory** `client` (framework Vite; `client/vercel.json`
holds the build and the rewrites). Don't set `VITE_API_URL`: the site calls `/api` on its
own domain. Add the domain `adurofie.nesisoft.com` under Settings > Domains and create the
DNS record Vercel shows (a CNAME for `adurofie`).

The landing page has two forms: "Get the free version", whose download button appears once
the form is sent, and "Request a licence". Both end up on the admin's Requests page
(below). The download is the newest installer published in the public
`Nesisoft/adurofie-pms-releases` repository (`client/src/landing/site.ts`, with the phone
number, email and hours the page shows), and the plans section reads
`GET /api/public/license/plans`.

## Requests from the website

`POST /api/public/requests` (no sign-in, 20 an hour per address) keeps a form in
`website_requests`. Admin > Requests lists them, newest first, with a count of the new ones
in the menu: call, WhatsApp or email the visitor, set the status (New, Contacted, Done,
Closed), keep notes, then Add as Pharmacy (its form starts filled in) and Generate License
(with the pharmacy and the plan asked for). Nobody is emailed about a new request.

They are people's contact details. They stay until an admin deletes them; the form tells
visitors to write to the contact address to have theirs deleted.

## Admin roles

| Role | Can |
|---|---|
| SUPER_ADMIN | Everything: tier configuration, the feature catalogue, creating admin users, switching them off, deleting those without a history and resetting passwords |
| ADMIN | Requests from the website, deleting them included; generate, edit and revoke licences; manage pharmacies; view and edit (non-admin) staff; audit log |
| SUPPORT | Dashboard, view licences and pharmacies, and answer the website's requests |
| VIEWER | Sign in and view the feature list only |

## Public licence API (used by the desktop app)

Base path `/api/public/license`, no authentication, rate limited.

| Endpoint | Purpose |
|---|---|
| `POST /verify` | `{ licenseKey, deviceId }` - is this key valid for this device; returns tier and features |
| `POST /activate` | `{ licenseKey, deviceId, deviceName, pharmacy }` - bind the key to a device |
| `POST /deactivate` | `{ licenseKey, deviceId }` - release a device activation |
| `GET /tiers` | Tier definitions (kept for older app versions) |
| `GET /plans` | `{ plans, features }`: each active plan with its limits (`-1` = unlimited) and every active feature switched on or off, plus the feature catalogue. The app's plan comparison (Settings > License) is built from it |

Request and response details: `server/src/controllers/licensePublic.controller.ts`.
Keys look like `XXXX-XXXX-XXXX-XXXX-XXXX`; the first character encodes the tier and the
last group is an HMAC checksum (`server/src/utils/licenseKey.ts`).

See [CLAUDE.md](CLAUDE.md) for conventions and known issues.

Proprietary software of Nesisoft.
