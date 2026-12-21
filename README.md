# SSVC: Shrimp Spikers Volleyball Club

Membership and events app for the club. One **Cloudflare Worker** (live at https://ssvc.kodifydigital.com): a React site plus the API, **Neon** (Postgres) for data and **Clerk** for sign-in.

- Members sign up (Clerk), fill the 3-step club form, and pay later or now: scan the bank QR, send the receipt on WhatsApp, tap "I have paid". An admin approves.
- One yearly membership. Price is RM50 by default and the admin can change it. The 12 months start from the payment date.
- Admin console: members, payment settings (price, QR, bank details, two WhatsApp links), events.
- Events: capacity and fee, all members notified (in-app bell). Members join or not, and pay by 5PM the day before (Malaysia time). Unpaid places go back to the waiting list, behind everyone already waiting. Unpaid members cannot see events.

The earlier Laravel version is kept in git at the tag `laravel-final`.

## Layout

```
src/            React app (Vite, Tailwind v4, framer-motion)
worker/index.js   Cloudflare Worker entry: the API behind /api, the built site as static assets, cron handler
wrangler.jsonc    Worker config: custom domain, Hyperdrive (Neon), daily crons
public/_headers   security headers for the site
server/         routes (app.js), event rules (events.js), Clerk auth (auth.js), Neon access (db.js)
sql/schema.sql  tables (the API also creates them on first request)
tests/          API tests on an in-memory Postgres: npm test
```

## Environment variables

See `.env.example`. Secrets live on the Worker (`npx wrangler secret put NAME`, see Deploy below). For local work use `.env.local` (the build reads `VITE_CLERK_PUBLISHABLE_KEY`) and `.dev.vars` (what `wrangler dev` gives the Worker).

| Name | Where from |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk > API keys (publishable key) |
| `CLERK_SECRET_KEY` | Clerk > API keys (secret key) |
| `DATABASE_URL` | Neon > Connection details (pooled connection string) |
| `ADMIN_EMAILS` | Comma separated emails of the **super admins**. They log in at `/admin/login` and can add or remove other admins from the Admins page. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push keys (`npx web-push generate-vapid-keys`) |

## Deploy (Cloudflare Workers, current)

The site runs on Cloudflare Workers (free plan), with **Neon** through Hyperdrive and **Clerk** for sign-in. `npx wrangler login` once, then:

```
npm install
VITE_CLERK_PUBLISHABLE_KEY=pk_live_... npm run build
npx wrangler deploy
```

**Always set `VITE_CLERK_PUBLISHABLE_KEY` to the live `pk_live_...` key when building.** The key is baked into the built site. Without it the build uses the test key from `.env.local`, and sign-in breaks on the live domain. (PowerShell: `$env:VITE_CLERK_PUBLISHABLE_KEY="pk_live_..."; npm run build`.)

- **Secrets** (set once with `npx wrangler secret put NAME`, never in git): `CLERK_SECRET_KEY` (the `sk_live_...` key, Clerk > API keys, the `cloudflare-production` key), `DATABASE_URL`, `ADMIN_EMAILS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. The Worker connects to Neon through the Hyperdrive binding in `wrangler.jsonc`.
- **Domain**: `ssvc.kodifydigital.com` is a Workers custom domain (the zone is on the same Cloudflare account). The Clerk records under `*.ssvc.kodifydigital.com` must stay.
- **Crons**: `0 5` and `0 10` UTC (in `wrangler.jsonc`) apply payment deadlines.
- **Pushing to GitHub does not deploy**. Run `npx wrangler deploy` after each change.
- `workers.dev` is turned off on purpose.

## First-time setup

1. **Neon**: create a project, copy the connection string (also create a Hyperdrive config for it and put its id in `wrangler.jsonc`).
2. **Clerk**: create an application (email + password sign-in), copy both keys. Under Domains, add your production domain.
3. Set the secrets and deploy (see above).
4. Open the site, go to `/admin/login`, create an account (Join now) with an email listed in `ADMIN_EMAILS`, then log in there, then set the price, QR and WhatsApp links in the admin console.

The tables are created automatically on the first request.

## Local development

```
npm install
npm test            # API tests, no database needed
npm run build
npx wrangler dev    # Worker + site on one port, uses .dev.vars
```

`npm run dev` runs the site only (the API calls need `wrangler dev`).

## Notes

- Notifications are in-app only for now (no email sending).
- The payment QR is stored in the database (max 2 MB), because a Worker has no writable disk.
- The cron runs twice a day, so deadlines are also applied whenever anyone opens the events pages.
