// API tests against an in-memory Postgres (PGlite). Run: npm test
import { test, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { setDb, query } from '../server/db.js'
import { setIdentityResolver } from '../server/auth.js'
import { handle } from '../server/app.js'

process.env.ADMIN_EMAILS = 'admin@ssvc.test'
let lite, as = 'admin'
const IDS = {
  admin: { clerkId: 'c_admin', email: 'admin@ssvc.test', name: 'Admin' },
  ann: { clerkId: 'c_ann', email: 'ann@x.test', name: 'Ann' },
  bob: { clerkId: 'c_bob', email: 'bob@x.test', name: 'Bob' },
  cat: { clerkId: 'c_cat', email: 'cat@x.test', name: 'Cat' },
}
const api = async (method, path, body, who = as) => {
  as = who
  const [p, qs] = path.split('?')
  return handle({ method, path: p, headers: {}, query: Object.fromEntries(new URLSearchParams(qs || '')), body })
}

before(async () => {
  lite = new PGlite()
  const opt = { parsers: { 1082: v => v, 1700: v => parseFloat(v) } }
  setDb({
    query: async (t, p = []) => (await lite.query(t, p, opt)).rows,
    tx: fn => lite.transaction(t => fn(async (text, p = []) => (await t.query(text, p, opt)).rows)),
  })
  setIdentityResolver(async () => IDS[as] || null)
})
beforeEach(async () => {
  await handle({ method: 'GET', path: '/payment-settings' }) // ensures schema
  await lite.exec('truncate users, payments, settings, events, event_registrations, notifications, admin_log, ledger, announcements, admins, rate_limits restart identity cascade; alter sequence member_no_seq restart with 1')
})

// Valid Malaysian IC for a man born 5 May 1995 in Selangor (12): last digit odd = male.
const ic = n => `95050512${String(n).padStart(3, '0')}1`
const nm = n => `MEMBER ${String.fromCharCode(64 + n)}${String.fromCharCode(64 + n)}X`
const profile = (n, extra = {}) => ({
  name: nm(n), ic_number: ic(n), has_played: true, positions: ['Setter'], played_tournament: false,
  other_club_experience: 'none', join_reason: 'fun', ready_training: true, ready_tournament: true, agreed_rules: true, consent: true,
  phone: '012-3456789', gender: 'Male', birthday: '1995-05-05', ...extra,
})
async function signUp(who, n) {
  const r = await api('POST', '/register', profile(n), who)
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body.user
}
async function activate(who, n) {
  const u = await signUp(who, n)
  await api('POST', '/payments', undefined, who)
  const r = await api('POST', `/admin/members/${u.id}/approve`, undefined, 'admin')
  assert.equal(r.body.user.status, 'active')
  return u
}
const future = (days, hour = 19) => { // club-time string 'YYYY-MM-DDTHH:00', `days` from now
  const d = new Date(Date.now() + 8 * 3600e3 + days * 86400e3)
  return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00`
}
async function newEvent(over = {}) {
  const r = await api('POST', '/admin/events', { title: 'Friendly', description: '', venue: 'Hall', starts_at: future(5), capacity: 2, fee: 10, ...over }, 'admin')
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return r.body
}

test('unauthenticated and unregistered users', async () => {
  as = null
  assert.equal((await api('GET', '/me', undefined, null)).status, 401)
  const r = await api('GET', '/me', undefined, 'ann')
  assert.equal(r.body.user, null)
  assert.equal((await api('GET', '/events', undefined, 'ann')).status, 403)
})

test('admin row is created automatically for ADMIN_EMAILS only', async () => {
  const r = await api('GET', '/me', undefined, 'admin')
  assert.equal(r.body.user.role, 'admin')
  assert.equal((await api('GET', '/admin/stats', undefined, 'admin')).status, 200)
  await signUp('ann', 1)
  assert.equal((await api('GET', '/admin/stats', undefined, 'ann')).status, 403)
})

test('registration validates and rejects duplicate IC', async () => {
  const bad = await api('POST', '/register', { ...profile(1), ic_number: '123', positions: [] }, 'ann')
  assert.equal(bad.status, 422)
  assert.ok(bad.body.errors.ic_number && bad.body.errors.positions)
  const u = await signUp('ann', 1)
  assert.equal(u.name, nm(1))
  assert.equal(u.status, 'pending_payment')
  const dup = await api('POST', '/register', profile(1), 'bob')
  assert.equal(dup.status, 422)
  assert.match(dup.body.message, /IC/)
  assert.equal((await api('POST', '/register', profile(2), 'ann')).status, 422) // already registered
})

test('pay later, send receipt, admin approves: 12 months from payment date; price editable', async () => {
  const u = await signUp('ann', 1)
  assert.equal((await api('GET', '/payment-settings')).body.price, 50)
  assert.equal((await api('POST', '/admin/settings', { price: 65, whatsapp_1_label: 'Treasurer', whatsapp_1_url: 'https://wa.me/60123' }, 'admin')).body.price, 65)
  assert.equal((await api('POST', '/admin/settings', { whatsapp_2_url: 'https://evil.example/x' }, 'admin')).status, 422)
  assert.equal((await api('POST', '/admin/settings', { price: 65 }, 'ann')).status, 403)
  const pay = await api('POST', '/payments', undefined, 'ann')
  assert.equal(pay.body.user.status, 'awaiting_approval')
  assert.equal((await api('POST', '/payments', undefined, 'ann')).status, 422)
  assert.equal((await api('GET', '/admin/stats', undefined, 'admin')).body.needs_review, 1)
  const ok = await api('POST', `/admin/members/${u.id}/approve`, undefined, 'admin')
  assert.equal(ok.body.user.status, 'active')
  const s = ok.body.user.membership_starts_at, e = ok.body.user.membership_ends_at
  assert.equal(Number(e.slice(0, 4)) - Number(s.slice(0, 4)), 1)
  assert.equal(e.slice(5), s.slice(5))
  const st = (await api('GET', '/admin/stats', undefined, 'admin')).body
  assert.equal(st.revenue, 65); assert.equal(st.active, 1)
  assert.equal((await api('GET', '/admin/members?status=active', undefined, 'admin')).body.data.length, 1)
  assert.equal((await api('GET', '/admin/members?q=nobody', undefined, 'admin')).body.data.length, 0)
})

test('QR upload and remove', async () => {
  const qr = 'data:image/png;base64,iVBORw0KGgo='
  assert.equal((await api('POST', '/admin/settings', { qr }, 'admin')).body.qr_url, qr)
  assert.equal((await api('POST', '/admin/settings', { qr: 'data:text/html;base64,AAAA' }, 'admin')).status, 422)
  assert.equal((await api('POST', '/admin/settings', { remove_qr: true }, 'admin')).body.qr_url, null)
})

test('unpaid members cannot see or join events', async () => {
  await signUp('ann', 1)
  const e = await newEvent()
  assert.equal((await api('GET', '/events', undefined, 'ann')).status, 403)
  assert.equal((await api('POST', `/events/${e.id}/join`, undefined, 'ann')).status, 422)
})

test('event creation: deadline is 5PM the day before, too-soon is rejected, members are notified', async () => {
  await activate('ann', 1)
  const e = await newEvent({ starts_at: future(5, 19) })
  const dl = new Date(new Date(e.payment_deadline).getTime() + 8 * 3600e3)
  assert.equal(dl.getUTCHours(), 17)
  const soon = await api('POST', '/admin/events', { title: 'x', venue: 'y', starts_at: future(0, 23), capacity: 5, fee: 5 }, 'admin')
  assert.equal(soon.status, 422)
  const n = (await api('GET', '/notifications', undefined, 'ann')).body
  assert.equal(n.unread, 2); assert.match(n.items[0].title, /New event/) // plus 'Membership approved'
  await api('POST', '/notifications/read', undefined, 'ann')
  assert.equal((await api('GET', '/notifications', undefined, 'ann')).body.unread, 0)
})

test('join, waiting list, pay, approve, leave promotes next', async () => {
  const [a, b, c] = [await activate('ann', 1), await activate('bob', 2), await activate('cat', 3)]
  const e = await newEvent({ capacity: 2 })
  const ja = await api('POST', `/events/${e.id}/join`, undefined, 'ann')
  assert.equal(ja.body.my.status, 'reserved')
  assert.equal((await api('POST', `/events/${e.id}/join`, undefined, 'ann')).status, 422)
  assert.equal((await api('POST', `/events/${e.id}/join`, undefined, 'bob')).body.my.status, 'reserved')
  const jc = await api('POST', `/events/${e.id}/join`, undefined, 'cat')
  assert.equal(jc.body.my.status, 'waitlisted'); assert.equal(jc.body.my.waitlist_position, 1)
  assert.equal((await api('POST', `/events/${e.id}/pay`, undefined, 'cat')).status, 422) // waitlisted can't pay

  assert.equal((await api('POST', `/events/${e.id}/pay`, undefined, 'ann')).body.my.status, 'payment_submitted')
  const regs = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  assert.equal(regs[0].status, 'payment_submitted'); assert.equal(regs[0].member.name, a.name)
  assert.equal((await api('POST', `/admin/registrations/${regs[0].id}/approve`, undefined, 'admin')).body.status, 'confirmed')

  // Ann withdraws after paying: refund flagged, Cat gets the place and is told
  const left = await api('POST', `/events/${e.id}/leave`, undefined, 'ann')
  assert.equal(left.body.my.status, 'cancelled'); assert.equal(left.body.my.refund_needed, true)
  assert.equal((await api('GET', '/events', undefined, 'cat')).body[0].my.status, 'reserved')
  assert.ok((await api('GET', '/notifications', undefined, 'cat')).body.items.some(i => i.kind === 'spot_open'))
  assert.equal((await api('POST', `/events/${e.id}/join`, undefined, 'ann')).status, 422) // refund pending
  void b; void c
})

test('missed deadline: lapsed payer goes behind everyone waiting', async () => {
  await activate('ann', 1); await activate('bob', 2); await activate('cat', 3)
  const e = await newEvent({ capacity: 1 })
  await api('POST', `/events/${e.id}/join`, undefined, 'ann')          // reserved
  await api('POST', `/events/${e.id}/join`, undefined, 'bob')          // waiting #1
  await lite.exec(`update event_registrations set pay_by = now() - interval '1 minute' where status='reserved'`)
  const evs = (await api('GET', '/events', undefined, 'bob')).body
  assert.equal(evs[0].my.status, 'reserved')                           // Bob promoted
  const ann = (await api('GET', '/events', undefined, 'ann')).body[0].my
  assert.equal(ann.status, 'waitlisted')
  await api('POST', `/events/${e.id}/join`, undefined, 'cat')          // newcomer waits
  const regs = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  const wl = regs.filter(r => r.status === 'waitlisted').map(r => r.member.name)
  assert.deepEqual(wl, [nm(3), nm(1)])                       // Cat ahead of lapsed Ann
  assert.ok((await api('GET', '/notifications', undefined, 'ann')).body.items.some(i => i.kind === 'moved_to_waitlist'))
})

test('reject payment gives another chance; admin remove; raising capacity fills list; cancel event', async () => {
  await activate('ann', 1); await activate('bob', 2)
  const e = await newEvent({ capacity: 1 })
  await api('POST', `/events/${e.id}/join`, undefined, 'ann')
  await api('POST', `/events/${e.id}/join`, undefined, 'bob')
  await api('POST', `/events/${e.id}/pay`, undefined, 'ann')
  const [r1] = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  const rej = await api('POST', `/admin/registrations/${r1.id}/reject`, { note: 'wrong amount' }, 'admin')
  assert.equal(rej.body.status, 'reserved'); assert.equal(rej.body.note, 'wrong amount')
  const up = await api('PUT', `/admin/events/${e.id}`, { capacity: 2 }, 'admin')
  assert.equal(up.body.holding, 2)
  assert.equal((await api('PUT', `/admin/events/${e.id}`, { fee: 99 }, 'admin')).status, 422) // sign-ups exist
  assert.equal((await api('PUT', `/admin/events/${e.id}`, { capacity: 1 }, 'admin')).status, 422)
  const rm = await api('POST', `/admin/registrations/${r1.id}/remove`, undefined, 'admin')
  assert.equal(rm.body.status, 'cancelled')
  const can = await api('POST', `/admin/events/${e.id}/cancel`, undefined, 'admin')
  assert.equal(can.body.status, 'cancelled')
  assert.equal((await api('GET', '/events', undefined, 'bob')).body.length, 0)
})

test('free events confirm immediately; lapsed membership cannot join; expired shows as expired', async () => {
  await activate('ann', 1)
  const e = await newEvent({ fee: 0 })
  assert.equal((await api('POST', `/events/${e.id}/join`, undefined, 'ann')).body.my.status, 'confirmed')
  await lite.exec(`update users set membership_ends_at = current_date - 1 where email='ann@x.test'`)
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.status, 'expired')
  assert.equal((await api('GET', '/events', undefined, 'ann')).status, 403)
  assert.equal((await api('POST', '/payments', undefined, 'ann')).status, 201) // can renew
})

test('unknown routes', async () => {
  assert.equal((await api('GET', '/nope')).status, 404)
  assert.equal((await api('DELETE', '/events')).status, 405)
})

test('registration rejects rubbish: IC, name, phone, birthday, free text', async () => {
  const bad = async (over, field, re) => {
    const r = await api('POST', '/register', { ...profile(1), ...over }, 'ann')
    assert.equal(r.status, 422, JSON.stringify(over))
    assert.ok(r.body.errors[field], 'expected error on ' + field + ': ' + JSON.stringify(r.body))
    if (re) assert.match(r.body.errors[field][0], re)
  }
  await bad({ ic_number: '950231123451' }, 'ic_number', /real date/)          // 31 Feb
  await bad({ ic_number: '951305123451' }, 'ic_number', /real date/)          // month 13
  await bad({ ic_number: '950505001231' }, 'ic_number', /place of birth/)     // place code 00
  await bad({ ic_number: '111111111111' }, 'ic_number')                       // all the same digit
  await bad({ ic_number: '960505121231' }, 'ic_number', /different/)          // IC year does not match birthday
  await bad({ ic_number: '950505121232' }, 'ic_number', /female/)             // last digit even but Male chosen
  await bad({ name: 'AAAA AAAA' }, 'name')
  await bad({ name: 'ALI' }, 'name', /full name/)
  await bad({ name: 'ALI 123' }, 'name', /letters/)
  await bad({ phone: '12345' }, 'phone')
  await bad({ phone: '0312345678' }, 'phone')                                 // landline, not a mobile
  await bad({ phone: '011111111111' }, 'phone')                               // too long / repeated
  await bad({ birthday: '2030-01-01' }, 'birthday')
  await bad({ join_reason: '...' }, 'join_reason')
  await bad({ other_club_experience: 'aaaaaa' }, 'other_club_experience')
  await bad({ join_reason: 'x'.repeat(501) }, 'join_reason')
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user, null)   // nothing was created
})

test('registration accepts real values and normalises the phone number', async () => {
  const r = await api('POST', '/register', { ...profile(1), ic_number: '950505-12-3451', phone: '+60 12-345 6789', name: '  ali bin  abu ' }, 'ann')
  assert.equal(r.status, 201, JSON.stringify(r.body))
  assert.equal(r.body.user.phone, '0123456789')
  assert.equal(r.body.user.name, 'ALI BIN ABU')
  assert.equal(r.body.user.ic_number, '950505123451')
})

test('push subscriptions: stored per device, validated, and event creation works with or without VAPID keys', async () => {
  await signUp('ann', 7)
  assert.equal((await api('POST', '/push/subscribe', { subscription: { endpoint: 'http://insecure', keys: {} } }, 'ann')).status, 422)
  const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } }
  assert.equal((await api('POST', '/push/subscribe', { subscription: sub }, 'ann')).status, 200)
  assert.equal((await api('POST', '/push/subscribe', { subscription: sub }, 'ann')).status, 200) // same device again: no duplicate
  const rows = await query('select user_id from push_subscriptions')
  assert.equal(rows.length, 1)
  assert.equal((await api('POST', '/push/subscribe', { subscription: sub }, 'nobody')).status, 401)
  assert.equal((await api('GET', '/push/key', undefined, 'ann')).body.key, null) // no keys configured in tests
  const e = await api('POST', '/admin/events', { title: 'Push test', venue: 'Hall', starts_at: future(5), capacity: 5, fee: 0 }, 'admin')
  assert.equal(e.status, 201)
  assert.equal((await api('POST', '/push/unsubscribe', { endpoint: sub.endpoint }, 'ann')).status, 200)
  assert.equal((await query('select 1 from push_subscriptions')).length, 0)
})

test('approvals, rejections and waiting-list promotions notify the member', async () => {
  const kinds = async who => (await api('GET', '/notifications', undefined, who)).body.items.map(i => i.kind)
  const ann = await signUp('ann', 1)
  await api('POST', '/payments', undefined, 'ann')
  await api('POST', `/admin/members/${ann.id}/reject`, { note: 'blurry' }, 'admin')
  assert.ok((await kinds('ann')).includes('membership_rejected'))
  await api('POST', `/admin/members/${ann.id}/approve`, undefined, 'admin')
  assert.ok((await kinds('ann')).includes('membership_approved'))

  await activate('bob', 2); await activate('cat', 3)
  const e = await newEvent({ capacity: 1, fee: 10 })
  await api('POST', `/events/${e.id}/join`, undefined, 'bob')
  await api('POST', `/events/${e.id}/join`, undefined, 'cat') // waiting list
  await api('POST', `/events/${e.id}/pay`, undefined, 'bob')
  const regs = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  const bobReg = regs.find(r => r.member.email === 'bob@x.test')
  await api('POST', `/admin/registrations/${bobReg.id}/reject`, { note: 'wrong amount' }, 'admin')
  assert.ok((await kinds('bob')).includes('payment_rejected'))
  await api('POST', `/events/${e.id}/pay`, undefined, 'bob')
  await api('POST', `/admin/registrations/${bobReg.id}/approve`, undefined, 'admin')
  assert.ok((await kinds('bob')).includes('payment_approved'))
  await api('POST', `/events/${e.id}/leave`, undefined, 'bob')
  assert.ok((await kinds('cat')).includes('spot_open')) // promoted from the waiting list
})

test('payment reminder: sent once, only to unpaid holders within 24h of the deadline', async () => {
  const { remindAll } = await import('../server/events.js')
  await activate('ann', 1); await activate('bob', 2); await activate('cat', 3)
  const e = await newEvent({ capacity: 5, fee: 10, starts_at: future(5) })
  for (const w of ['ann', 'bob', 'cat']) await api('POST', `/events/${e.id}/join`, undefined, w)
  assert.equal(await remindAll(), 0) // deadline is days away
  await query(`update events set payment_deadline = now() + interval '3 hours' where id=$1`, [e.id])
  await query('update event_registrations set pay_by = (select payment_deadline from events where id = $1)', [e.id])
  await api('POST', `/events/${e.id}/pay`, undefined, 'cat') // cat already paid
  assert.equal(await remindAll(), 2)
  assert.equal(await remindAll(), 0) // never twice
  const kinds = async w => (await api('GET', '/notifications', undefined, w)).body.items.map(i => i.kind)
  assert.ok((await kinds('ann')).includes('payment_reminder'))
  assert.ok(!(await kinds('cat')).includes('payment_reminder'))
})

test('membership numbers: given on approval only, SSVC0001 upwards, kept on renewal, backfilled for active members, searchable', async () => {
  const a = await signUp('ann', 1), b = await signUp('bob', 2)
  assert.equal(a.member_no, null) // registering is not enough
  await api('POST', '/payments', undefined, 'bob')
  const bobApproved = (await api('POST', `/admin/members/${b.id}/approve`, undefined, 'admin')).body.user
  assert.equal(bobApproved.member_no, 'SSVC0001') // first approved, not first registered
  await api('POST', '/payments', undefined, 'ann')
  assert.equal((await api('POST', `/admin/members/${a.id}/approve`, undefined, 'admin')).body.user.member_no, 'SSVC0002')
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.member_no, 'SSVC0002')
  assert.match((await api('GET', '/notifications', undefined, 'ann')).body.items[0].body, /SSVC0002/)
  // Revoke and approve again: same number.
  await api('POST', `/admin/members/${a.id}/reject`, undefined, 'admin')
  assert.equal((await api('POST', `/admin/members/${a.id}/approve`, undefined, 'admin')).body.user.member_no, 'SSVC0002')
  const found = (await api('GET', '/admin/members?q=ssvc0001', undefined, 'admin')).body.data
  assert.deepEqual(found.map(m => m.member_no), ['SSVC0001'])
  // Active members without a number (existing data) get one; people not yet approved do not.
  const c = await signUp('cat', 3)
  await query('update users set member_no = null where id = $1', [b.id])
  const { readFileSync } = await import('node:fs')
  const sql = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8')
  for (const x of sql.split(/;\s*\n/).map(x => x.trim()).filter(x => /^(update users u set member_no|select setval)/.test(x))) await query(x)
  const nums = Object.fromEntries((await query(`select id, member_no from users where role='member'`)).map(r => [r.id, r.member_no]))
  assert.equal(nums[b.id], 3); assert.equal(nums[c.id], null)
})

test('super admin manages admins: only they can add/remove, new admins gain and lose access', async () => {
  const IDS_DAN = { clerkId: 'c_dan', email: 'dan@x.test', name: 'Dan' }
  IDS.dan = IDS_DAN
  assert.equal((await api('GET', '/admin/members', undefined, 'dan')).status, 403) // not an admin yet
  assert.equal((await api('POST', '/admin/admins', { email: 'dan@x.test' }, 'dan')).status, 403)
  assert.equal((await api('POST', '/admin/admins', { email: 'not-an-email' }, 'admin')).status, 422)
  assert.equal((await api('POST', '/admin/admins', { email: ' Dan@X.test ' }, 'admin')).status, 201)
  assert.equal((await api('GET', '/admin/members', undefined, 'dan')).status, 200) // signs in with that email: now admin
  assert.equal((await api('GET', '/me', undefined, 'dan')).body.user.super, false)
  assert.equal((await api('GET', '/me', undefined, 'admin')).body.user.super, true)
  assert.equal((await api('GET', '/admin/admins', undefined, 'dan')).status, 403) // admins cannot manage admins
  assert.equal((await api('POST', '/admin/admins', { email: 'x@y.test' }, 'dan')).status, 403)
  const team = (await api('GET', '/admin/admins', undefined, 'admin')).body.data
  assert.deepEqual(team.map(t => [t.email, t.super, t.joined]), [['admin@ssvc.test', true, true], ['dan@x.test', false, true]])
  assert.equal((await api('POST', '/admin/admins/remove', { email: 'admin@ssvc.test' }, 'admin')).status, 422) // super admin is permanent
  assert.equal((await api('POST', '/admin/admins/remove', { email: 'dan@x.test' }, 'admin')).status, 200)
  assert.equal((await api('GET', '/admin/members', undefined, 'dan')).status, 403) // access gone at once
  delete IDS.dan
})

test('one email can be both member and admin', async () => {
  // A member becomes an admin: still a member, now also an admin.
  const ann = await signUp('ann', 1)
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.admin, false)
  assert.equal((await api('GET', '/admin/members', undefined, 'ann')).status, 403)
  await api('POST', '/admin/admins', { email: 'ann@x.test' }, 'admin')
  const me = (await api('GET', '/me', undefined, 'ann')).body.user
  assert.deepEqual([me.id, me.role, me.admin, me.super], [ann.id, 'member', true, false])
  assert.equal((await api('GET', '/admin/members', undefined, 'ann')).status, 200)
  // Admin access removed: the member account stays.
  await api('POST', '/admin/admins/remove', { email: 'ann@x.test' }, 'admin')
  assert.equal((await api('GET', '/admin/members', undefined, 'ann')).status, 403)
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.role, 'member')

  // An admin (no member profile) joins as a member with the same account.
  const before = (await api('GET', '/me', undefined, 'admin')).body.user
  assert.deepEqual([before.role, before.admin, before.super], ['admin', true, true])
  assert.equal((await api('GET', '/events', undefined, 'admin')).status, 403) // no member profile yet
  const joined = await api('POST', '/register', profile(9), 'admin')
  assert.equal(joined.status, 201, JSON.stringify(joined.body))
  const after = (await api('GET', '/me', undefined, 'admin')).body.user
  assert.deepEqual([after.id, after.role, after.admin, after.super, after.status], [before.id, 'member', true, true, 'pending_payment'])
  assert.equal((await api('GET', '/admin/members', undefined, 'admin')).status, 200) // still an admin
  assert.equal((await api('POST', '/register', profile(9), 'admin')).status, 422) // cannot register twice
  assert.equal((await api('POST', '/payments', undefined, 'admin')).status, 201) // can pay like a member
})

test('password rules: complexity, common/leaked-style passwords, and not built from your email/name', async () => {
  const { passwordCheck } = await import('../server/validate.js')
  const who = { email: 'ali.hassan@example.com', name: 'Ali Hassan' }
  for (const good of ['Tr!cky-Plum9', 'Zebra#Lamp42x', 'n0t-A-Gu3ss!']) assert.equal(passwordCheck(good, who).ok, true, good)
  const bad = ['Short1!', 'alllowercase1!', 'ALLUPPERCASE1!', 'NoNumbers!!', 'NoSymbols123', 'Pass word1!', // missing rules / spaces
    'Password1!', 'P@ssw0rd', 'Qwerty123!', '123456Aa!', 'Welcome123!', 'Admin1234!', 'Volleyball1!', // common
    'AliHassan#99', 'ali.hassan1A!', 'H@ssan2024x', // contains email / name
    'Aaaa1111!!x', 'Abcde12345!Q'] // repeats / sequences
  for (const b of bad) assert.equal(passwordCheck(b, who).ok, false, b)
})

test('admin members list records which admin approved each member', async () => {
  const a = await signUp('ann', 1), b = await signUp('bob', 2)
  await api('POST', '/admin/admins', { email: 'bob@x.test' }, 'admin') // bob is also an admin
  await api('POST', '/payments', undefined, 'ann')
  await api('POST', `/admin/members/${a.id}/approve`, undefined, 'bob')
  const rows = (await api('GET', '/admin/members', undefined, 'admin')).body.data
  const ann = rows.find(r => r.email === 'ann@x.test'), bob = rows.find(r => r.email === 'bob@x.test')
  assert.equal(ann.approved_by.email, 'bob@x.test'); assert.ok(ann.approved_by.at)
  assert.equal(bob.approved_by, null)
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.approved_by, undefined) // members never see it
  await api('POST', `/admin/members/${a.id}/reject`, undefined, 'admin') // revoked: no longer "approved by"
  assert.equal((await api('GET', '/admin/members', undefined, 'admin')).body.data.find(r => r.email === 'ann@x.test').approved_by, null)
  await api('POST', `/admin/members/${a.id}/approve`, undefined, 'admin') // approved again, by the super admin this time
  assert.equal((await api('GET', '/admin/members', undefined, 'admin')).body.data.find(r => r.email === 'ann@x.test').approved_by.email, 'admin@ssvc.test')
})

test('monthly money report: membership + event income, refunds, per month, admin only', async () => {
  const a = await activate('ann', 1); await activate('bob', 2)
  const e = await newEvent({ capacity: 5, fee: 10 })
  for (const w of ['ann', 'bob']) { await api('POST', `/events/${e.id}/join`, undefined, w); await api('POST', `/events/${e.id}/pay`, undefined, w) }
  const regs = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  for (const r of regs) await api('POST', `/admin/registrations/${r.id}/approve`, undefined, 'admin')
  assert.equal((await api('GET', '/admin/reports', undefined, 'ann')).status, 403)
  let rep = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(rep.totals.membership, 100); assert.equal(rep.totals.events, 20); assert.equal(rep.totals.refunds, 0); assert.equal(rep.totals.net, 120)
  const m = new Date(Date.now() + 8 * 3600e3).getUTCMonth()
  assert.equal(rep.months[m].net, 120); assert.equal(rep.months[m].count, 4); assert.equal(rep.transactions.length, 4)
  // Ann withdraws after paying: refund is owed, then settled
  await api('POST', `/events/${e.id}/leave`, undefined, 'ann')
  rep = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(rep.totals.events, 20); assert.equal(rep.refunds_owed.amount, 10); assert.equal(rep.totals.net, 120)
  const annReg = regs.find(r => r.member.name === a.name)
  await api('POST', `/admin/registrations/${annReg.id}/refunded`, undefined, 'admin')
  rep = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(rep.totals.refunds, 10); assert.equal(rep.totals.net, 110); assert.equal(rep.refunds_owed.count, 0)
  assert.equal((await api('GET', '/admin/reports?year=2001', undefined, 'admin')).body.totals.net, 0)
})

test('attendance: admin marks confirmed members once the event has started; members see their count', async () => {
  const a = await activate('ann', 1); await activate('bob', 2)
  const e = await newEvent({ capacity: 5, fee: 0 })
  await api('POST', `/events/${e.id}/join`, undefined, 'ann')
  await api('POST', `/events/${e.id}/join`, undefined, 'bob')
  const regs = (await api('GET', `/admin/events/${e.id}/registrations`, undefined, 'admin')).body
  const [r1, r2] = regs
  assert.equal((await api('POST', `/admin/registrations/${r1.id}/attendance`, { attended: true }, 'admin')).status, 422) // not started yet
  await query(`update events set starts_at = now() - interval '1 hour' where id = $1`, [e.id])
  assert.equal((await api('POST', `/admin/registrations/${r1.id}/attendance`, { attended: true }, 'ann')).status, 403)
  assert.equal((await api('POST', `/admin/registrations/${r1.id}/attendance`, { attended: 'yes' }, 'admin')).status, 422)
  assert.equal((await api('POST', `/admin/registrations/${r1.id}/attendance`, { attended: true }, 'admin')).body.attended, true)
  assert.equal((await api('POST', `/admin/registrations/${r2.id}/attendance`, { attended: false }, 'admin')).body.attended, false)
  const mine = (await api('GET', '/me', undefined, r1.member.id === a.id ? 'ann' : 'bob')).body.user.attendance
  assert.deepEqual(mine, { attended: 1, marked: 1 })
  const list = (await api('GET', '/admin/members', undefined, 'admin')).body.data
  assert.equal(list.find(m => m.id === r1.member.id).events_attended, 1)
  assert.equal(list.find(m => m.id === r2.member.id).events_attended, 0)
  assert.equal((await api('POST', `/admin/registrations/${r1.id}/attendance`, { attended: null }, 'admin')).body.attended, null) // untick
})

test('renewal notices: once when 14 days from the end, once after it ends, never for far-off or long-expired members', async () => {
  const { remindRenewals } = await import('../server/events.js')
  IDS.dan = { clerkId: 'c_dan', email: 'dan@x.test', name: 'Dan' }
  const [a, b, c, d] = [await activate('ann', 1), await activate('bob', 2), await activate('cat', 3), await activate('dan', 4)]
  const set = (id, days) => query(`update users set membership_ends_at = (now() at time zone 'Asia/Kuala_Lumpur')::date + $2::int where id = $1`, [id, days])
  await set(a.id, 10); await set(b.id, 60); await set(c.id, -2); await set(d.id, -30)
  const kinds = async who => (await api('GET', '/notifications', undefined, who)).body.items.map(i => i.kind).filter(k => k.startsWith('renewal'))
  assert.deepEqual(await remindRenewals(), { ending: 1, ended: 1 })
  assert.deepEqual(await remindRenewals(), { ending: 0, ended: 0 }) // never twice
  assert.deepEqual(await kinds('ann'), ['renewal_soon']); assert.deepEqual(await kinds('bob'), [])
  assert.deepEqual(await kinds('cat'), ['renewal_expired']); assert.deepEqual(await kinds('dan'), [])
  await set(a.id, 365) // renewed for another year, then nearing the end again: a fresh notice
  await set(a.id, 5)
  assert.deepEqual(await remindRenewals(), { ending: 1, ended: 0 })
  delete IDS.dan
})

test('admin can list members whose membership ends within 30 days', async () => {
  const [a, b] = [await activate('ann', 1), await activate('bob', 2)]
  await query(`update users set membership_ends_at = (now() at time zone 'Asia/Kuala_Lumpur')::date + 20 where id = $1`, [a.id])
  const rows = (await api('GET', '/admin/members?status=expiring', undefined, 'admin')).body.data
  assert.deepEqual(rows.map(r => r.id), [a.id]); assert.ok(b.id)
})

test('announcements: admin only, validated, reaches the chosen members as notifications and is kept in history', async () => {
  const a = await activate('ann', 1); const b = await signUp('bob', 2) // bob has not paid
  assert.ok(a.id && b.id)
  assert.equal((await api('POST', '/admin/announcements', { title: 'Hi', body: 'Training moved' }, 'ann')).status, 403)
  assert.equal((await api('POST', '/admin/announcements', { title: 'x', body: '' }, 'admin')).status, 422)
  const all = await api('POST', '/admin/announcements', { title: 'Hall closed', body: 'No training this Friday, the hall is closed.', audience: 'all' }, 'admin')
  assert.equal(all.status, 201); assert.equal(all.body.recipients, 2)
  const act = await api('POST', '/admin/announcements', { title: 'Active only', body: 'Tournament sign-ups are open.', audience: 'active' }, 'admin')
  assert.equal(act.body.recipients, 1)
  const kinds = async w => (await api('GET', '/notifications', undefined, w)).body.items.filter(i => i.kind === 'announcement').map(i => i.title)
  assert.deepEqual((await kinds('ann')).sort(), ['Active only', 'Hall closed']); assert.deepEqual(await kinds('bob'), ['Hall closed'])
  const list = (await api('GET', '/admin/announcements', undefined, 'admin')).body
  assert.equal(list.data.length, 2); assert.equal(list.data[0].title, 'Active only'); assert.equal(list.audience.all, 2); assert.equal(list.audience.active, 1)
})

test('activity log: records admin actions with who did them; super admin only; filterable', async () => {
  const a = await signUp('ann', 1)
  await api('POST', '/admin/admins', { email: 'bob@x.test' }, 'admin')
  await api('POST', '/payments', undefined, 'ann')
  await api('POST', `/admin/members/${a.id}/approve`, undefined, 'bob')
  const e = await newEvent({ capacity: 3, fee: 10 })
  await api('POST', '/admin/settings', { price: 60, note: 'Pay by Friday' }, 'admin')
  await api('POST', '/admin/announcements', { title: 'Hello all', body: 'Welcome to the club.' }, 'admin')
  await api('POST', `/admin/events/${e.id}/cancel`, undefined, 'bob')
  assert.equal((await api('POST', `/admin/members/${a.id}/approve`, undefined, 'bob')).status, 422) // failed actions are not logged
  assert.equal((await api('GET', '/admin/activity', undefined, 'bob')).status, 403) // regular admin cannot read it
  assert.equal((await api('GET', '/admin/activity', undefined, 'ann')).status, 403)
  const log = (await api('GET', '/admin/activity', undefined, 'admin')).body
  assert.deepEqual(log.data.map(r => r.action).reverse(), ['Added an admin', 'Approved membership', 'Created event', 'Changed payment settings', 'Sent announcement', 'Cancelled event'])
  const approve = log.data.find(r => r.action === 'Approved membership')
  assert.equal(approve.email, 'bob@x.test'); assert.match(approve.target, /SSVC0001/)
  assert.match(log.data.find(r => r.action === 'Changed payment settings').detail, /price RM60.00/)
  assert.equal(log.data.find(r => r.action === 'Created event').email, 'admin@ssvc.test')
  const only = (await api('GET', '/admin/activity?admin=bob@x.test', undefined, 'admin')).body
  assert.deepEqual(only.data.map(r => r.action).reverse(), ['Approved membership', 'Cancelled event'])
  assert.equal(log.admins.length, 2)
})

test('sponsorship and spending: validated, listed, edited, deleted, counted in the monthly report, logged', async () => {
  await activate('ann', 1)
  const ymd = (offset = 0) => new Date(Date.now() + 8 * 3600e3 + offset * 86400e3).toISOString().slice(0, 10)
  const money = { kind: 'sponsorship', title: 'Kedai Sukan Ali', amount: 500, date: ymd() }
  assert.equal((await api('POST', '/admin/ledger', money, 'ann')).status, 403)
  for (const bad of [{ ...money, amount: 0 }, { ...money, amount: 'abc' }, { ...money, title: '' }, { ...money, date: ymd(3) }, { ...money, date: '2026-02-31' }, { ...money, kind: 'gift' }, { kind: 'expense', title: 'Balls', amount: 10, date: ymd() }]) // last: no category
    assert.equal((await api('POST', '/admin/ledger', bad, 'admin')).status, 422, JSON.stringify(bad))
  const sp = await api('POST', '/admin/ledger', money, 'admin'); assert.equal(sp.status, 201)
  const ex = await api('POST', '/admin/ledger', { kind: 'expense', title: '10 volleyballs', category: 'Equipment (balls, nets)', amount: 123.456, date: ymd(), note: 'Mikasa' }, 'admin')
  assert.equal(ex.status, 201); assert.equal(ex.body.amount, 123.46)
  let list = (await api('GET', '/admin/ledger', undefined, 'admin')).body
  assert.equal(list.data.length, 2); assert.equal(list.totals.sponsorship, 500); assert.equal(list.totals.expense, 123.46)
  let rep = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(rep.totals.membership, 50); assert.equal(rep.totals.sponsorship, 500); assert.equal(rep.totals.spending, 123.46); assert.equal(rep.totals.net, 426.54)
  assert.ok(rep.transactions.some(t => t.kind === 'sponsorship' && t.name === 'Kedai Sukan Ali') && rep.transactions.some(t => t.kind === 'spending' && t.amount === -123.46))
  const up = await api('PUT', `/admin/ledger/${ex.body.id}`, { title: '10 volleyballs', category: 'Equipment (balls, nets)', amount: 100, date: ymd(-1), kind: 'sponsorship' }, 'admin')
  assert.equal(up.body.kind, 'expense'); assert.equal(up.body.amount, 100) // type cannot be switched
  assert.equal((await api('POST', `/admin/ledger/${sp.body.id}/delete`, undefined, 'admin')).status, 200)
  assert.equal((await api('POST', `/admin/ledger/${sp.body.id}/delete`, undefined, 'admin')).status, 404)
  rep = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(rep.totals.sponsorship, 0); assert.equal(rep.totals.net, -50)
  const acts = (await api('GET', '/admin/activity', undefined, 'admin')).body.data.map(r => r.action)
  for (const a of ['Recorded sponsorship', 'Recorded spending', 'Edited spending', 'Deleted sponsorship']) assert.ok(acts.includes(a), a)
})

test('report balance is carried over from earlier years and runs month by month', async () => {
  const ymd = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const nowY = new Date(Date.now() + 8 * 3600e3).getUTCFullYear()
  await api('POST', '/admin/ledger', { kind: 'sponsorship', title: 'Old sponsor', amount: 500, date: ymd(nowY - 2, 6, 10) }, 'admin')
  await api('POST', '/admin/ledger', { kind: 'expense', title: 'Old nets', category: 'Other', amount: 120, date: ymd(nowY - 1, 3, 5) }, 'admin')
  await api('POST', '/admin/ledger', { kind: 'sponsorship', title: 'Last year sponsor', amount: 200, date: ymd(nowY - 1, 11, 20) }, 'admin')
  await api('POST', '/admin/ledger', { kind: 'expense', title: 'This year balls', category: 'Other', amount: 50, date: ymd(nowY, 1, 2) }, 'admin')
  const get = async y => (await api('GET', `/admin/reports?year=${y}`, undefined, 'admin')).body
  const a = await get(nowY - 2), b = await get(nowY - 1), c = await get(nowY)
  assert.equal(a.opening_balance, 0); assert.equal(a.closing_balance, 500)
  assert.equal(b.opening_balance, 500); assert.equal(b.closing_balance, 580) // 500 - 120 + 200
  assert.equal(b.months[2].balance, 380); assert.equal(b.months[10].balance, 580); assert.equal(b.months[0].balance, 500)
  assert.equal(c.opening_balance, 580); assert.equal(c.months[0].balance, 530); assert.equal(c.closing_balance, 530)
  assert.equal(c.totals.net, -50) // the year's own net is unchanged by the carry-over
})

test('opening balance: counts from its date, carried into later years, validated, admin only, logged', async () => {
  const nowY = new Date(Date.now() + 8 * 3600e3).getUTCFullYear()
  const d = `${nowY - 1}-06-01`
  assert.equal((await api('POST', '/admin/opening-balance', { amount: 1000, date: d }, 'ann')).status, 403)
  for (const bad of [{ amount: -5, date: d }, { amount: 'x', date: d }, { amount: 10, date: '2999-01-01' }, { amount: 10, date: 'nope' }]) assert.equal((await api('POST', '/admin/opening-balance', bad, 'admin')).status, 422, JSON.stringify(bad))
  assert.equal((await api('GET', '/admin/reports', undefined, 'admin')).body.opening_setting.amount, 0)
  assert.equal((await api('POST', '/admin/opening-balance', { amount: 1000.456, date: d }, 'admin')).body.amount, 1000.46)
  await api('POST', '/admin/ledger', { kind: 'expense', title: 'Nets', category: 'Other', amount: 100, date: `${nowY - 1}-08-10` }, 'admin')
  const prev = (await api('GET', `/admin/reports?year=${nowY - 1}`, undefined, 'admin')).body
  assert.equal(prev.opening_balance, 0); assert.equal(prev.months[4].balance, 0); assert.equal(prev.months[5].balance, 1000.46); assert.equal(prev.months[5].opening_added, 1000.46)
  assert.equal(prev.closing_balance, 900.46); assert.equal(prev.totals.net, -100) // starting balance is not income
  const cur = (await api('GET', '/admin/reports', undefined, 'admin')).body
  assert.equal(cur.opening_balance, 900.46); assert.equal(cur.closing_balance, 900.46); assert.equal(cur.opening_setting.date, d)
  assert.ok((await api('GET', '/admin/activity', undefined, 'admin')).body.data.some(r => r.action === 'Set the opening balance'))
})

test('PDPA: consent is required to register and recorded; re-consent; own data export; public settings are limited', async () => {
  const { CONSENT_VERSION } = await import('../server/legal.js')
  const bad = await api('POST', '/register', profile(1, { consent: false }), 'ann')
  assert.equal(bad.status, 422); assert.ok(bad.body.errors.consent)
  assert.equal((await api('POST', '/register', { ...profile(1), consent: undefined }, 'ann')).status, 422)
  const u = await signUp('ann', 1)
  assert.equal(u.consent_version, CONSENT_VERSION)
  const [row] = await query('select consent_version, consent_at from users where id=$1', [u.id]); assert.ok(row.consent_at)
  // an older agreement (before the texts changed) can be renewed
  await query(`update users set consent_version='2020-01-01' where id=$1`, [u.id])
  assert.equal((await api('GET', '/me', undefined, 'ann')).body.user.consent_version, '2020-01-01')
  assert.equal((await api('POST', '/me/consent', { consent: false }, 'ann')).status, 422)
  assert.equal((await api('POST', '/me/consent', { consent: true }, 'ann')).body.user.consent_version, CONSENT_VERSION)
  assert.equal((await api('POST', '/me/consent', { consent: true }, 'admin')).status, 403) // no member profile: nothing to consent for
  // access to own data
  await api('POST', '/payments', undefined, 'ann')
  const ex = await api('GET', '/me/export', undefined, 'ann')
  assert.equal(ex.status, 200); assert.equal(ex.body.profile.email, 'ann@x.test'); assert.equal(ex.body.profile.ic_number, u.ic_number); assert.equal(ex.body.membership_payments.length, 1)
  assert.ok(!JSON.stringify(ex.body).includes('clerk_id')); assert.equal((await api('GET', '/me/export', undefined, null)).status, 401)
  // signed-out visitors only see the price
  await api('POST', '/admin/settings', { price: 55, bank_name: 'Maybank', account_name: 'SSVC', note: 'secret note', whatsapp_1_url: 'https://wa.me/60123456789', whatsapp_1_label: 'Admin' }, 'admin')
  const pub = (await api('GET', '/payment-settings', undefined, null)).body
  assert.equal(pub.price, 55); assert.equal(pub.bank_name, null); assert.equal(pub.account_name, null); assert.equal(pub.note, null); assert.deepEqual(pub.whatsapp, [])
  const priv = (await api('GET', '/payment-settings', undefined, 'ann')).body
  assert.equal(priv.bank_name, 'Maybank'); assert.equal(priv.whatsapp.length, 1)
})

test('rate limit: too many requests from one IP get 429, per kind, and other IPs are unaffected', async () => {
  const { rateLimitSettings: L } = await import('../server/app.js')
  const call = (method, path, ip) => handle({ method, path, headers: { 'x-forwarded-for': ip + ', 10.0.0.1' }, query: {}, body: {} })
  for (let i = 0; i < L.LIMIT_SENSITIVE; i++) assert.notEqual((await call('POST', '/register', '1.1.1.1')).status, 429)
  const blocked = await call('POST', '/register', '1.1.1.1')
  assert.equal(blocked.status, 429); assert.match(blocked.body.message, /Too many requests/)
  assert.notEqual((await call('POST', '/register', '2.2.2.2')).status, 429) // another person
  assert.notEqual((await call('GET', '/payment-settings', '1.1.1.1')).status, 429) // reading has its own, higher allowance
  await query('truncate rate_limits')
  assert.notEqual((await call('POST', '/register', '1.1.1.1')).status, 429) // a new minute starts fresh
})
