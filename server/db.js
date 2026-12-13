// Postgres access. Production: Neon via DATABASE_URL (plain `pg`, so we get real transactions and row locks).
// Tests: setDb() swaps in an in-memory Postgres (PGlite).
import pg from 'pg'
import { readFileSync } from 'node:fs'

pg.types.setTypeParser(1082, v => v)       // date -> 'YYYY-MM-DD' string
pg.types.setTypeParser(1700, v => parseFloat(v)) // numeric -> number

let adapter = null
let pool = null

function pgAdapter() {
  if (!process.env.DATABASE_URL) throw new HttpError(500, 'DATABASE_URL is not set')
  pool ||= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: { rejectUnauthorized: true } })
  return {
    query: async (text, params = []) => (await pool.query(text, params)).rows,
    tx: async fn => {
      const c = await pool.connect()
      try {
        await c.query('begin')
        const out = await fn(async (text, params = []) => (await c.query(text, params)).rows)
        await c.query('commit')
        return out
      } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
    },
  }
}

/** Test hook: adapter = { query(text, params), tx(fn(q)) }. */
export function setDb(a) { adapter = a; ready = null }
export const db = () => adapter || (adapter = pgAdapter())
export const query = (text, params) => db().query(text, params)
export const tx = fn => db().tx(fn)

export class HttpError extends Error {
  constructor(status, message, errors) { super(message); this.status = status; this.errors = errors }
}

let ready = null
export function ensureSchema() {
  if (process.env.SKIP_SCHEMA) return Promise.resolve()
  ready ||= (async () => {
    const sql = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8')
    for (const stmt of sql.split(/;\s*\n/).map(s => s.trim()).filter(s => s && !/^--[^\n]*$/.test(s))) await db().query(stmt)
  })().catch(e => { ready = null; throw e })
  return ready
}
