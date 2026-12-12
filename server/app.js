// All API routes in one place. api/[...path].js (Vercel) calls handle(); tests call it directly.
import { query, tx, ensureSchema, HttpError } from './db.js'
import { currentUser, identity, requireUser, requireMember, requireAdmin, requireSuperAdmin, isSuperEmail, adminEmails } from './auth.js'
import * as ev from './events.js'
import { CONSENT_VERSION } from './legal.js'
import { publicKey, pushToMembers, pushToUsers, queuePush, withOutbox } from './push.js'
import { icProblem, nameProblem, normalizePhone, phoneProblem, textProblem, birthdayProblem } from './validate.js'
import { addMonths, dayOf, deadlineFor, fmtWhen, parseClubTime, today } from './time.js'

export const POSITIONS = ['Setter', 'Outside Hitter (Open)', 'Opposite Hitter', 'Middle Blocker', 'Libero', 'Belum mempunyai posisi / Beginner']
export const DEFAULT_PRICE = 50
const WA_RE = /^https?:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|wa\.link)\//i

// ---- small helpers -------------------------------------------------------------------------------------
function fail(errors, status = 422) {
  const first = Object.values(errors)[0]
  throw new HttpError(status, first, Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, [v]])))
}
const bool = v => v === true || v === 1 || v === '1' || v === 'true' ? true : v === false || v === 0 || v === '0' || v === 'false' ? false : null
const str = v => (typeof v === 'string' ? v.trim() : '')
const num = v => (v === '' || v === null || v === undefined ? NaN : Number(v))
const iso = t => (t ? new Date(t).toISOString() : null)
const first = async (sql, p) => (await query(sql, p))[0]

export const effectiveStatus = u => (u.role !== 'admin' && u.status === 'active' && u.membership_ends_at && u.membership_ends_at < today() ? 'expired' : u.status)

async function getSetting(key) { return (await first('select value from settings where key=$1', [key]))?.value ?? null }
async function putSetting(key, value) {
  await query('insert into settings (key,value) values ($1,$2) on conflict (key) do update set value=excluded.value', [key, value ?? null])
}
export async function membershipPrice() {
  const v = await getSetting('membership_price')
  return v !== null && v !== '' ? Number(v) : DEFAULT_PRICE
}

// ---- presenters ----------------------------------------------------------------------------------------
async function presentUser(u) {
  const p = await first('select * from payments where user_id=$1 order by id desc limit 1', [u.id])
  return {
    id: u.id, member_no: u.member_no ? 'SSVC' + String(u.member_no).padStart(4, '0') : null, name: u.name, email: u.email, phone: u.phone, gender: u.gender, birthday: u.birthday, role: u.role,
    plan: u.plan, status: effectiveStatus(u), ic_number: u.ic_number, has_played: u.has_played, positions: u.positions ?? [],
    played_tournament: u.played_tournament, other_club_experience: u.other_club_experience, join_reason: u.join_reason,
    ready_training: u.ready_training, ready_tournament: u.ready_tournament,
    membership_starts_at: u.membership_starts_at, membership_ends_at: u.membership_ends_at, consent_version: u.consent_version ?? null,
    payment: p ? { reference: null, proof_url: null, note: p.note, status: p.status } : null,
  }
}

const COUNTS = `
  (select count(*)::int from event_registrations r where r.event_id=e.id and r.status in ('reserved','payment_submitted','confirmed')) holding_count,
  (select count(*)::int from event_registrations r where r.event_id=e.id and r.status='confirmed') confirmed_count,
  (select count(*)::int from event_registrations r where r.event_id=e.id and r.status='waitlisted') waitlist_count,
  (select count(*)::int from event_registrations r where r.event_id=e.id and r.status='payment_submitted') review_count,
  (select count(*)::int from event_registrations r where r.event_id=e.id and r.refund_needed and r.refunded_at is null) refund_count`

async function waitlistIds(eventId) {
  return (await query(`select id from event_registrations where event_id=$1 and status='waitlisted' order by lapsed, waitlisted_at, id`, [eventId])).map(r => r.id)
}

async function presentEvent(e, mine = null) {
  let my = null
  if (mine) {
    const pos = mine.status === 'waitlisted' ? (await waitlistIds(e.id)).indexOf(mine.id) + 1 : null
    my = { status: mine.status, pay_by: iso(mine.pay_by), waitlist_position: pos, reference: mine.reference, note: mine.note, refund_needed: mine.refund_needed && !mine.refunded_at }
  }
  const holding = e.holding_count ?? 0
  return {
    id: e.id, title: e.title, description: e.description, venue: e.venue, starts_at: iso(e.starts_at), payment_deadline: iso(e.payment_deadline),
    capacity: e.capacity, fee: Number(e.fee), status: e.status, holding, confirmed: e.confirmed_count ?? 0, waitlist: e.waitlist_count ?? 0,
    spots_left: Math.max(0, e.capacity - holding), my,
  }
}
const presentAdminEvent = async e => ({ ...(await presentEvent(e)), needs_review: e.review_count ?? 0, refunds_due: e.refund_count ?? 0 })
const eventWithCounts = id => first(`select e.*, ${COUNTS} from events e where e.id=$1`, [id])

function presentRegistration(r, waitIndex = -1) {
  return {
    id: r.id, status: r.status, amount: Number(r.amount),
    member: { id: r.user_id, name: r.name, email: r.email, phone: r.phone },
    reference: r.reference, proof_url: null, pay_by: iso(r.pay_by), note: r.note,
    waitlist_position: r.status === 'waitlisted' && waitIndex >= 0 ? waitIndex + 1 : null,
    lapsed: r.lapsed, refund_needed: r.refund_needed && !r.refunded_at, refunded: !!r.refunded_at, attended: r.attended ?? null,
  }
}
const regById = id => first(`select r.*, u.name, u.email, u.phone from event_registrations r join users u on u.id=r.user_id where r.id=$1`, [id])

// ---- handlers ------------------------------------------------------------------------------------------
async function me(req) {
  const { user, isAdmin, isSuper } = await currentUser(req)
  if (!user) return { user: null }
  let attendance
  if (user.role === 'member') {
    const [a] = await query(`select count(*) filter (where r.attended)::int attended, count(*) filter (where r.attended is not null)::int marked
      from event_registrations r join events e on e.id = r.event_id where r.user_id = $1 and r.status = 'confirmed' and e.status = 'published'`, [user.id])
    attendance = { attended: a.attended, marked: a.marked }
  }
  return { user: { ...(await presentUser(user)), admin: isAdmin, super: isSuper, ...(attendance && { attendance }) } }
}

async function register(req) {
  const { identity: id, user: existing } = await currentUser(req)
  if (existing?.role === 'member') throw new HttpError(422, 'You are already registered.')
  const b = req.body || {}
  const ic = String(b.ic_number ?? '').replace(/\D/g, '')
  const d = {
    name: str(b.name).toUpperCase(), ic, has_played: bool(b.has_played), positions: Array.isArray(b.positions) ? b.positions : [],
    played_tournament: bool(b.played_tournament), other_club_experience: str(b.other_club_experience), join_reason: str(b.join_reason),
    ready_training: bool(b.ready_training), ready_tournament: bool(b.ready_tournament), phone: str(b.phone), gender: str(b.gender), birthday: str(b.birthday),
  }
  const e = {}
  if (d.name.length > 120) e.name = 'Full name is too long.'
  else if (nameProblem(d.name)) e.name = nameProblem(d.name)
  const icErr = icProblem(ic, d.birthday, d.gender)
  if (icErr) e.ic_number = icErr
  if (d.has_played === null) e.has_played = 'Please answer if you have played volleyball.'
  if (!d.positions.length) e.positions = 'Choose at least one position.'
  else if (!d.positions.every(p => POSITIONS.includes(p))) e.positions = 'Invalid position.'
  if (d.played_tournament === null) e.played_tournament = 'Please answer if you have played in a tournament.'
  const t1 = textProblem(d.other_club_experience, 'Your answer about other clubs'), t2 = textProblem(d.join_reason, 'Your reason for joining')
  if (t1) e.other_club_experience = t1
  else if (d.other_club_experience.length > 500) e.other_club_experience = 'That answer is too long (500 characters max).'
  if (t2) e.join_reason = t2
  else if (d.join_reason.length > 500) e.join_reason = 'That answer is too long (500 characters max).'
  if (d.ready_training === null) e.ready_training = 'Please answer about training.'
  if (d.ready_tournament === null) e.ready_tournament = 'Please answer about tournaments.'
  if (bool(b.agreed_rules) !== true) e.agreed_rules = 'You must agree to the club rules.'
  if (bool(b.consent) !== true) e.consent = 'You must agree to the Privacy Policy and Terms & Conditions to register.'
  if (phoneProblem(d.phone)) e.phone = phoneProblem(d.phone)
  if (!['Male', 'Female'].includes(d.gender)) e.gender = 'Choose a gender.'
  if (birthdayProblem(d.birthday)) e.birthday = birthdayProblem(d.birthday)
  if (Object.keys(e).length) fail(e)
  if (await first('select 1 from users where ic_number=$1', [ic])) fail({ ic_number: 'This IC number is already registered.' })
  if (!existing && await first('select 1 from users where email=$1', [id.email])) fail({ email: 'This email is already registered.' })

  const vals = [d.name.replace(/\s+/g, ' '), normalizePhone(d.phone), d.gender, d.birthday, ic, d.has_played, JSON.stringify(d.positions), d.played_tournament,
    d.other_club_experience, d.join_reason, d.ready_training, d.ready_tournament]
  if (existing) {
    // An admin joining the club as a member: the same account gets a member profile.
    const [m] = await query(`update users set name=$2,phone=$3,gender=$4,birthday=$5,plan='yearly',ic_number=$6,has_played=$7,positions=$8,played_tournament=$9,
        other_club_experience=$10,join_reason=$11,ready_training=$12,ready_tournament=$13,agreed_rules=true,role='member',status='pending_payment',
        membership_starts_at=null,membership_ends_at=null,consent_version=$14,consent_at=now() where id=$1 returning *`, [existing.id, ...vals, CONSENT_VERSION])
    return { status: 201, body: { user: { ...(await presentUser(m)), admin: true, super: isSuperEmail(m.email) } } }
  }
  const [u] = await query(`insert into users (clerk_id,name,email,phone,gender,birthday,plan,ic_number,has_played,positions,played_tournament,
      other_club_experience,join_reason,ready_training,ready_tournament,agreed_rules,consent_version,consent_at)
    values ($1,$2,$3,$4,$5,$6,'yearly',$7,$8,$9,$10,$11,$12,$13,$14,true,$15,now()) returning *`,
  [id.clerkId, d.name.replace(/\s+/g, ' '), id.email, normalizePhone(d.phone), d.gender, d.birthday, ic, d.has_played, JSON.stringify(d.positions), d.played_tournament,
    d.other_club_experience, d.join_reason, d.ready_training, d.ready_tournament, CONSENT_VERSION])
  return { status: 201, body: { user: await presentUser(u) } }
}

async function submitMembershipPayment(req) {
  const u = await requireMember(req)
  if (!['pending_payment', 'rejected', 'expired'].includes(effectiveStatus(u))) throw new HttpError(422, 'A payment is already submitted or your membership is still active.')
  const price = await membershipPrice()
  await query(`insert into payments (user_id,plan,amount) values ($1,'yearly',$2)`, [u.id, price])
  const [n] = await query(`update users set status='awaiting_approval' where id=$1 returning *`, [u.id])
  return { status: 201, body: { user: await presentUser(n) } }
}

// ---- PDPA: consent and a member's own data ---------------------------------------------------------------
async function acceptConsent(req) {
  const u = await requireMember(req)
  if (bool(req.body?.consent) !== true) fail({ consent: 'You must agree to continue.' })
  const [n] = await query('update users set consent_version=$2, consent_at=now() where id=$1 returning *', [u.id, CONSENT_VERSION])
  return { user: await presentUser(n) }
}

/** Everything the club holds about the signed-in member, as a download (the right to access your own data). */
async function exportMyData(req) {
  const u = await requireMember(req)
  const [payments, regs, notices, devices] = await Promise.all([
    query('select plan, amount::float amount, status, note, created_at, reviewed_at from payments where user_id=$1 order by id', [u.id]),
    query(`select e.title event, e.starts_at, r.status, r.amount::float amount, r.attended, r.refund_needed, r.refunded_at from event_registrations r join events e on e.id=r.event_id where r.user_id=$1 order by r.id`, [u.id]),
    query('select title, body, created_at from notifications where user_id=$1 order by id', [u.id]),
    query('select count(*)::int n from push_subscriptions where user_id=$1', [u.id]),
  ])
  return {
    exported_at: new Date().toISOString(), club: 'Shrimp Spikers Volleyball Club (SSVC)', consent: { version: u.consent_version, agreed_at: iso(u.consent_at) },
    profile: { member_no: u.member_no ? 'SSVC' + String(u.member_no).padStart(4, '0') : null, name: u.name, email: u.email, phone: u.phone, ic_number: u.ic_number, birthday: u.birthday, gender: u.gender,
      has_played_volleyball: u.has_played, positions: u.positions ?? [], played_tournament: u.played_tournament, other_club_experience: u.other_club_experience, join_reason: u.join_reason,
      ready_for_training: u.ready_training, ready_for_tournaments: u.ready_tournament, status: effectiveStatus(u), membership_starts_at: u.membership_starts_at, membership_ends_at: u.membership_ends_at, registered_at: iso(u.created_at) },
    membership_payments: payments.map(p => ({ ...p, created_at: iso(p.created_at), reviewed_at: iso(p.reviewed_at) })),
    event_registrations: regs.map(r => ({ ...r, starts_at: iso(r.starts_at), refunded_at: iso(r.refunded_at) })),
    notifications: notices.map(n => ({ ...n, created_at: iso(n.created_at) })),
    phones_with_push_alerts: devices[0].n,
  }
}

// Anyone may see the membership price (the landing page shows it). Bank details, the QR and WhatsApp links are for signed-in people only.
async function paymentSettings(req) {
  let signedIn = true
  try { await identity(req) } catch { signedIn = false }
  if (!signedIn) return { qr_url: null, bank_name: null, account_name: null, note: null, price: await membershipPrice(), whatsapp_slots: [], whatsapp: [] }
  return fullPaymentSettings()
}
async function fullPaymentSettings() {
  const slots = []
  for (const n of [1, 2]) slots.push({ label: await getSetting(`whatsapp_${n}_label`), url: await getSetting(`whatsapp_${n}_url`) })
  return {
    qr_url: await getSetting('payment_qr'), bank_name: await getSetting('payment_bank_name'), account_name: await getSetting('payment_account_name'),
    note: await getSetting('payment_note'), price: await membershipPrice(), whatsapp_slots: slots, whatsapp: slots.filter(s => s.url),
  }
}

async function saveSettings(req) {
  await requireAdmin(req)
  const b = req.body || {}, e = {}
  const lim = { bank_name: 80, account_name: 120, note: 300, whatsapp_1_label: 60, whatsapp_2_label: 60 }
  for (const [k, max] of Object.entries(lim)) if (k in b && b[k] != null && String(b[k]).length > max) e[k] = `${k.replace(/_/g, ' ')} is too long.`
  for (const n of [1, 2]) {
    const url = b[`whatsapp_${n}_url`]
    if (url && !WA_RE.test(url)) e[`whatsapp_${n}_url`] = `WhatsApp link ${n} must be a wa.me, wa.link or chat.whatsapp.com link.`
  }
  if (b.price !== undefined && b.price !== '' && b.price !== null) {
    const p = num(b.price)
    if (!(p >= 0 && p <= 100000)) e.price = 'Price must be between 0 and 100000.'
  }
  if (b.qr) {
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.qr)) e.qr = 'The QR must be a JPG, PNG or WEBP image.'
    else if (b.qr.length > 2_800_000) e.qr = 'The QR image must be under 2 MB.'
  }
  if (Object.keys(e).length) fail(e)

  for (const [field, key] of [['bank_name', 'payment_bank_name'], ['account_name', 'payment_account_name'], ['note', 'payment_note'],
    ['whatsapp_1_label', 'whatsapp_1_label'], ['whatsapp_1_url', 'whatsapp_1_url'], ['whatsapp_2_label', 'whatsapp_2_label'], ['whatsapp_2_url', 'whatsapp_2_url']]) {
    if (field in b) await putSetting(key, b[field] ? String(b[field]).trim() : null)
  }
  if (b.price !== undefined && b.price !== '' && b.price !== null) await putSetting('membership_price', String(num(b.price)))
  if (b.qr) await putSetting('payment_qr', b.qr)
  else if (bool(b.remove_qr)) await putSetting('payment_qr', null)
  return fullPaymentSettings()
}

// ---- admin: announcements ---------------------------------------------------------------------------------
const presentAnnouncement = a => ({ id: a.id, title: a.title, body: a.body, audience: a.audience, sent_by: a.sent_by_name, recipients: a.recipients, devices: a.devices, created_at: iso(a.created_at) })

async function listAnnouncements(req) {
  await requireAdmin(req)
  const rows = await query('select * from announcements order by id desc limit 50')
  const [c] = await query(`select count(*)::int members, count(*) filter (where status = 'active' and membership_ends_at >= $1)::int active,
    (select count(distinct s.user_id)::int from push_subscriptions s join users u on u.id = s.user_id where u.role = 'member') with_push from users where role = 'member'`, [today()])
  return { data: rows.map(presentAnnouncement), audience: { all: c.members, active: c.active, with_push: c.with_push } }
}

async function sendAnnouncement(req) {
  const admin = await requireAdmin(req)
  const title = String(req.body?.title ?? '').trim(), body = String(req.body?.body ?? '').trim()
  const audience = req.body?.audience === 'active' ? 'active' : 'all'
  const errors = {}
  if (title.length < 3 || title.length > 60) errors.title = 'Title must be 3 to 60 characters.'
  if (body.length < 3 || body.length > 500) errors.body = 'Message must be 3 to 500 characters.'
  if (Object.keys(errors).length) fail(errors)
  const t = today()
  const people = await query(audience === 'active'
    ? `select id from users where role = 'member' and status = 'active' and membership_ends_at >= $1::date`
    : `select id from users where role = 'member' and $1::date is not null`, [t])
  const ids = people.map(p => p.id)
  const [a] = await query('insert into announcements (title,body,audience,sent_by_name,sent_by_email,recipients) values ($1,$2,$3,$4,$5,$6) returning *', [title, body, audience, admin.name, admin.email, ids.length])
  if (ids.length) await query(`insert into notifications (user_id,kind,title,body) select unnest($1::int[]), 'announcement', $2::text, $3::text`, [ids, title, body])
  const r = ids.length ? await pushToUsers(ids, { title, body, url: '/notifications' }).catch(() => ({ sent: 0 })) : { sent: 0 }
  const [u] = await query('update announcements set devices = $2 where id = $1 returning *', [a.id, r.sent])
  return { status: 201, body: presentAnnouncement(u) }
}

// ---- admin: sponsorship and spending -------------------------------------------------------------------------
export const SPEND_CATEGORIES = ['Equipment (balls, nets)', 'Court / venue rental', 'Jerseys & uniforms', 'Tournament fees', 'Refreshments', 'Transport', 'Printing & marketing', 'Other']
const LEDGER_COLS = `id, kind, to_char(entry_date, 'YYYY-MM-DD') entry_date, title, category, amount::float amount, note, created_by_name, created_at`
const presentLedger = l => ({ id: l.id, kind: l.kind, date: l.entry_date, title: l.title, category: l.category, amount: l.amount, note: l.note, by: l.created_by_name, created_at: iso(l.created_at) })

function ledgerInput(b) {
  const e = {}
  const kind = b.kind === 'sponsorship' || b.kind === 'expense' ? b.kind : (e.kind = 'Choose sponsorship or expense.', null)
  const title = String(b.title ?? '').trim()
  if (title.length < 2 || title.length > 100) e.title = kind === 'sponsorship' ? 'Enter the sponsor name (2 to 100 characters).' : 'Enter what was bought (2 to 100 characters).'
  const amount = Math.round(num(b.amount) * 100) / 100
  if (!(amount > 0 && amount <= 10_000_000)) e.amount = 'Enter an amount above 0.'
  const date = String(b.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) e.date = 'Enter a valid date.'
  else if (date > today()) e.date = 'The date cannot be in the future.'
  else if (date < '2000-01-01') e.date = 'Enter a valid date.'
  const note = String(b.note ?? '').trim()
  if (note.length > 300) e.note = 'Note must be 300 characters or less.'
  let category = null
  if (kind === 'expense') { category = SPEND_CATEGORIES.includes(b.category) ? b.category : (e.category = 'Choose a category.', null) }
  if (Object.keys(e).length) fail(e)
  return { kind, title, amount, date, note: note || null, category }
}

async function listLedger(req) {
  await requireAdmin(req)
  const nowYear = Number(today().slice(0, 4))
  const year = Math.min(Math.max(parseInt(req.query?.year, 10) || nowYear, 2000), 2100)
  const rows = await query(`select ${LEDGER_COLS} from ledger where extract(year from entry_date) = $1 order by entry_date desc, id desc limit 1000`, [year])
  const yrs = await query('select distinct extract(year from entry_date)::int y from ledger')
  const sum = k => round2(rows.filter(r => r.kind === k).reduce((a, r) => a + r.amount, 0))
  return { year, years: [...new Set([nowYear, ...yrs.map(r => r.y)])].sort((a, b) => b - a), data: rows.map(presentLedger), categories: SPEND_CATEGORIES, totals: { sponsorship: sum('sponsorship'), expense: sum('expense') } }
}

async function createLedger(req) {
  const admin = await requireAdmin(req)
  const d = ledgerInput(req.body || {})
  const [l] = await query(`insert into ledger (kind, entry_date, title, category, amount, note, created_by_name, created_by_email) values ($1,$2,$3,$4,$5,$6,$7,$8) returning ${LEDGER_COLS}`, [d.kind, d.date, d.title, d.category, d.amount, d.note, admin.name, admin.email])
  return { status: 201, body: presentLedger(l) }
}

async function updateLedger(req, id) {
  await requireAdmin(req)
  const old = await first('select id, kind from ledger where id=$1', [Number(id)])
  if (!old) throw new HttpError(404, 'Entry not found.')
  const d = ledgerInput({ ...(req.body || {}), kind: old.kind }) // the type cannot be switched after saving
  const [l] = await query(`update ledger set entry_date=$2, title=$3, category=$4, amount=$5, note=$6 where id=$1 returning ${LEDGER_COLS}`, [old.id, d.date, d.title, d.category, d.amount, d.note])
  return presentLedger(l)
}

async function deleteLedger(req, id) {
  await requireAdmin(req)
  const [l] = await query(`delete from ledger where id=$1 returning ${LEDGER_COLS}`, [Number(id)])
  if (!l) throw new HttpError(404, 'Entry not found.')
  return presentLedger(l)
}

async function openingBalance() {
  const amount = Number(await getSetting('opening_balance') ?? 0), date = await getSetting('opening_balance_date')
  return { amount: Number.isFinite(amount) ? amount : 0, date: date || null }
}

async function saveOpeningBalance(req) {
  await requireAdmin(req)
  const b = req.body || {}, e = {}
  const amount = Math.round(num(b.amount) * 100) / 100
  if (!(amount >= 0 && amount <= 100_000_000)) e.amount = 'Enter an amount of 0 or more.'
  const date = String(b.date ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) e.date = 'Enter a valid date.'
  else if (date > today()) e.date = 'The date cannot be in the future.'
  else if (date < '2000-01-01') e.date = 'Enter a valid date.'
  if (Object.keys(e).length) fail(e)
  await putSetting('opening_balance', String(amount))
  await putSetting('opening_balance_date', date)
  return openingBalance()
}

// ---- admin: money report ----------------------------------------------------------------------------------
// Money in = approved membership payments + confirmed event payments (dated when the admin approved them) + sponsorship (dated as entered).
// Money out = event refunds marked as paid back (dated when marked) + club spending (dated as entered). Months are Malaysia time.
async function adminReport(req) {
  await requireAdmin(req)
  const nowYear = Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 4))
  const year = Math.min(Math.max(parseInt(req.query?.year, 10) || nowYear, 2000), 2100)
  const KL = "at time zone 'Asia/Kuala_Lumpur'"
  const rows = await query(`
    select * from (
      select p.reviewed_at at_, 'membership' kind, u.name, u.member_no, 'Annual membership' what, p.amount::float amount
        from payments p join users u on u.id = p.user_id where p.status = 'approved' and p.reviewed_at is not null
      union all
      select coalesce(r.reviewed_at, r.refunded_at), 'event', u.name, u.member_no, e.title, r.amount::float
        from event_registrations r join users u on u.id = r.user_id join events e on e.id = r.event_id
        where r.amount > 0 and ((r.status = 'confirmed' and r.reviewed_at is not null) or (r.refund_needed and coalesce(r.reviewed_at, r.refunded_at) is not null))
      union all
      select r.refunded_at, 'refund', u.name, u.member_no, e.title, -r.amount::float
        from event_registrations r join users u on u.id = r.user_id join events e on e.id = r.event_id
        where r.refunded_at is not null and r.amount > 0
      union all
      select (l.entry_date::timestamp at time zone 'Asia/Kuala_Lumpur'), case when l.kind = 'sponsorship' then 'sponsorship' else 'spending' end, l.title, null::int, coalesce(l.category, 'Sponsorship'), case when l.kind = 'sponsorship' then l.amount::float else -l.amount::float end
        from ledger l
    ) t where at_ is not null order by at_ desc`)
  const monthOf = d => { const k = new Date(new Date(d).getTime() + 8 * 3600e3).toISOString(); return { y: Number(k.slice(0, 4)), m: Number(k.slice(5, 7)) } }
  const years = new Set([nowYear])
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, membership: 0, events: 0, sponsorship: 0, refunds: 0, spending: 0, net: 0, balance: 0, opening_added: 0, count: 0 }))
  const transactions = []
  let opening = 0 // everything earned and spent in earlier years is carried into this one
  for (const r of rows) {
    const { y, m } = monthOf(r.at_)
    years.add(y)
    if (y < year) opening += r.amount
    if (y !== year) continue
    const mo = months[m - 1]
    if (r.kind === 'membership') mo.membership += r.amount
    else if (r.kind === 'event') mo.events += r.amount
    else if (r.kind === 'sponsorship') mo.sponsorship += r.amount
    else if (r.kind === 'spending') mo.spending += -r.amount
    else mo.refunds += -r.amount
    mo.count++
    transactions.push({ at: iso(r.at_), month: m, kind: r.kind, name: r.name, member_no: r.member_no ? 'SSVC' + String(r.member_no).padStart(4, '0') : null, what: r.what, amount: r.amount })
  }
  for (const mo of months) { for (const k of ['membership', 'events', 'sponsorship', 'refunds', 'spending']) mo[k] = round2(mo[k]); mo.net = round2(mo.membership + mo.events + mo.sponsorship - mo.refunds - mo.spending) }
  // The club's starting balance (money it had before using this app) counts from the date it was set.
  const ob = await openingBalance()
  const obY = ob.date ? Number(ob.date.slice(0, 4)) : 0, obM = ob.date ? Number(ob.date.slice(5, 7)) : 0
  if (ob.amount && obY < year) opening += ob.amount
  opening = round2(opening)
  let run = opening
  for (const mo of months) {
    mo.opening_added = ob.amount && obY === year && obM === mo.month ? ob.amount : 0
    run = round2(run + mo.opening_added + mo.net); mo.balance = run
  }
  const sum = k => round2(months.reduce((a, m) => a + m[k], 0))
  const [owed] = await query(`select coalesce(sum(amount),0)::float v, count(*)::int n from event_registrations where refund_needed and refunded_at is null and amount > 0`)
  const [wait] = await query(`select coalesce(sum(amount),0)::float v, count(*)::int n from event_registrations where status = 'payment_submitted' and amount > 0`)
  return { year, years: [...years].sort((a, b) => b - a), months, transactions, opening_balance: opening, closing_balance: run, opening_setting: ob,
    totals: { membership: sum('membership'), events: sum('events'), sponsorship: sum('sponsorship'), refunds: sum('refunds'), spending: sum('spending'), net: sum('net') },
    refunds_owed: { amount: owed.v, count: owed.n }, awaiting_check: { amount: wait.v, count: wait.n } }
}
const round2 = n => Math.round(n * 100) / 100

// ---- admin: members -------------------------------------------------------------------------------------
async function adminStats(req) {
  await requireAdmin(req)
  const t = today()
  const [m] = await query(`select
    count(*) filter (where status='awaiting_approval')::int needs_review,
    count(*) filter (where status='active' and membership_ends_at >= $1)::int active,
    count(*) filter (where status='active' and membership_ends_at < $1)::int expired,
    count(*)::int total from users where role='member'`, [t])
  const [rev] = await query(`select coalesce(sum(amount),0) v from payments where status='approved'`)
  const [er] = await query(`select coalesce(sum(amount),0) v from event_registrations where status='confirmed'`)
  return { ...m, revenue: Number(rev.v), event_revenue: Number(er.v) }
}

async function adminMembers(req) {
  await requireAdmin(req)
  const { status, q } = req.query || {}
  const where = [`role='member'`, '$1::date is not null'], p = [today()]
  if (status === 'active') where.push(`status='active' and membership_ends_at >= $1`)
  else if (status === 'expired') where.push(`status='active' and membership_ends_at < $1`)
  else if (status === 'expiring') where.push(`status='active' and membership_ends_at >= $1 and membership_ends_at <= $1::date + 30`)
  else if (['pending_payment', 'awaiting_approval', 'rejected'].includes(status)) { p.push(status); where.push(`status=$${p.length}`) }
  if (q) { p.push(`%${String(q).toLowerCase()}%`); where.push(`(lower(name) like $${p.length} or lower(email) like $${p.length} or lower(coalesce(phone,'')) like $${p.length} or lower('SSVC' || lpad(coalesce(member_no, 0)::text, 4, '0')) like $${p.length})`) }
  const rows = await query(`select u.*, (select count(*) from event_registrations r where r.user_id = u.id and r.attended)::int attended_count from users u where ${where.join(' and ').replace(/\b(role|status|membership_ends_at|name|email|phone|member_no)\b/g, 'u.$1')} order by u.id desc limit 200`, p)
  // Admin-only extras: who approved the membership, and how many events they attended.
  return { data: await Promise.all(rows.map(async r => ({ ...(await presentUser(r)), events_attended: r.attended_count, approved_by: r.approved_by_name ? { name: r.approved_by_name, email: r.approved_by_email, at: iso(r.approved_at) } : null }))) }
}

async function memberById(id) {
  const m = await first(`select * from users where id=$1 and role='member'`, [Number(id)])
  if (!m) throw new HttpError(404, 'Member not found.')
  return m
}

async function adminApprove(req, id) {
  const admin = await requireAdmin(req)
  const m = await memberById(id)
  if (!['awaiting_approval', 'pending_payment', 'rejected', 'expired'].includes(effectiveStatus(m))) throw new HttpError(422, 'This member is already active.')
  const price = await membershipPrice()
  const out = await withOutbox(() => tx(async q => {
    // Receipts arrive on WhatsApp, so the admin can approve straight from the member list.
    let [open] = await q(`select * from payments where user_id=$1 and status='pending' order by id desc limit 1`, [m.id])
    if (!open) [open] = await q(`insert into payments (user_id,plan,amount) values ($1,'yearly',$2) returning *`, [m.id, price])
    const start = dayOf(open.created_at) // the year runs from the day the member paid
    const [u] = await q(`update users set status='active', membership_starts_at=$2, membership_ends_at=$3, member_no=coalesce(member_no, nextval('member_no_seq')), approved_by=$4, approved_by_name=$5, approved_by_email=$6, approved_at=now() where id=$1 returning *`, [m.id, start, addMonths(start, 12), admin.id, admin.name, admin.email])
    await q(`update payments set status='approved', reviewed_by=$2, reviewed_at=now(), note=null where id=(select max(id) from payments where user_id=$1)`, [m.id, admin.id])
    const title = 'Membership approved', body = `Welcome to SSVC! Your member number is SSVC${String(u.member_no).padStart(4, '0')}. Your membership is active until ${fmtWhen(addMonths(start, 12)).split(',')[0]}. You can now join events.`
    await q('insert into notifications (user_id,kind,title,body) values ($1,$2,$3,$4)', [m.id, 'membership_approved', title, body])
    queuePush(m.id, { title, body, url: '/events' })
    return u
  }))
  return { user: await presentUser(out) }
}

async function adminReject(req, id) {
  const admin = await requireAdmin(req)
  const m = await memberById(id)
  if (!['awaiting_approval', 'active'].includes(m.status)) throw new HttpError(422, 'Nothing to reject.')
  const note = req.body?.note ? String(req.body.note).slice(0, 255) : null
  const out = await withOutbox(() => tx(async q => {
    const [u] = await q(`update users set status='rejected', membership_starts_at=null, membership_ends_at=null, approved_by=null, approved_by_name=null, approved_by_email=null, approved_at=null where id=$1 returning *`, [m.id])
    await q(`update payments set status='rejected', reviewed_by=$2, reviewed_at=now(), note=$3 where id=(select max(id) from payments where user_id=$1)`, [m.id, admin.id, note])
    const title = 'Membership payment not verified', body = `We could not verify your membership payment.${note ? ' Note: ' + note + '.' : ''} Please pay again and resubmit.`
    await q('insert into notifications (user_id,kind,title,body) values ($1,$2,$3,$4)', [m.id, 'membership_rejected', title, body])
    queuePush(m.id, { title, body, url: '/pay' })
    return u
  }))
  return { user: await presentUser(out) }
}

// ---- events (member) ------------------------------------------------------------------------------------
async function memberEvents(req) {
  const u = await requireMember(req)
  if (effectiveStatus(u) !== 'active') throw new HttpError(403, 'Pay your membership first to see club events.')
  const upcoming = await query(`select id from events where status='published' and starts_at > now()`)
  for (const e of upcoming) await ev.sync(e.id)
  const rows = await query(`select e.*, ${COUNTS} from events e where e.status='published' and e.starts_at > now() order by e.starts_at`)
  const mine = await query('select * from event_registrations where user_id=$1', [u.id])
  const byEvent = new Map(mine.map(r => [r.event_id, r]))
  return Promise.all(rows.map(e => presentEvent(e, byEvent.get(e.id))))
}

async function showMine(u, eventId) {
  const e = await eventWithCounts(eventId)
  const mine = await first('select * from event_registrations where event_id=$1 and user_id=$2', [eventId, u.id])
  return presentEvent(e, mine)
}
const eventAction = fn => async (req, id) => {
  const u = await requireMember(req)
  await fn(Number(id), { ...u, status: effectiveStatus(u) })
  return showMine(u, Number(id))
}

// ---- events (admin) -------------------------------------------------------------------------------------
function eventInput(b, partial) {
  const e = {}, d = {}
  const has = k => !partial || k in b
  if (has('title')) { d.title = str(b.title); if (!d.title) e.title = 'Title is required.'; else if (d.title.length > 150) e.title = 'Title is too long.' }
  if (has('description')) { d.description = str(b.description) || null; if (d.description?.length > 2000) e.description = 'Description is too long.' }
  if (has('venue')) { d.venue = str(b.venue); if (!d.venue) e.venue = 'Venue is required.'; else if (d.venue.length > 150) e.venue = 'Venue is too long.' }
  if (has('starts_at')) { d.starts_at = parseClubTime(b.starts_at); if (!d.starts_at) e.starts_at = 'Enter a valid date and time.' }
  if (has('capacity')) { d.capacity = num(b.capacity); if (!Number.isInteger(d.capacity) || d.capacity < 1 || d.capacity > 1000) e.capacity = 'Capacity must be between 1 and 1000.' }
  if (has('fee')) { d.fee = num(b.fee); if (!(d.fee >= 0 && d.fee <= 10000)) e.fee = 'Fee must be between 0 and 10000.' }
  if (Object.keys(e).length) fail(e)
  return d
}

async function adminEvents(req) {
  await requireAdmin(req)
  await ev.syncAll()
  const rows = await query(`select e.*, ${COUNTS} from events e order by e.starts_at desc`)
  return Promise.all(rows.map(presentAdminEvent))
}

async function adminCreateEvent(req) {
  const admin = await requireAdmin(req)
  const d = eventInput(req.body || {}, false)
  const deadline = deadlineFor(d.starts_at)
  if (deadline.getTime() <= Date.now()) fail({ starts_at: 'The event must start later than tomorrow 5PM, so members still have time to pay before the deadline (5PM the day before).' })
  const [e] = await query(`insert into events (title,description,venue,starts_at,payment_deadline,capacity,fee,status,created_by)
    values ($1,$2,$3,$4,$5,$6,$7,'published',$8) returning *`, [d.title, d.description, d.venue, d.starts_at, deadline, d.capacity, d.fee, admin.id])
  const fee = d.fee > 0 ? `RM${d.fee.toFixed(2)}` : 'free'
  await query(`insert into notifications (user_id,kind,title,body,event_id)
    select id,'new_event',$1::text,$2::text,$3::int from users where role='member'`, [
    `New event: ${e.title}`,
    `${e.title} at ${e.venue} on ${fmtWhen(e.starts_at)}. Fee: ${fee}. Only ${e.capacity} places. Open the SSVC app to say if you are joining. If you join, payment is due by ${fmtWhen(deadline)}, or your place goes to the waiting list.`,
    e.id])
  await pushToMembers({ title: `New event: ${e.title}`, body: `${e.venue}, ${fmtWhen(e.starts_at)}. ${fee === 'free' ? 'Free' : fee}. Only ${e.capacity} places. Tap to join.` }).catch(() => undefined)
  return { status: 201, body: await presentAdminEvent(await eventWithCounts(e.id)) }
}

async function adminUpdateEvent(req, id) {
  await requireAdmin(req)
  const e = await first('select * from events where id=$1', [Number(id)])
  if (!e) throw new HttpError(404, 'Event not found.')
  if (!ev.isOpen(e)) throw new HttpError(422, 'This event can no longer be edited.')
  const d = eventInput(req.body || {}, true)
  const hasSignups = !!(await first(`select 1 from event_registrations where event_id=$1 and status<>'cancelled'`, [e.id]))
  if (d.starts_at && d.starts_at.getTime() !== new Date(e.starts_at).getTime()) {
    if (hasSignups) throw new HttpError(422, 'The date cannot be changed after members have signed up. Cancel the event and create a new one.')
    d.payment_deadline = deadlineFor(d.starts_at)
    if (d.payment_deadline.getTime() <= Date.now()) throw new HttpError(422, 'The event must start later than tomorrow 5PM.')
  }
  if (d.fee !== undefined && d.fee !== Number(e.fee) && hasSignups) throw new HttpError(422, 'The fee cannot be changed after members have signed up.')
  if (d.capacity !== undefined) {
    const h = (await first(`select count(*)::int n from event_registrations where event_id=$1 and status in ('reserved','payment_submitted','confirmed')`, [e.id])).n
    if (d.capacity < h) throw new HttpError(422, `${h} places are already taken. Remove a participant first to go lower.`)
  }
  const keys = Object.keys(d)
  if (keys.length) await query(`update events set ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} where id=$1`, [e.id, ...keys.map(k => d[k])])
  await ev.refill(e.id) // a higher capacity opens places for the waiting list
  return presentAdminEvent(await eventWithCounts(e.id))
}

async function adminCancelEvent(req, id) {
  await requireAdmin(req)
  await ev.cancelEvent(Number(id))
  return presentAdminEvent(await eventWithCounts(Number(id)))
}

async function adminRegistrations(req, id) {
  await requireAdmin(req)
  await ev.sync(Number(id))
  const waiting = await waitlistIds(Number(id))
  const rank = { payment_submitted: 0, reserved: 1, confirmed: 2, waitlisted: 3, cancelled: 4 }
  const rows = await query(`select r.*, u.name, u.email, u.phone from event_registrations r join users u on u.id=r.user_id where r.event_id=$1`, [Number(id)])
  rows.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || (a.status === 'waitlisted' ? waiting.indexOf(a.id) - waiting.indexOf(b.id) : 0) || a.id - b.id)
  return rows.map(r => presentRegistration(r, waiting.indexOf(r.id)))
}

// Admin ticks who came. Only confirmed places can be marked, and only once the event has started.
async function setAttendance(req, id) {
  const admin = await requireAdmin(req)
  const r = await first(`select r.status, e.starts_at from event_registrations r join events e on e.id = r.event_id where r.id = $1`, [Number(id)])
  if (!r) throw new HttpError(404, 'Registration not found.')
  if (r.status !== 'confirmed') throw new HttpError(422, 'Only members with a confirmed place can be marked.')
  if (new Date(r.starts_at) > new Date()) throw new HttpError(422, 'Attendance can be marked once the event has started.')
  const v = req.body?.attended
  if (v !== true && v !== false && v !== null) throw new HttpError(422, 'Send attended as true, false or null.')
  await query('update event_registrations set attended = $2 where id = $1', [Number(id), v])
  return presentRegistration(await regById(Number(id)))
}

const regAction = fn => async (req, id) => {
  const admin = await requireAdmin(req)
  await fn(Number(id), admin, req.body)
  return presentRegistration(await regById(Number(id)))
}

// ---- notifications --------------------------------------------------------------------------------------
async function notifications(req) {
  const u = await requireUser(req)
  const limit = Math.min(Math.max(parseInt(req.query?.limit, 10) || 30, 1), 100)
  const items = await query('select * from notifications where user_id=$1 order by id desc limit $2', [u.id, limit])
  const [{ n }] = await query('select count(*)::int n from notifications where user_id=$1 and read_at is null', [u.id])
  return {
    unread: n,
    items: items.map(i => ({ id: String(i.id), kind: i.kind, title: i.title, body: i.body, event_id: i.event_id, read: !!i.read_at, created_at: iso(i.created_at) })),
  }
}
async function readAll(req) {
  const u = await requireUser(req)
  await query('update notifications set read_at=now() where user_id=$1 and read_at is null', [u.id])
  return { ok: true }
}

// ---- admins (super admin only) --------------------------------------------------------------------------
async function adminTeam() {
  const rows = await query(`select a.email, a.created_at, u.name, u.clerk_id from admins a left join users u on u.email = a.email order by a.created_at`)
  const supers = await Promise.all(adminEmails().map(async email => ({ email, super: true, name: (await first('select name from users where email=$1', [email]))?.name ?? null, joined: !!(await first('select 1 from users where email=$1', [email])), added_at: null })))
  return [...supers, ...rows.filter(r => !isSuperEmail(r.email)).map(r => ({ email: r.email, super: false, name: r.name ?? null, joined: !!r.clerk_id, added_at: iso(r.created_at) }))]
}
async function listAdmins(req) { await requireSuperAdmin(req); return { data: await adminTeam() } }
async function addAdmin(req) {
  const me = await requireSuperAdmin(req)
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) fail({ email: 'Enter a valid email address.' })
  if (isSuperEmail(email)) fail({ email: 'This person is already a super admin.' })
  await query('insert into admins (email, added_by) values ($1,$2) on conflict (email) do nothing', [email, me.id])
  return { status: 201, body: { data: await adminTeam() } }
}
async function removeAdmin(req) {
  await requireSuperAdmin(req)
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  if (isSuperEmail(email)) fail({ email: 'A super admin cannot be removed here.' })
  await query('delete from admins where email=$1', [email])
  const u = await first('select * from users where email=$1', [email])
  if (u?.role === 'admin') await query('delete from users where id=$1', [u.id]) // admin-only placeholder; a member keeps their member account
  return { data: await adminTeam() }
}

// ---- push subscriptions --------------------------------------------------------------------------------
const pushKey = async () => ({ key: publicKey() })
async function pushSubscribe(req) {
  const u = await requireUser(req)
  const s = req.body?.subscription
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000 || !s.keys?.p256dh || !s.keys?.auth) fail({ subscription: 'Invalid push subscription.' })
  // One device = one endpoint. If someone else signs in on this device, it now belongs to them.
  await query(`insert into push_subscriptions (user_id,endpoint,p256dh,auth) values ($1,$2,$3,$4)
    on conflict (endpoint) do update set user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth`, [u.id, s.endpoint, s.keys.p256dh, s.keys.auth])
  return { ok: true }
}
async function pushUnsubscribe(req) {
  const u = await requireUser(req)
  await query('delete from push_subscriptions where user_id=$1 and endpoint=$2', [u.id, String(req.body?.endpoint ?? '')])
  return { ok: true }
}

// ---- router ---------------------------------------------------------------------------------------------
const routes = [
  ['GET', /^\/payment-settings$/, paymentSettings],
  ['POST', /^\/me\/consent$/, acceptConsent],
  ['GET', /^\/me\/export$/, exportMyData],
  ['GET', /^\/me$/, me],
  ['POST', /^\/register$/, register],
  ['POST', /^\/payments$/, submitMembershipPayment],
  ['GET', /^\/notifications$/, notifications],
  ['POST', /^\/notifications\/read$/, readAll],
  ['GET', /^\/admin\/admins$/, listAdmins],
  ['POST', /^\/admin\/admins$/, addAdmin],
  ['POST', /^\/admin\/admins\/remove$/, removeAdmin],
  ['GET', /^\/push\/key$/, pushKey],
  ['POST', /^\/push\/subscribe$/, pushSubscribe],
  ['POST', /^\/push\/unsubscribe$/, pushUnsubscribe],
  ['GET', /^\/events$/, memberEvents],
  ['POST', /^\/events\/(\d+)\/join$/, eventAction(ev.join)],
  ['POST', /^\/events\/(\d+)\/leave$/, eventAction(ev.leave)],
  ['POST', /^\/events\/(\d+)\/pay$/, eventAction(ev.submitPayment)],
  ['POST', /^\/admin\/settings$/, saveSettings],
  ['GET', /^\/admin\/stats$/, adminStats],
  ['GET', /^\/admin\/reports$/, adminReport],
  ['POST', /^\/admin\/opening-balance$/, saveOpeningBalance],
  ['GET', /^\/admin\/ledger$/, listLedger],
  ['POST', /^\/admin\/ledger$/, createLedger],
  ['PUT', /^\/admin\/ledger\/(\d+)$/, updateLedger],
  ['POST', /^\/admin\/ledger\/(\d+)\/delete$/, deleteLedger],
  ['GET', /^\/admin\/announcements$/, listAnnouncements],
  ['GET', /^\/admin\/activity$/, activityLog],
  ['POST', /^\/admin\/announcements$/, sendAnnouncement],
  ['GET', /^\/admin\/members$/, adminMembers],
  ['POST', /^\/admin\/members\/(\d+)\/approve$/, adminApprove],
  ['POST', /^\/admin\/members\/(\d+)\/reject$/, adminReject],
  ['GET', /^\/admin\/events$/, adminEvents],
  ['POST', /^\/admin\/events$/, adminCreateEvent],
  ['PUT', /^\/admin\/events\/(\d+)$/, adminUpdateEvent],
  ['POST', /^\/admin\/events\/(\d+)\/cancel$/, adminCancelEvent],
  ['GET', /^\/admin\/events\/(\d+)\/registrations$/, adminRegistrations],
  ['POST', /^\/admin\/registrations\/(\d+)\/approve$/, regAction((id, admin) => ev.approve(id, admin))],
  ['POST', /^\/admin\/registrations\/(\d+)\/reject$/, regAction((id, admin, b) => ev.reject(id, admin, b?.note ? String(b.note).slice(0, 255) : null))],
  ['POST', /^\/admin\/registrations\/(\d+)\/attendance$/, setAttendance],
  ['POST', /^\/admin\/registrations\/(\d+)\/remove$/, regAction(id => ev.remove(id))],
  ['POST', /^\/admin\/registrations\/(\d+)\/refunded$/, regAction(async id => {
    const r = await first('select * from event_registrations where id=$1', [id])
    if (!r || !r.refund_needed || r.refunded_at) throw new HttpError(422, 'No refund is due for this registration.')
    await query('update event_registrations set refunded_at=now() where id=$1', [id])
  })],
]

// ---- activity log -----------------------------------------------------------------------------------------
const memberLabel = async id => { const u = await first('select name, member_no from users where id=$1', [Number(id)]); return u ? `${u.name}${u.member_no ? ' (SSVC' + String(u.member_no).padStart(4, '0') + ')' : ''}` : `member #${id}` }
const eventTitle = async id => (await first('select title from events where id=$1', [Number(id)]))?.title ?? `event #${id}`
const regLabel = async id => { const r = await first('select u.name, e.title from event_registrations r join users u on u.id=r.user_id join events e on e.id=r.event_id where r.id=$1', [Number(id)]); return r ? `${r.name}: ${r.title}` : `registration #${id}` }
const fmtRM = n => 'RM' + Number(n).toFixed(2)

/** Every admin action worth keeping a record of: [method, path, describe(req, [ids], result) => { action, target, detail }]. */
const AUDIT = [
  ['POST', /^\/admin\/members\/(\d+)\/approve$/, async (r, [id]) => ({ action: 'Approved membership', target: await memberLabel(id) })],
  ['POST', /^\/admin\/members\/(\d+)\/reject$/, async (r, [id]) => ({ action: 'Rejected / revoked membership', target: await memberLabel(id), detail: r.body?.note || null })],
  ['POST', /^\/admin\/events$/, async (r, _ids, out) => ({ action: 'Created event', target: out.body.title, detail: `${out.body.capacity} places, ${out.body.fee > 0 ? fmtRM(out.body.fee) : 'free'}` })],
  ['PUT', /^\/admin\/events\/(\d+)$/, async (r, [id]) => ({ action: 'Edited event', target: await eventTitle(id), detail: Object.keys(r.body || {}).join(', ') || null })],
  ['POST', /^\/admin\/events\/(\d+)\/cancel$/, async (r, [id]) => ({ action: 'Cancelled event', target: await eventTitle(id) })],
  ['POST', /^\/admin\/registrations\/(\d+)\/approve$/, async (r, [id]) => ({ action: 'Approved event payment', target: await regLabel(id) })],
  ['POST', /^\/admin\/registrations\/(\d+)\/reject$/, async (r, [id]) => ({ action: 'Rejected event payment', target: await regLabel(id), detail: r.body?.note || null })],
  ['POST', /^\/admin\/registrations\/(\d+)\/remove$/, async (r, [id]) => ({ action: 'Removed from event', target: await regLabel(id) })],
  ['POST', /^\/admin\/registrations\/(\d+)\/refunded$/, async (r, [id]) => ({ action: 'Marked refund paid back', target: await regLabel(id) })],
  ['POST', /^\/admin\/registrations\/(\d+)\/attendance$/, async (r, [id]) => ({ action: 'Marked attendance', target: await regLabel(id), detail: r.body?.attended === true ? 'Came' : r.body?.attended === false ? 'Absent' : 'Cleared' })],
  ['POST', /^\/admin\/settings$/, async r => {
    const b = r.body || {}, ch = Object.keys(b).filter(k => k !== 'qr' && k !== 'remove_qr' && b[k] !== undefined)
    if (b.qr) ch.push('payment QR'); if (bool(b.remove_qr)) ch.push('removed QR')
    return { action: 'Changed payment settings', detail: (b.price !== undefined && b.price !== '' ? `price ${fmtRM(num(b.price))}; ` : '') + ch.filter(k => k !== 'price').join(', ') }
  }],
  ['POST', /^\/admin\/announcements$/, async (r, _ids, out) => ({ action: 'Sent announcement', target: out.body.title, detail: `${out.body.audience === 'active' ? 'Active members' : 'All members'}, ${out.body.recipients} recipients` })],
  ['POST', /^\/admin\/ledger$/, async (r, _ids, out) => ({ action: out.body.kind === 'sponsorship' ? 'Recorded sponsorship' : 'Recorded spending', target: out.body.title, detail: `${fmtRM(out.body.amount)} on ${out.body.date}${out.body.category ? ', ' + out.body.category : ''}` })],
  ['PUT', /^\/admin\/ledger\/(\d+)$/, async (r, _ids, out) => ({ action: out.body.kind === 'sponsorship' ? 'Edited sponsorship' : 'Edited spending', target: out.body.title, detail: `${fmtRM(out.body.amount)} on ${out.body.date}` })],
  ['POST', /^\/admin\/ledger\/(\d+)\/delete$/, async (r, _ids, out) => ({ action: out.body.kind === 'sponsorship' ? 'Deleted sponsorship' : 'Deleted spending', target: out.body.title, detail: `${fmtRM(out.body.amount)} on ${out.body.date}` })],
  ['POST', /^\/admin\/opening-balance$/, async (r, _ids, out) => ({ action: 'Set the opening balance', detail: `${fmtRM(out.body.amount)} as of ${out.body.date}` })],
  ['POST', /^\/admin\/admins$/, async r => ({ action: 'Added an admin', target: String(r.body?.email ?? '').trim().toLowerCase() })],
  ['POST', /^\/admin\/admins\/remove$/, async r => ({ action: 'Removed an admin', target: String(r.body?.email ?? '').trim().toLowerCase() })],
]

async function recordAudit(req, rule, ids, out) {
  try {
    const { user } = await currentUser(req)
    if (!user) return
    const d = await rule[2](req, ids, out)
    await query('insert into admin_log (admin_id, admin_name, admin_email, action, target, detail) values ($1,$2,$3,$4,$5,$6)', [user.id, user.name, user.email, d.action, d.target ?? null, d.detail ? String(d.detail).slice(0, 300) : null])
  } catch (e) { console.error('activity log failed', e) } // never let logging break the action itself
}

async function activityLog(req) {
  await requireSuperAdmin(req)
  const q = req.query || {}
  const where = ['true'], p = []
  const ph = () => '$' + p.length
  if (q.admin) { p.push(String(q.admin).toLowerCase()); where.push(`lower(admin_email) = ${ph()}`) }
  if (q.before && Number(q.before) > 0) { p.push(Number(q.before)); where.push(`id < ${ph()}`) }
  if (q.q) { p.push(`%${String(q.q).toLowerCase()}%`); const n = ph(); where.push(`(lower(coalesce(target,'')) like ${n} or lower(action) like ${n} or lower(coalesce(detail,'')) like ${n})`) }
  const rows = await query(`select * from admin_log where ${where.join(' and ')} order by id desc limit 51`, p)
  const admins = await query('select admin_email email, max(admin_name) name from admin_log group by admin_email order by max(admin_name)')
  return { data: rows.slice(0, 50).map(r => ({ id: Number(r.id), at: iso(r.at), admin: r.admin_name, email: r.admin_email, action: r.action, target: r.target, detail: r.detail })), more: rows.length > 50, admins }
}

/** req = { method, path ('/me'), headers, query, body }. Returns { status, body }. */
// ---- Rate limiting -------------------------------------------------------------------------------------------
// Counted per client IP and per minute, stored in the database (every request may land on a different server instance).
// Actions that write or cost something are held to a tighter limit than plain reading. If counting fails, the request goes ahead.
// Generous on purpose: several members on the same venue wifi share one IP address.
const LIMIT_READ = 300, LIMIT_WRITE = 60, LIMIT_SENSITIVE = 20
const SENSITIVE = [/^\/register$/, /^\/payments$/, /^\/events\/\d+\/(join|pay)$/, /^\/me\/consent$/, /^\/me\/export$/, /^\/admin\/announcements$/]
const clientIp = req => String(req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '').split(',')[0].trim() || 'unknown'
async function rateLimit(req) {
  const sensitive = SENSITIVE.some(r => r.test(req.path))
  const kind = sensitive ? 's' : req.method === 'GET' ? 'r' : 'w'
  const max = sensitive ? LIMIT_SENSITIVE : kind === 'r' ? LIMIT_READ : LIMIT_WRITE
  try {
    const [row] = await query(`insert into rate_limits (key, window_start, hits)
      values ($1, to_timestamp(floor(extract(epoch from now()) / 60) * 60), 1)
      on conflict (key, window_start) do update set hits = rate_limits.hits + 1 returning hits`, [clientIp(req) + '|' + kind])
    if (Math.random() < 0.01) await query(`delete from rate_limits where window_start < now() - interval '1 hour'`)
    if (row.hits > max) throw new HttpError(429, 'Too many requests. Please wait a minute and try again.')
  } catch (e) { if (e instanceof HttpError) throw e; console.error('rate limit check failed', e.message) }
}

export const rateLimitSettings = { LIMIT_READ, LIMIT_WRITE, LIMIT_SENSITIVE }

export async function handle(req) {
  try {
    await ensureSchema()
    await rateLimit(req)
    let pathMatched = false
    for (const [method, re, fn] of routes) {
      const m = re.exec(req.path)
      if (!m) continue
      pathMatched = true
      if (method !== req.method) continue
      const out = await fn(req, ...m.slice(1))
      const res = out && out.status && out.body ? out : { status: 200, body: out ?? {} }
      const rule = AUDIT.find(a => a[0] === req.method && a[1].test(req.path))
      if (rule && res.status < 400) await recordAudit(req, rule, m.slice(1), res)
      return res
    }
    return pathMatched ? { status: 405, body: { message: 'Method not allowed.' } } : { status: 404, body: { message: 'Not found.' } }
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { message: e.message, ...(e.errors && { errors: e.errors }) } }
    console.error(e)
    return { status: 500, body: { message: 'Server error. Please try again.' } }
  }
}
