# CLAUDE.md - Adurofie PMS admin platform (nesi-pharma-admin)

Licence and tenant administration for Adurofie PMS. Sister repo: `../nesi-pharma`
(the Electron desktop app, which calls this platform's public licence API). The shared
improvement roadmap lives in `../nesi-pharma/docs/ROADMAP.md`.

## Commands

```bash
npm run install:all        # root + server + client
npm run dev                # server (:5000, ts via tsx) + client (Vite :3300: landing /, admin /admin; proxies /api -> :5000)
npm run build              # tsc server + vite client
npm run db:deploy          # apply server/prisma/migrations to the database (what Render's build runs)
npm run db:migrate -- --name <what>   # after a schema change: writes the migration, against a LOCAL database
npm run db:seed            # server/prisma/seed.ts: tiers, feature categories, features, first SUPER_ADMIN
npm test                   # test:server (node:test + tsx, server/test) and test:client (Vitest, client/src/**/*.test.tsx): no database needed
npm run lint               # ESLint for the server and the website (eslint.config.js, the root's packages), 0 errors and 0 warnings
```

Server tests run against an in-memory Prisma stand-in (`server/test/helpers/fakePrisma.ts`)
and call the Express handlers directly (`helpers/http.ts`); they never touch a real
database. The website's tests show a page with `renderPage` (`client/src/test/render.tsx`) and
answer its requests with `fakeApi` (`client/src/test/fakeApi.ts`), below the site's own API
wrapper; a request without an answer fails.

CI (`.github/workflows/ci.yml`, GitHub Actions on Ubuntu) runs lint, both sides' tests and both
builds on every pull request and push to `main`. Merging redeploys the live site and server, so
merge only once it has passed.

## Layout

- `server/src/app.ts` - Express app (helmet, CORS split between admin and public routes,
  rate limits, morgan); `server/src/index.ts` listens (production runs this on Render).
  `/api/health`: the server runs (Render's check); `/api/health/ready`: its database answers
  too (the monitor's).
- `server/src/routes/*.routes.ts` -> `server/src/controllers/*.controller.ts`
  -> Prisma (`server/src/lib/prisma.ts`, schema in `server/prisma/schema.prisma`).
- Responses use `server/src/utils/apiResponse.ts`; errors go through
  `server/src/middleware/errorHandler.ts` (no stack traces in production).
- `client/src/pages/*Page.tsx`, layout in `client/src/layouts/DashboardLayout.tsx`,
  API wrapper `client/src/lib/api.ts`, auth state `client/src/contexts/AuthContext.tsx`.
- One site, two apps: `client/src/main.tsx` loads the landing page (`client/src/landing/`,
  settings in `site.ts`) at `/` and the admin (`client/src/AdminApp.tsx`, React Router
  `basename="/admin"`) under `/admin`. Admin routes stay relative (`/login`, `/licenses`);
  full-page URLs need `ADMIN_BASE` from `client/src/lib/config.ts`.
- The landing page's look (owner's decision 2026-12-24: like Sage's product pages, without the
  green): black, white and light grey with the desktop app's blue (`brand`, with `capsule`,
  `coal`, `shelf` and `label` in `client/tailwind.config.js`), Red Hat Display and Text, capsule
  buttons (`landing/buttons.ts`). The red and amber of the icon's capsule mark one thing in a
  drawing, never a button. The admin keeps Inter and its own colours. The
  app's screens on it are drawn in code with sample data (`landing/Screens.tsx`): no invented
  customers, quotes or numbers, and nothing the app doesn't do.

## Hosting

- https://adurofie.nesisoft.com is the Vercel project with Root Directory `client`
  (`client/vercel.json`). It rewrites `/api/*` to the Render server
  (`https://nesisoft-pharma-api.onrender.com`, the web service "adurofie", root directory
  `server`), with caching off. The site and the desktop app only ever use adurofie.nesisoft.com, so
  moving the server means changing that one rewrite. Installed desktop apps keep the
  address they were built with, so keep this domain stable: the earlier
  https://pharma.nesisoft.com was retired on 2026-11-29 (owner's decision), and desktop
  builds before 1.5.0, which still call it, can't reach the licence server until updated.
  The database is Supabase (session pooler URL, IPv4). There is no Redis.
- The live server's environment variables are set by hand in Render's dashboard; nothing in
  the repository sets them (README, Hosting). A PR that needs a new or changed one says so,
  and the owner sets it there and deploys. A default in `server/src/config/index.ts` reaches
  the live server only while the variable isn't set there.
- Render's build runs `npm run db:deploy` (`server/scripts/migrate.ts`) against production and then
  `prisma/seed-if-empty.ts` (seeds only a database without admin users).
- Search engines: `client/public/robots.txt` and `sitemap.xml`, the canonical link and the
  WebSite + SoftwareApplication JSON-LD in `client/index.html`, and `X-Robots-Tag: noindex` on
  `/admin` in `client/vercel.json` all name the landing page's one address;
  `client/src/seo.test.ts` fails when they disagree. Don't block `/admin` in robots.txt: the
  crawler would then never read its noindex. Keep prices out of the JSON-LD (Tier Configs data).
  The site is in Google through a Search Console Domain property for `nesisoft.com` (README, Hosting).

## Conventions

- Guard every admin route with `authenticate` plus a role helper from
  `server/src/middleware/auth.ts`: `requireSuperAdmin` (tiers, features, admin users),
  `requireAdmin` (licences, pharmacies, audit), `requireSupport` (dashboard/read).
- An admin user with a history (audit entries, licences they made) can't be deleted (409):
  they are switched off (Active, on the edit form), so the history keeps their name.
- Public licence endpoints (`/api/public/license/*`) are unauthenticated: keep inputs
  validated, responses minimal, and the public rate limiter on them.
- Feature keys and tier codes are consumed by the desktop app
  (`../nesi-pharma/src/config/features.js`). Renaming one is a breaking change for
  installed pharmacies.
- Which features a plan includes is data, edited on the Tier Configs page (tier features).
  Licence generation (which refuses a plan whose features can't be read, or that has none:
  `PLAN_UNAVAILABLE`), activation and the public `GET /api/public/license/plans` (the
  desktop's plan comparison, and its free plan: unlicensed PCs use the `BASIC` plan's
  features) all read it, and share `server/src/utils/tierLimits.ts` (an empty limit means
  unlimited and is sent as `-1`). Keep the `/plans` response backward compatible:
  installed apps read it. Activation also sends `tierCode`, which the app stores as the
  licence's plan.
- Feature categories (Features > Categories; model `FeatureCategory`, `/api/feature-categories`,
  rules in `server/src/utils/featureCategories.ts`, the client's list in
  `client/src/lib/featureCategories.ts`) are the one list the Features page's filter and form
  and Tier Configs use: never type a category list into a page. A feature keeps the category's
  key, checked on create and edit (`categoryProblem`). The key never changes: installed
  desktop apps group the plan comparison by it (with their own names for the built-in keys,
  `CATEGORIES` in `../nesi-pharma/src/services/plans.js`) and the landing page lists `support`
  features apart. A category that features use, archived ones included, can't be deleted.
  A database from before the list gets the built-in categories, and any other key a feature
  uses, the first time the list is read (`ensureFeatureCategories`).
- LAN (owner's decisions, 2026-12-03): the `multiPc` feature ("Multi-PC (LAN)", Professional
  and Enterprise) lets other PCs in a pharmacy connect to its main PC, and the plan's
  `maxPcs` limit (Tier Configs "Max PCs (LAN)") caps how many PCs, the main PC included.
  It is not `maxActivations`, which counts licence activations: the PCs that connect don't
  activate the licence. `maxPcs` is counted by each main PC, so for each branch. The landing
  page lists `multiPc`, which the desktop app has since 1.7.0
  (`APP_FEATURE_KEYS` in `client/src/landing/site.ts`); `cloudSync` waits for the cloud.
- Activations (`server/src/utils/activations.ts`): a licence's `maxActivations` is one main PC for
  each branch. A licence keeps its own number, copied from the plan when it is made (a plan's
  empty limit is `-1` on the licence: unlimited) and changed on its page (Change). Compare it only
  with `activationsUsedUp`: a plain `>=` would refuse every PC of an unlimited licence.
- The landing page's prices (owner's decision 2026-12-24, `landing/PlansSection.tsx`): a month's
  price, rounded up, always with what is really paid under it ("Paid yearly, GHS 999");
  `PRICE_ON_REQUEST` in `landing/site.ts` lists the plans that say "Let's talk" instead. The
  numbers come from the Tier Configs page. `/plans` still answers every price: installed apps
  order the plans by it.
- The website's forms (`landing/RequestDialog.tsx` -> `POST /api/public/requests` ->
  `WebsiteRequest`, rules in `server/src/utils/websiteRequests.ts`, the names both sides of the
  site show in `client/src/lib/websiteRequests.ts`): the download button is shown only after a
  form was sent (or in a browser that sent one before), never as a link on the page. The
  installer itself stays public on GitHub, so this is a lead form, not a lock. The answer to a
  visitor is only "received"; `sendId` makes sending again safe, and a filled-in hidden box
  (`website`) is answered the same, kept and marked `possibleSpam` (owner's decision 2026-12-24:
  a password manager can fill it in too, so never drop a form because of it). The details never go into the log or the audit
  trail. Requests are for `requireSupport` and above (viewers see neither the page nor the
  count), deleting for admins.
- A list reads `page`, `limit` and `days` with `server/src/utils/queryNumbers.ts` (at most 100
  rows, 366 days), never `parseInt(req.query...)`.
- Licence checks (`LicenseVerification`, a row for every check) are kept for a year:
  `server/src/utils/checkHistory.ts` removes older ones at the start and daily.
- Branch names describe the change: `feat/...`, `fix/...`, `chore/...`, `docs/...`.

## Working agreements (the owner's rules - follow them on every machine)

- Every change goes through a pull request from a descriptive branch; never commit to
  `main` directly.
- **Ask the owner before merging any PR and before deleting any branch or worktree.**
  Merge with merge commits (`gh pr merge --merge`). Stacked PRs: merge them all first,
  re-pointing each to `main`, and delete branches last. Deleting a base branch closes the
  PRs stacked on it.
- Commits are authored as `Anlimah <y.m.ratty7@gmail.com>`.
- Merging to `main` redeploys production (Vercel and Render) and applies schema changes to
  the production database (`npm run db:deploy` in the Render build): call out deploy-impacting
  changes, such as schema changes or new required environment variables, before asking
  to merge.
- New PC setup (Node 22, GitHub CLI, cloning both repos side by side): see
  `../nesi-pharma/README.md`.

## Gotchas

- Production refuses to start without `JWT_SECRET` and `JWT_REFRESH_SECRET`
  (`server/src/config/index.ts`).
- Never rotate `LICENSE_SECRET_KEY` casually: activation recomputes the key checksum with
  it, so every previously issued key would fail validation.
- Every schema change needs its migration, committed (README, Changing the database): CI runs
  them on an empty PostgreSQL and compares with the schema. The version before serves while a
  migration runs, so add first and remove in a later release. Never `prisma db push` on the
  live database, never edit an applied migration.
- Admin JWTs live in `localStorage`: an access token (15 minutes, `JWT_EXPIRES_IN`) and a
  refresh token (30 days). Both carry the admin's `tokenVersion` (`AdminUser`), checked on
  every request and refresh; raising it ends all of that admin's sign-ins. Sign-out, a
  password change (which answers new tokens for the one who made it), Reset Password and
  switching an account off raise it: a new way to change a password must too.
- Wrong passwords (`server/src/utils/signInLockout.ts`) are counted on the admin's row, not
  per address, and BEFORE the password is checked, under the row's lock, so tries sent
  together can't pass the lock. Anything new that checks an admin's password calls
  `countPasswordAttempt` first and writes `CLEAR_LOCKOUT` once it is right.
- Never run `npm run db:seed` on a database in use: it puts back deleted tiers and the
  built-in features' names, descriptions and categories. It creates only the tiers that are
  missing and leaves the others, with their features, alone: prices, limits and features are
  the Tier Configs page's, so never add code that writes them from a typed-in list. In
  production it refuses to run without `ADMIN_EMAIL` and `ADMIN_PASSWORD` (the defaults are
  public).
- The server refuses compressed request bodies (`inflate: false` in `server/src/app.ts`, 415):
  nothing that calls it sends one. Keep it on any body parser added.
- Keep packages current: run `npm audit --omit=dev` in `server` and `client` before opening a PR.
- `TRUST_PROXY` (hops in front of the server) decides `req.ip` for the rate limiters and
  audit logs: Vercel, Cloudflare and Render's own. Check it with `GET /api/health` through
  the site, which returns `ip`: the lowest number that shows your own address. Per address
  in 15 minutes: 1000 requests (`RATE_LIMIT_MAX_REQUESTS`) and 20 failed sign-ins (`RATE_LIMIT_MAX_FAILED_SIGN_INS`).
- The landing page's plans list only features in `APP_FEATURE_KEYS`
  (`client/src/landing/site.ts`), a copy of the desktop app's list: update both together.
- Render's free plan sleeps after 15 minutes idle and takes about a minute to wake; the
  landing page and the desktop app wait for it (Vercel's proxy allows 120 s).
- Public licence errors (`server/src/utils/licenseErrors.ts`) are `{ success, error, code }`.
  Installed desktop apps match some `error` texts exactly (`License has been revoked`,
  `... suspended`, `License has expired`, `Pharmacy account is not active`) and treat any
  5xx as "server unreachable": never reword an existing text, add a new `code` instead.
- Licence term: only the first activation sets `expiresAt` (now + `durationDays`); later
  activations keep it. Extending is the admin's Renew (`POST /licenses/:id/renew`,
  `server/src/utils/licenseRenewal.ts`): from the later of today and the current expiry,
  expired becomes active, suspended stays suspended, revoked is refused, an earlier date
  needs `allowShorten`. Status changes go through Renew, Suspend, Lift suspension and
  Revoke, not `PUT /licenses/:id`.
- Activations, deactivations and admin licence actions lock the licence row
  (`lockLicence`, `SELECT ... FOR UPDATE`) inside a transaction, so seats can't be
  over-used. Verify and activate answer 500 (`PLAN_UNAVAILABLE`) rather than "valid" with
  no features when the plan can't be read.
- Signed licences (`server/src/utils/licenceToken.ts`): desktop 1.4.0+ trust only what
  this server signed with `LICENSE_SIGNING_KEY` (Ed25519, made by
  `cd server && npm run licence:keygen -- <file outside the repos>`; the desktop has the
  public key in `backend/src/constants/licencePublicKeys.js`). Never change or lose the key
  once 1.4.0 apps are out: they trust only the public key built into them. A set but
  unreadable key stops the server at start; an unset one only warns, and then 1.4.0 apps
  stay on the free plan.
  - Activation and verify (when the request sends `tokenVersion: 1`, 1.4.0+) answer
    `token`: the licence, its activation and device id, the plan's features and limits,
    and a 60-day lease (`until`). The app must verify again before it ends, so a revoked
    licence's paid features stop at the latest 60 days later even if its database is edited.
  - Verify with `tokenVersion` refuses an activation recorded for another device id
    (`ACTIVATION_OTHER_DEVICE`): a copy of a pharmacy's data on another PC must be
    activated there. An activation without a device id takes the first one that asks.
  - `GET /plans` adds `freePlanToken`, the BASIC plan signed: the app's free plan.
- The cloud (phase 5 step 2, owner's decisions 2026-12-10; `server/src/utils/cloudCommands.ts`,
  `controllers/cloud.controller.ts`): this server, never the browser, sends the cloud
  (nesi-pharma's `/api/v1/admin`) signed commands to list its pharmacies and PCs, make
  invites, and suspend or allow a pharmacy there. The Cloud page and each pharmacy's Cloud
  section read it live: the cloud's directory is the only record, nothing is copied here.
  - Its own Ed25519 key pair, never the licence key: `cd server && npm run cloud:keygen --
    <file outside the repos>`. `CLOUD_COMMAND_KEY` (the private key) and `CLOUD_URL`
    (https, no path) go here; the public key goes in the cloud's `ADMIN_COMMAND_PUBLIC_KEYS`.
    Both optional: unset, the pages say no cloud is set up; set but unusable stops the
    server at start.
  - Each command names the admin and is signed for its method, path and body; the cloud
    refuses one more than 5 minutes from its clock, or seen before, and logs them all
    (`npm run cloud:pharmacy -- commands` there). Changes are in the audit log here too.
  - The cloud's 401, 403 and 503 reach the browser as 502 `CLOUD_REFUSED`: a 401 would
    sign the admin out (`client/src/lib/api.ts`).
  - An invite is for one of the pharmacy's licences whose plan has `cloudSync`; the cloud
    lets only that licence's main PC join with it, and one cloud pharmacy per pharmacy here.
    The code is shown once and never kept or logged here.
  - Suspending a pharmacy here doesn't touch the cloud: "Suspend on the Cloud" is its own
    action. Adding a pharmacy from a backup and updating the databases stay on the cloud's
    command line.
  - Freeing a PC (phase 5 step 3, Admins, `POST /api/cloud/pharmacies/:code/pcs/:id/free`,
    audit REVOKE `CloudPc`): any PC, the main PC too. Its token stops working at once and its
    branches have no PC (a new PC is set up from the cloud's Settings > Branches). Each PC
    shows its state (`pcState` in `client/src/lib/cloud.ts`): syncing, stopped and why (a
    PC stopped because its data was restored says so hourly), freed by whom, or replaced by a
    new join. The cloud of nesi-pharma's PR for freeing must be deployed before this page's
    Free button works (an older cloud answers 404).
