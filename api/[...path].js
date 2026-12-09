// Vercel Function: one catch-all so the whole API counts as a single function (Hobby plan allows 12).
import { handle } from '../server/app.js'
import { syncAll } from '../server/events.js'
import { ensureSchema } from '../server/db.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const url = new URL(req.url, 'http://x')
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/'

  // Vercel Cron (see vercel.json) calls this with "Authorization: Bearer $CRON_SECRET".
  if (path === '/cron') {
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ message: 'Unauthorized' })
    await ensureSchema()
    return res.status(200).json({ synced: await syncAll() })
  }

  const out = await handle({ method: req.method, path, headers: req.headers, query: Object.fromEntries(url.searchParams), body: req.body })
  res.status(out.status).json(out.body)
}
