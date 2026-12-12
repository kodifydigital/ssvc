import { useCallback, useEffect, useState } from 'react'
import { confirmDialog } from '../components/Dialog'
import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import PaymentPanel, { WhatsAppLinks, usePaymentSettings } from '../components/PaymentPanel'
import { events, joinEvent, leaveEvent, payEvent, useMe, type EventItem } from '../lib/api'
import type { PaymentSettings } from '../lib/api'
import { fmtDateTime, fmtMoney } from '../lib/format'
import { LoadingBlock } from '../components/Loading'
import RefreshButton from '../components/RefreshButton'
import RefreshOverlay, { RefreshBar } from '../components/RefreshOverlay'
import { useManualRefresh } from '../lib/useAutoRefresh'

function EventCard({ ev, cfg, onChange }: { ev: EventItem; cfg: PaymentSettings; onChange: (e: EventItem) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const my = ev.my
  const pct = Math.min(100, Math.round((ev.holding / ev.capacity) * 100))

  async function run(fn: () => Promise<EventItem>) {
    setBusy(true); setErr('')
    try { onChange(await fn()) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  const leave = async (paid: boolean) => {
    if (paid && !await confirmDialog({ tone: 'danger', title: 'Leave this event?', subject: ev.title, message: 'You have already paid. The admin will refund you if you leave.', confirmLabel: 'Leave event', cancelLabel: 'Stay' })) return
    void run(() => leaveEvent(ev.id))
  }

  const joinLabel = ev.spots_left === 0 ? `Join waiting list (${ev.waitlist} waiting)` : "I'm joining"
  const btn = 'rounded-full px-6 py-2.5 font-bold transition hover:scale-105 disabled:opacity-60'

  return (
    <motion.article initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} className="rounded-[2rem] border-t-2 border-gold/60 bg-gradient-to-br from-white/[.09] to-spike/15 p-6 ring-1 ring-gold/25 backdrop-blur-xl md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-4xl leading-tight md:text-5xl">{ev.title}</h2>
          <p className="mt-1 font-semibold text-gold">{fmtDateTime(ev.starts_at)}</p>
          <p className="text-white/70">{ev.venue}</p>
        </div>
        <div className="rounded-2xl bg-gold px-5 py-2 text-center text-court"><div className="font-display text-4xl leading-none">{fmtMoney(ev.fee)}</div><div className="text-xs font-bold uppercase tracking-widest">per person</div></div>
      </div>

      {ev.description && <p className="mt-4 whitespace-pre-line text-white/80">{ev.description}</p>}

      <div className="mt-5">
        <div className="mb-1 flex justify-between text-sm text-white/70"><span>{ev.holding} of {ev.capacity} places taken</span><span>{ev.waitlist > 0 ? `${ev.waitlist} on waiting list` : ev.spots_left > 0 ? `${ev.spots_left} left` : 'Full'}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${pct >= 100 ? 'btn-fire' : 'bg-gold'}`} style={{ width: `${pct}%` }} /></div>
      </div>
      {ev.fee > 0 && <p className="mt-3 text-sm text-white/60">Pay by <b className="text-white/90">{fmtDateTime(ev.payment_deadline)}</b> (5PM the day before). If we have not received your payment by then, your place goes to the waiting list and other people get priority.</p>}

      <div className="mt-6 border-t border-white/10 pt-5">
        {(!my || my.status === 'cancelled') && (
          <div>
            {my?.status === 'cancelled' && <p className="mb-3 text-white/70">You said you are not joining this event.{my.refund_needed ? ' The admin will refund your payment.' : ''}</p>}
            <div className="flex flex-wrap gap-3">
              <button disabled={busy || my?.refund_needed} onClick={() => run(() => joinEvent(ev.id))} className={`${btn} btn-fire`}>{my ? 'Join after all' : joinLabel}</button>
              {!my && <button disabled={busy} onClick={() => run(() => leaveEvent(ev.id))} className={`${btn} border border-white/30 hover:bg-white/10`}>Not joining</button>}
            </div>
          </div>
        )}

        {my?.status === 'reserved' && (
          <div className="space-y-4">
            <p className="rounded-2xl bg-gold/15 px-4 py-3 ring-1 ring-gold/40">Your place is held. Please pay <b>{fmtMoney(ev.fee)}</b> by <b>{my.pay_by ? fmtDateTime(my.pay_by) : fmtDateTime(ev.payment_deadline)}</b>.</p>
            {my.note && <p className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">Admin note: {my.note}</p>}
            <PaymentPanel amount={ev.fee} cfg={cfg} />
            <WhatsAppLinks cfg={cfg} />
            <button disabled={busy} onClick={() => run(() => payEvent(ev.id))} className={`${btn} w-full btn-fire`}>{busy ? 'Sending...' : 'I have paid and sent my receipt'}</button>
            <button disabled={busy} onClick={() => leave(false)} className="text-sm text-white/60 underline hover:text-white">I can not make it</button>
          </div>
        )}

        {my?.status === 'payment_submitted' && (
          <div className="space-y-3">
            <p className="rounded-2xl bg-sky/15 px-4 py-3 ring-1 ring-sky/40">Payment sent. Your place is held while the admin checks it.</p>
            <button disabled={busy} onClick={() => leave(true)} className="text-sm text-white/60 underline hover:text-white">I can not make it</button>
          </div>
        )}

        {my?.status === 'confirmed' && (
          <div className="space-y-3">
            <p className="rounded-2xl bg-emerald-400/15 px-4 py-3 text-emerald-200 ring-1 ring-emerald-400/40">✔ You are in{ev.fee > 0 ? ', payment confirmed' : ''}. See you there!</p>
            <button disabled={busy} onClick={() => leave(ev.fee > 0)} className="text-sm text-white/60 underline hover:text-white">I can not make it</button>
          </div>
        )}

        {my?.status === 'waitlisted' && (
          <div className="space-y-3">
            <p className="rounded-2xl bg-white/10 px-4 py-3">You are <b>#{my.waitlist_position}</b> on the waiting list. We will notify you if a place opens up.</p>
            <button disabled={busy} onClick={() => leave(false)} className="text-sm text-white/60 underline hover:text-white">Leave the waiting list</button>
          </div>
        )}

        {err && <p role="alert" className="mt-3 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      </div>
    </motion.article>
  )
}

export default function Events() {
  const { user, signedIn } = useMe()
  const cfg = usePaymentSettings()
  const [items, setItems] = useState<EventItem[] | null>(null)
  const [err, setErr] = useState('')
  const active = user?.status === 'active'
  const load = useCallback(() => events().then(setItems).catch(x => setErr((x as Error).message)), [])
  useEffect(() => { if (!active) return; load(); const t = setInterval(load, 60_000); return () => clearInterval(t) }, [load, active])
  useManualRefresh(load, active)

  if (user === null) return <Navigate to={signedIn ? '/register' : '/login'} />
  if (user?.role === 'admin') return <Navigate to="/register" />

  return (
    <div className="relative min-h-screen overflow-hidden px-5 pb-20 pt-28">
      <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-sky/25 blur-3xl" />
      <div className="absolute -right-24 top-[40rem] h-96 w-96 rounded-full bg-spike/25 blur-3xl" />
      <RefreshBar />
      <div className="relative mx-auto max-w-3xl">
        <div className="flex items-start justify-between gap-3"><h1 className="font-display text-6xl md:text-8xl">CLUB <span className="text-gold">EVENTS</span></h1>{active && <RefreshButton className="mt-3" />}</div>
        <p className="mb-8 mt-1 text-white/65">Tell us if you are joining. Places are limited, and payment is due before 5PM the day before.</p>

        <RefreshOverlay>
        {user && user.status !== 'active' && (
          <div className="mb-6 rounded-2xl bg-spike/20 px-5 py-4 text-spike">
            {user.status === 'expired' ? 'Your membership has expired.' : 'Your membership is not active yet.'} Pay your membership to unlock events. <Link to={user.status === 'awaiting_approval' ? '/status' : '/pay'} className="font-bold underline">{user.status === 'expired' ? 'Renew now' : user.status === 'awaiting_approval' ? 'See your status' : 'Complete payment'}</Link>
          </div>
        )}

        {err && <p role="alert" className="mb-4 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        {user && !active ? null : !items || !cfg ? <LoadingBlock text="Loading events..." /> : items.length === 0 ? (
          <p className="rounded-3xl bg-white/5 p-12 text-center text-white/60">No upcoming events right now. You will get a notification when the club posts one.</p>
        ) : (
          <div className="space-y-6">{items.map(ev => <EventCard key={ev.id} ev={ev} cfg={cfg} onChange={u => setItems(list => (list ?? []).map(x => (x.id === u.id ? u : x)))} />)}</div>
        )}
        </RefreshOverlay>
      </div>
    </div>
  )
}
