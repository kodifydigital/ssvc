// Event places, payment deadline and waiting list (port of the original Laravel EventRegistrations service).
//  - Joining takes a place if one is free ("reserved", or "confirmed" for free events), otherwise the waiting list.
//  - A reserved member must pay by the deadline (5PM the day before). An admin then checks the payment.
//  - Unpaid at the deadline: back of the waiting list, behind everyone who was waiting. The next person gets the place.
//  - After the deadline a freed place is held for the next person for PROMOTION_WINDOW_HOURS.
import { tx as rawTx, HttpError } from './db.js'
import { queuePush, withOutbox } from './push.js'
import { dayOf, deadlineFor, fmtWhen, PROMOTION_WINDOW_HOURS, today } from './time.js'

export const HOLDING = ['reserved', 'payment_submitted', 'confirmed']
const HOLD_SQL = `('reserved','payment_submitted','confirmed')`

export { deadlineFor }
export const isOpen = ev => ev.status === 'published' && Date.now() < new Date(ev.starts_at).getTime()
const abort = (cond, status, msg) => { if (cond) throw new HttpError(status, msg) }

async function lock(q, id) {
  const [ev] = await q('select * from events where id=$1 for update', [id])
  abort(!ev, 404, 'Event not found.')
  return ev
}
const tx = fn => withOutbox(() => rawTx(fn))
const one = async (q, sql, p) => (await q(sql, p))[0]
const holding = async (q, id) => (await one(q, `select count(*)::int n from event_registrations where event_id=$1 and status in ${HOLD_SQL}`, [id])).n
const notice = async (q, userId, kind, title, body, eventId) => {
  await q('insert into notifications (user_id,kind,title,body,event_id) values ($1,$2,$3,$4,$5)', [userId, kind, title, body, eventId])
  queuePush(userId, { title, body, url: '/events' })
}

export function payBy(ev, now = new Date()) {
  if (now < new Date(ev.payment_deadline)) return new Date(ev.payment_deadline)
  const w = new Date(now.getTime() + PROMOTION_WINDOW_HOURS * 3600e3)
  return w > new Date(ev.starts_at) ? new Date(ev.starts_at) : w
}

/** Give free places to the waiting list. People who never lost a place go first; lapsed payers go last. */
async function fill(q, ev, actingUserId = null) {
  while ((await holding(q, ev.id)) < ev.capacity) {
    const next = await one(q, `select r.* from event_registrations r where r.event_id=$1 and r.status='waitlisted'
      order by r.lapsed, r.waitlisted_at, r.id limit 1`, [ev.id])
    if (!next) return
    const free = Number(ev.fee) <= 0
    const by = free ? null : payBy(ev)
    await q(`update event_registrations set status=$2, pay_by=$3, waitlisted_at=null where id=$1`, [next.id, free ? 'confirmed' : 'reserved', by])
    if (next.user_id !== actingUserId) {
      await notice(q, next.user_id, 'spot_open', `A place opened up: ${ev.title}`,
        free ? `You now have a place in "${ev.title}".`
          : `A place opened up in "${ev.title}". It is held for you: please pay RM${Number(ev.fee).toFixed(2)} by ${fmtWhen(by)}.`, ev.id)
    }
  }
}

async function applyRules(q, ev) {
  const lapsed = await q(`select * from event_registrations where event_id=$1 and status='reserved' and pay_by < now()`, [ev.id])
  for (const r of lapsed) {
    await q(`update event_registrations set status='waitlisted', waitlisted_at=now(), lapsed=true, pay_by=null where id=$1`, [r.id])
  }
  await fill(q, ev)
  for (const r of lapsed) {
    const now = await one(q, 'select status from event_registrations where id=$1', [r.id])
    if (now.status === 'waitlisted') {
      await notice(q, r.user_id, 'moved_to_waitlist', `Moved to the waiting list: ${ev.title}`,
        `We did not receive your payment for "${ev.title}" by the deadline, so your place went to the waiting list. If a place opens up we will let you know.`, ev.id)
    }
  }
}

/** Apply deadline and waiting-list rules to one event. Safe to call as often as you like. */
export const sync = eventId => tx(async q => {
  const ev = await lock(q, eventId)
  if (isOpen(ev)) await applyRules(q, ev)
})

export async function join(eventId, user) {
  await sync(eventId)
  return tx(async q => {
    const ev = await lock(q, eventId)
    abort(!isOpen(ev), 422, 'This event is no longer open for sign-up.')
    abort(user.role !== 'member', 403, 'Only members can join events.')
    const ok = user.status === 'active' && user.membership_ends_at && user.membership_ends_at >= dayOf(ev.starts_at)
    abort(!ok, 422, 'You need an active membership on the day of the event to join.')

    const reg = await one(q, 'select * from event_registrations where event_id=$1 and user_id=$2', [ev.id, user.id])
    abort(reg && reg.status !== 'cancelled', 422, 'You have already responded to this event.')
    abort(reg?.refund_needed && !reg.refunded_at, 422, 'Please wait until the admin has settled your refund before joining again.')

    if (reg) {
      await q(`update event_registrations set status='waitlisted', amount=$2, waitlisted_at=now(), lapsed=false, pay_by=null, reference=null, note=null,
        refund_needed=false, refunded_at=null, reviewed_by=null, reviewed_at=null where id=$1`, [reg.id, ev.fee])
    } else {
      await q(`insert into event_registrations (event_id,user_id,status,amount,waitlisted_at) values ($1,$2,'waitlisted',$3,now())`, [ev.id, user.id, ev.fee])
    }
    await fill(q, ev, user.id)
  })
}

const cancelReg = (q, r) => q(`update event_registrations set refund_needed = (refund_needed or status in ('payment_submitted','confirmed')),
  status='cancelled', pay_by=null, waitlisted_at=null where id=$1`, [r.id])

export async function leave(eventId, user) {
  await sync(eventId)
  return tx(async q => {
    const ev = await lock(q, eventId)
    abort(Date.now() >= new Date(ev.starts_at).getTime(), 422, 'This event has already started.')
    const reg = await one(q, 'select * from event_registrations where event_id=$1 and user_id=$2', [ev.id, user.id])
    if (!reg) { // answering "no" before ever joining
      await q(`insert into event_registrations (event_id,user_id,status,amount) values ($1,$2,'cancelled',$3)`, [ev.id, user.id, ev.fee])
      return
    }
    abort(reg.status === 'cancelled', 422, 'You have already said you are not joining.')
    await cancelReg(q, reg)
    await fill(q, ev, user.id)
  })
}

/** Member says "I have paid and sent the receipt on WhatsApp". An admin still has to check it. */
export async function submitPayment(eventId, user) {
  await sync(eventId)
  return tx(async q => {
    const ev = await lock(q, eventId)
    abort(!isOpen(ev), 422, 'This event is no longer open.')
    const reg = await one(q, 'select * from event_registrations where event_id=$1 and user_id=$2', [ev.id, user.id])
    abort(!reg, 422, 'You are not signed up for this event.')
    abort(reg.status === 'waitlisted', 422, 'You are on the waiting list. You can pay once a place is offered to you.')
    abort(reg.status !== 'reserved', 422, 'There is nothing to pay for this event right now.')
    await q(`update event_registrations set status='payment_submitted', note=null where id=$1`, [reg.id])
  })
}

export const approve = (regId, admin) => tx(async q => {
  const reg = await one(q, 'select * from event_registrations where id=$1 for update', [regId])
  abort(!reg, 404, 'Registration not found.')
  abort(reg.status !== 'payment_submitted', 422, 'There is no submitted payment to approve.')
  await q(`update event_registrations set status='confirmed', pay_by=null, note=null, reviewed_by=$2, reviewed_at=now() where id=$1`, [regId, admin.id])
  const ev = await one(q, 'select title from events where id=$1', [reg.event_id])
  await notice(q, reg.user_id, 'payment_approved', `Payment approved: ${ev.title}`, `Your payment for "${ev.title}" is confirmed. Your place is secured. See you there!`, reg.event_id)
})

/** Payment could not be verified: the member gets another chance to pay. */
export const reject = (regId, admin, note) => tx(async q => {
  const reg = await one(q, 'select * from event_registrations where id=$1 for update', [regId])
  abort(!reg, 404, 'Registration not found.')
  abort(reg.status !== 'payment_submitted', 422, 'There is no submitted payment to reject.')
  const ev = await one(q, 'select * from events where id=$1', [reg.event_id])
  await q(`update event_registrations set status='reserved', pay_by=$2, note=$3, reviewed_by=$4, reviewed_at=now() where id=$1`, [regId, payBy(ev), note || null, admin.id])
  await notice(q, reg.user_id, 'payment_rejected', `Payment not verified: ${ev.title}`, `We could not verify your payment for "${ev.title}".${note ? ' Note: ' + note + '.' : ''} Please pay again by ${fmtWhen(payBy(ev))} to keep your place.`, ev.id)
})

/** Admin removes a participant. */
export const remove = regId => tx(async q => {
  const reg = await one(q, 'select * from event_registrations where id=$1', [regId])
  abort(!reg, 404, 'Registration not found.')
  abort(reg.status === 'cancelled', 422, 'Already cancelled.')
  const ev = await lock(q, reg.event_id)
  await cancelReg(q, reg)
  const refund = reg.status === 'payment_submitted' || reg.status === 'confirmed' || reg.refund_needed
  await notice(q, reg.user_id, 'removed', `Removed from ${ev.title}`, `The club admin removed you from "${ev.title}".${refund ? ' Your payment will be refunded.' : ''}`, ev.id)
  if (isOpen(ev)) await fill(q, ev)
})

/** After an admin raises capacity: gives the new places to the waiting list. */
export const refill = eventId => tx(async q => {
  const ev = await lock(q, eventId)
  if (isOpen(ev)) await fill(q, ev)
})

/** Cancel the whole event and tell everyone who had signed up. */
export const cancelEvent = eventId => tx(async q => {
  const ev = await lock(q, eventId)
  abort(ev.status === 'cancelled', 422, 'This event is already cancelled.')
  await q(`update events set status='cancelled' where id=$1`, [ev.id])
  const regs = await q(`select * from event_registrations where event_id=$1 and status in ('reserved','payment_submitted','confirmed','waitlisted')`, [ev.id])
  for (const r of regs) {
    await cancelReg(q, r)
    const refund = r.status === 'payment_submitted' || r.status === 'confirmed' || r.refund_needed
    await notice(q, r.user_id, 'event_cancelled', `Event cancelled: ${ev.title}`, `"${ev.title}" on ${fmtWhen(ev.starts_at)} has been cancelled.${refund ? ' Your payment will be refunded.' : ''}`, ev.id)
  }
})

/** Run the deadline rules on every open event (used by the cron). */
export async function syncAll() {
  const { query } = await import('./db.js')
  const open = await query(`select id from events where status='published' and starts_at > now()`)
  for (const e of open) await sync(e.id)
  await remindAll().catch(() => undefined)
  await remindRenewals().catch(() => undefined)
  return open.length
}

/** Reminds members who hold a place but have not paid, within 24 hours of the payment deadline. Each registration is reminded once. */
export const remindAll = () => withOutbox(async () => {
  const { query } = await import('./db.js')
  // Claim first (atomic), so two overlapping runs never send the same reminder twice.
  const due = await query(`update event_registrations r set reminded_at = now()
    from events e
    where e.id = r.event_id and e.status = 'published' and e.starts_at > now() and e.fee > 0
      and r.status = 'reserved' and r.reminded_at is null
      and r.pay_by = e.payment_deadline and r.pay_by > now() and r.pay_by <= now() + interval '24 hours'
    returning r.user_id, r.event_id, r.pay_by, e.title, e.fee`)
  for (const d of due) {
    const title = `Pay soon to keep your place: ${d.title}`
    const body = `Your place in "${d.title}" is held until ${fmtWhen(d.pay_by)}. Please pay RM${Number(d.fee).toFixed(2)} before then, or it goes to the waiting list.`
    await query('insert into notifications (user_id,kind,title,body,event_id) values ($1,$2,$3,$4,$5)', [d.user_id, 'payment_reminder', title, body, d.event_id])
    queuePush(d.user_id, { title, body, url: '/events' })
  }
  return due.length
})

export const RENEWAL_NOTICE_DAYS = 14

/**
 * Membership renewal notices (each sent once per membership year):
 *  - within 14 days before the membership ends: "ends on <date>"
 *  - after it has ended (up to a week later): "expired, renew to keep joining events"
 */
export const remindRenewals = () => withOutbox(async () => {
  const { query } = await import('./db.js')
  const t = today()
  const ending = await query(`update users set renewal_notice_for = membership_ends_at
    where role = 'member' and status = 'active' and membership_ends_at >= $1::date and membership_ends_at <= $1::date + $2::int
      and renewal_notice_for is distinct from membership_ends_at
    returning id, to_char(membership_ends_at, 'FMDD FMMon YYYY') ends`, [t, RENEWAL_NOTICE_DAYS])
  for (const u of ending) {
    const title = 'Your SSVC membership ends soon'
    const body = `Your membership is valid until ${u.ends}. Once it ends, open the app and renew to keep joining events.`
    await query('insert into notifications (user_id,kind,title,body) values ($1,$2,$3,$4)', [u.id, 'renewal_soon', title, body])
    queuePush(u.id, { title, body, url: '/status' })
  }
  const ended = await query(`update users set expired_notice_for = membership_ends_at
    where role = 'member' and status = 'active' and membership_ends_at < $1::date and membership_ends_at >= $1::date - 7
      and expired_notice_for is distinct from membership_ends_at
    returning id`, [t])
  for (const u of ended) {
    const title = 'Your SSVC membership has expired'
    const body = 'Renew in the app to keep joining club events.'
    await query('insert into notifications (user_id,kind,title,body) values ($1,$2,$3,$4)', [u.id, 'renewal_expired', title, body])
    queuePush(u.id, { title, body, url: '/status' })
  }
  return { ending: ending.length, ended: ended.length }
})
