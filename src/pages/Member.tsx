import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Shell } from './Auth'
import PaymentPanel, { WhatsAppLinks, usePaymentSettings } from '../components/PaymentPanel'
import { MEMBERSHIP, logout, submitPayment, useMe, type Status } from '../lib/api'
import { fmtDate } from '../lib/format'
import { PageLoading } from '../components/Loading'
import RefreshButton from '../components/RefreshButton'

const Loading = () => <PageLoading text="Loading your membership..." />

export function Pay() {
  const nav = useNavigate()
  const { user, signedIn } = useMe()
  const cfg = usePaymentSettings()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (user === null) return <Navigate to={signedIn ? '/register' : '/login'} />
  if (!user || !cfg) return <Loading />
  if (user.role === 'admin') return <Navigate to="/register" /> // admin without a member profile: join first
  if (user.status === 'awaiting_approval' || user.status === 'active') return <Navigate to="/status" />
  const renewing = user.status === 'expired'

  async function submit() {
    setBusy(true); setErr('')
    try { await submitPayment(); nav('/status') } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <Shell title={renewing ? 'RENEW & PAY' : 'SCAN & PAY'} sub={`${renewing ? 'Renew your membership' : 'Pay now, or later from your status page'}. ${MEMBERSHIP.name}: RM${cfg.price} / ${MEMBERSHIP.per}.`}>
      {user.status === 'rejected' && <p className="mb-4 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">Your last payment was rejected{user.payment?.note ? `: ${user.payment.note}` : ''}. Please pay again and resubmit.</p>}
      <div className="mb-6"><PaymentPanel amount={cfg.price} cfg={cfg} /></div>
      <div className="mb-6"><WhatsAppLinks cfg={cfg} /></div>
      <div className="space-y-4">
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        <button onClick={submit} disabled={busy} className="w-full rounded-full btn-fire py-3.5 font-bold transition hover:scale-[1.02] disabled:opacity-60">{busy ? 'Sending...' : 'I have paid and sent my receipt'}</button>
        {!renewing && <Link to="/status" className="block w-full rounded-full border border-white/25 py-3 text-center font-bold hover:bg-white/10">I will pay later</Link>}
        <p className="text-center text-xs text-white/50">Your 12 months start from the day you pay. Events and other member features unlock once the admin approves your payment.</p>
      </div>
    </Shell>
  )
}

const STEPS = ['Registered', 'Payment submitted', 'Approved']
const rank: Record<Status, number> = { pending_payment: 0, awaiting_approval: 1, active: 2, expired: 2, rejected: 1 }

export function StatusPage() {
  const nav = useNavigate()
  const { user, signedIn } = useMe()
  if (user === null) return <Navigate to={signedIn ? '/register' : '/login'} />
  if (!user) return <Loading />
  if (user.role === 'admin') return <Navigate to="/register" />
  const r = rank[user.status]
  const msg: Record<Status, string> = {
    pending_payment: 'Your account is ready. Pay your membership whenever you like to unlock events and other member features.',
    awaiting_approval: 'Thanks! The admin is verifying your payment.',
    active: 'You are in. Welcome to SSVC!',
    expired: 'Your membership has expired. Renew to keep joining events.',
    rejected: 'Your payment could not be verified. Please resubmit.',
  }
  const daysLeft = user.membership_ends_at ? Math.ceil((new Date(`${user.membership_ends_at}T23:59:59+08:00`).getTime() - Date.now()) / 86_400_000) : null

  return (
    <Shell title={`HI, ${user.name.split(' ')[0].toUpperCase()}`} sub={msg[user.status]} action={<RefreshButton />}>
      {user.member_no && <p className="mb-5 inline-block rounded-full bg-gold/15 px-4 py-1.5 font-mono text-sm font-bold tracking-widest text-gold ring-1 ring-gold/40">MEMBER NO. {user.member_no}</p>}
      {user.status !== 'expired' && (
        <ol className="mb-8 space-y-4">
          {STEPS.map((label, i) => {
            const done = i <= r - (user.status === 'rejected' && i === 1 ? 1 : 0)
            return (
              <li key={label} className="flex items-center gap-4">
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.2 }} className={`grid h-10 w-10 place-items-center rounded-full font-bold ${done ? 'bg-gold text-court' : 'bg-white/10 text-white/50'}`}>{done ? '✔' : i + 1}</motion.span>
                <span className={done ? 'font-semibold' : 'text-white/50'}>{label}</span>
              </li>
            )
          })}
        </ol>
      )}
      {(user.status === 'active' || user.status === 'expired') && user.membership_ends_at && (
        <div className={`mb-6 rounded-2xl p-5 ${user.status === 'active' ? 'bg-gradient-to-br from-gold to-sky text-court shadow-[0_0_50px_rgba(229,37,27,.35)]' : 'bg-white/10'}`}>
          <img src="/logo.jpg" alt="" className="float-right ml-3 h-16 w-16 rounded-xl" />
          <div className="font-display text-3xl">SSVC MEMBER CARD</div>
          <div className="text-lg font-bold">{user.name}</div>
          {user.member_no && <div className="font-mono text-sm font-bold tracking-widest">{user.member_no}</div>}
          <div className="text-sm opacity-80">{user.status === 'active' ? 'Valid until' : 'Expired on'} {fmtDate(user.membership_ends_at)}{user.status === 'active' && daysLeft !== null && daysLeft <= 30 ? ` (${daysLeft} day${daysLeft === 1 ? '' : 's'} left)` : ''}</div>
        </div>
      )}
      {user.status === 'rejected' && user.payment?.note && <p className="mb-6 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">Admin note: {user.payment.note}</p>}
      <div className="flex flex-wrap gap-3">
        {user.status === 'active' && <Link to="/events" className="flex-1 rounded-full bg-gold py-3 text-center font-bold text-court">See events</Link>}
        {(user.status === 'pending_payment' || user.status === 'rejected' || user.status === 'expired') && <Link to="/pay" className="flex-1 rounded-full btn-fire py-3 text-center font-bold">{user.status === 'expired' ? 'Renew membership' : 'Go to payment'}</Link>}
        <button onClick={async () => { await logout(); nav('/') }} className="flex-1 rounded-full border border-white/25 py-3 font-bold hover:bg-white/10">Log out</button>
      </div>
    </Shell>
  )
}
