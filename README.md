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
api/[...path].js  the old Vercel Function (kept for reference)
server/         routes (app.js), event rules (events.js), Clerk auth (auth.js), Neon access (db.js)
sql/schema.sql  tables (the API also creates them on first request)
tests/          API tests on an in-memory Postgres: npm test
vercel.json     the old Vercel config (not used now)
```

## Environment variables

See `.env.example`. Set these in Vercel (Project Settings > Environment Variables) and in `.env.local` for local work.

| Name | Where from |
| --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk > API keys (publishable key) |
| `CLERK_SECRET_KEY` | Clerk > API keys (secret key) |
| `DATABASE_URL` | Neon > Connection details (pooled connection string) |
| `ADMIN_EMAILS` | Comma separated emails of the **super admins**. They log in at `/admin/login` and can add or remove other admins from the Admins page. |
| `CRON_SECRET` | Any long random string |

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

## Deploy (old: Vercel + Neon + Clerk)

1. **Neon**: create a project, copy the connection string.
2. **Clerk**: create an application (email + password sign-in), copy both keys. Under Domains, add your production domain when you have one.
3. **Vercel**: import the GitHub repo `kodifydigital/ssvc` (framework Vite is detected), add the five variables above, deploy.
4. Open the site, go to `/admin/login`, create an account (Join now) with an email listed in `ADMIN_EMAILS`, then log in there, then set the price, QR and WhatsApp links in the admin console.

The tables are created automatically on the first request.

## Local development

```
npm install
npm test            # API tests, no database needed
npm i -g vercel
vercel dev          # site + API on one port, uses .env.local
```

`npm run dev` runs the site only (the API calls need `vercel dev`).

## Notes

- Notifications are in-app only for now (no email sending).
- The payment QR is stored in the database (max 2 MB), because Vercel functions have no writable disk.
- Vercel Hobby crons run once a day, so deadlines are also applied whenever anyone opens the events pages.
