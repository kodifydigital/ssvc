// Web Push: notifications that reach a member's device even when the site is closed or they are logged out.
import * as webpush from 'web-push'
import { AsyncLocalStorage } from 'node:async_hooks'
import { query } from './db.js'

let ready = null
function configure() {
  if (ready !== null) return ready
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env
  ready = !!(pub && priv)
  if (ready) webpush.setVapidDetails(subject || 'mailto:admin@ssvc.kodifydigital.com', pub, priv)
  return ready
}

export const publicKey = () => (configure() ? process.env.VAPID_PUBLIC_KEY : null)

/** Sends a notification to every device of the given members (all members when userIds is null). Dead subscriptions are removed. */
async function send(userIds, { title, body, url = '/events' }) {
  if (!configure()) return { sent: 0, removed: 0 }
  const subs = userIds === null
    ? await query(`select s.id, s.endpoint, s.p256dh, s.auth from push_subscriptions s join users u on u.id = s.user_id where u.role = 'member'`)
    : await query('select id, endpoint, p256dh, auth from push_subscriptions where user_id = any($1::int[])', [userIds])
  const payload = JSON.stringify({ title, body: body.length > 160 ? body.slice(0, 157) + '...' : body, url })
  let sent = 0
  const dead = []
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, timeout: 8000 })
      sent++
    } catch (e) {
      if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id)
    }
  }))
  if (dead.length) await query('delete from push_subscriptions where id = any($1::bigint[])', [dead])
  return { sent, removed: dead.length }
}

export const pushToMembers = payload => send(null, payload)
export const pushToUsers = (userIds, payload) => send(userIds, payload)
export const pushToUser = (userId, payload) => send([userId], payload)

// Pushes queued while a database transaction runs. They are sent only after it commits, and dropped if it fails.
const als = new AsyncLocalStorage()
export const queuePush = (userId, payload) => als.getStore()?.push([userId, payload])
export async function withOutbox(fn) {
  const box = []
  const result = await als.run(box, fn)
  await Promise.all(box.map(([id, p]) => pushToUser(id, p).catch(() => undefined)))
  return result
}
