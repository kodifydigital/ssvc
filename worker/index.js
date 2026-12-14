// Cloudflare Worker entry: the same API (server/app.js) behind the same /api paths, plus the built site as static assets.
// Test branch only. The live site still runs on Vercel.
import pg from 'pg'
import { AsyncLocalStorage } from 'node:async_hooks'
import { handle } from '../server/app.js'
import { syncAll } from '../server/events.js'
import { setDb } from '../server/db.js'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

// A Worker may not reuse a database connection that was opened during another request, so the shared pool of the Vercel
// version is replaced by one connection per request (opened on first use, closed after the response is sent).
const als = new AsyncLocalStorage()
let hyperdrive = null // the Hyperdrive binding, set per request below
const newClient = () => new pg.Client(hyperdrive ? { connectionString: hyperdrive.connectionString } : { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: true } })
const requestClient = async () => {
  const s = als.getStore()
  if (!s) throw new Error('No request context')
  if (!s.client) { s.client = newClient(); await s.client.connect() }
  return s.client
}
setDb({
  query: async (text, params = []) => (await (await requestClient()).query(text, params)).rows,
  tx: async fn => {
    const c = newClient()
    await c.connect()
    try {
      await c.query('begin')
      const out = await fn(async (text, params = []) => (await c.query(text, params)).rows)
      await c.query('commit')
      return out
    } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { await c.end().catch(() => {}) }
  },
})

export default {
  async fetch(request, env, ctx) {
    hyperdrive = env.HYPERDRIVE || null
    const store = { client: null }
    try {
      return await als.run(store, () => serve(request))
    } finally {
      if (store.client) ctx.waitUntil(store.client.end().catch(() => {}))
    }
  },

  // Cron Trigger (see wrangler.jsonc). The Vercel version calls /api/cron with a secret instead.
  async scheduled(_event, env, ctx) {
    hyperdrive = env.HYPERDRIVE || null
    const store = { client: null }
    ctx.waitUntil(als.run(store, async () => {
      try { await syncAll() } finally { await store.client?.end().catch(() => {}) }
    }))
  },
}

async function serve(request) {
  const url = new URL(request.url)
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/'

  // Same shape as Vercel's req object, so server/app.js is unchanged.
  const headers = Object.fromEntries(request.headers)
  headers['x-forwarded-for'] ||= request.headers.get('cf-connecting-ip') || ''

  let body
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const text = await request.text()
    try { body = text ? JSON.parse(text) : undefined } catch { return json(400, { message: 'Invalid JSON.' }) }
  }

  const t0 = Date.now()
  const out = await handle({ method: request.method, path, headers, query: Object.fromEntries(url.searchParams), body })
  const res = json(out.status, out.body)
  res.headers.set('server-timing', `app;dur=${Date.now() - t0}`)
  return res
}
