import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { confirmDialog, askDialog } from '../components/Dialog'
import { SignIn } from '@clerk/react'
import { clerkAppearance } from '../lib/clerk'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import AdminEvents from './AdminEvents'
import AdminAdmins from './AdminAdmins'
import AdminReports from './AdminReports'
import AdminFunds from './AdminFunds'
import AdminAnnouncements from './AdminAnnouncements'
import AdminActivity from './AdminActivity'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import RefreshButton from '../components/RefreshButton'
import RefreshOverlay, { RefreshBar } from '../components/RefreshOverlay'
import LoginSwitch from '../components/LoginSwitch'
import Select from '../components/Select'
import { LoadingBlock, PageLoading, Skeleton, Spinner } from '../components/Loading'
import {
  adminApprove, adminMembers, adminReject, adminStats, logout, paymentSettings, saveSettings, useMe,
  type Member, type PaymentSettings, type Stats, type Status,
} from '../lib/api'

const LABEL: Record<Status, string> = { pending_payment: 'Unpaid', awaiting_approval: 'Needs review', active: 'Active', expired: 'Expired', rejected: 'Rejected' }
const fmtIc = (ic?: string | null) => (ic && /^\d{12}$/.test(ic) ? `${ic.slice(0, 6)}-${ic.slice(6, 8)}-${ic.slice(8)}` : ic || '-')
const fmtShort = (d?: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '-')
const yn = (v: boolean | null | undefined, yes: string, no: string) => (v === null || v === undefined ? '-' : v ? yes : no)
const COLOR: Record<Status, string> = {
  pending_payment: 'bg-white/10 text-white/70', awaiting_approval: 'bg-gold text-court', active: 'bg-emerald-400/20 text-emerald-300', expired: 'bg-white/10 text-white/50', rejected: 'bg-spike/20 text-spike',
}

export function AdminLogin() {
  const { user, signedIn, loaded } = useMe()
  if (!loaded || (signedIn && user === undefined)) return <PageLoading />
  if (user?.admin) return <Navigate to="/admin" />
  return (
    <div className="grid min-h-screen place-items-center px-5 py-10">
      <div className="admin-login w-full max-w-sm space-y-4 text-center">
        <img src="/logo.jpg" alt="SSVC logo" className="mx-auto h-20 w-20 rounded-2xl" />
        <h1 className="font-display text-5xl">ADMIN <span className="text-gold">CONSOLE</span></h1>
        {signedIn ? (
          <div className="space-y-4 rounded-2xl bg-spike/15 p-6 ring-1 ring-spike/40">
            <p>This account is not an admin. Admin access is given by the super admin.</p>
            <Link to={user?.role === 'member' ? '/status' : '/register'} className="block w-full rounded-full border border-white/25 py-3 font-bold hover:bg-white/10">Go to the member area</Link>
            <button onClick={() => void logout()} className="btn-fire w-full rounded-full py-3 font-bold">Sign out and use another account</button>
          </div>
        ) : <div className="text-left"><LoginSwitch mode="admin" /><SignIn routing="hash" forceRedirectUrl="/admin" appearance={clerkAppearance} /><p className="mt-4 text-center text-sm"><Link to="/forgot-password?as=admin" className="font-bold text-gold hover:underline">Forgot your password?</Link></p></div>}
      </div>
    </div>
  )
}

export function AdminDashboard() {
  const nav = useNavigate()
  const { user } = useMe()
  const [tab, setTab] = useState<'review' | 'all' | 'events' | 'announce' | 'funds' | 'reports' | 'settings' | 'admins' | 'activity'>('review')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Status | 'all' | 'expiring'>('all')
  const [stats, setStats] = useState<Stats | null>(null)
  const [pending, setPending] = useState<Member[]>([])
  const [list, setList] = useState<Member[] | null>(null)
  const [loadingList, setLoadingList] = useState(false)
  const [summaryLoaded, setSummaryLoaded] = useState(false)
  const [err, setErr] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const isAdmin = !!user?.admin

  const loadSummary = useCallback(async (silent = false) => {
    try {
      const [s, p] = await Promise.all([adminStats(), adminMembers('', 'awaiting_approval')])
      setStats(s); setPending(p)
    } catch (x) { if (!silent) setErr((x as Error).message) } finally { setSummaryLoaded(true) }
  }, [])
  const listArgs = useRef({ q, filter })
  listArgs.current = { q, filter }
  const refreshList = useCallback(() => adminMembers(listArgs.current.q, listArgs.current.filter).then(setList).catch(() => undefined), [])

  useEffect(() => { if (isAdmin) void loadSummary(true) }, [isAdmin, loadSummary, tab]) // also reloads the counts whenever another menu item is opened
  useAutoRefresh(() => Promise.all([loadSummary(true), tab === 'all' ? refreshList() : undefined]), isAdmin)
  useEffect(() => { if (isAdmin) paymentSettings().then(c => setPrice(c.price)).catch(() => undefined) }, [isAdmin])
  useEffect(() => {
    if (!isAdmin || tab !== 'all') return
    const t = setTimeout(() => { setLoadingList(true); adminMembers(q, filter).then(setList).catch(x => setErr((x as Error).message)).finally(() => setLoadingList(false)) }, 250)
    return () => clearTimeout(t)
  }, [isAdmin, tab, q, filter])

  if (user === null || (user && !isAdmin)) return <Navigate to="/admin/login" />
  if (!user) return <PageLoading text="Opening the admin console..." />

  async function act(m: Member, kind: 'approve' | 'reject') {
    setErr('')
    try {
      const who = { subject: m.name, subjectNote: [m.member_no, m.email].filter(Boolean).join(' · ') }
      if (kind === 'approve') {
        const review = m.status === 'awaiting_approval'
        if (!await confirmDialog({ ...who, tone: 'success', title: review ? 'Approve this member?' : 'Mark as paid and approve?', confirmLabel: review ? 'Approve member' : 'Mark as paid',
          message: review ? 'Their 12 months start today and they are notified. Make sure you have checked their payment.' : 'No payment was submitted through the app. Use this only if you received the money another way. Their 12 months start today.' })) return
        await adminApprove(m.id)
      }
      else {
        const revoke = m.status === 'active'
        const note = await askDialog({ ...who, tone: 'danger', title: revoke ? 'Revoke membership?' : 'Reject this payment?', confirmLabel: revoke ? 'Revoke membership' : 'Reject payment',
          message: revoke ? 'Their membership ends now. They are told their payment could not be verified and need to pay again to rejoin events.' : 'They are told their payment could not be verified and can pay again.',
          input: { label: 'Note for the member', placeholder: 'For example: the amount did not match', optional: true } })
        if (note === null) return
        await adminReject(m.id, note || undefined)
      }
      await Promise.all([loadSummary(), tab === 'all' ? refreshList() : undefined])
    } catch (x) { setErr((x as Error).message) }
  }

  const cards = stats && ([
    ['Needs review', stats.needs_review, 'text-gold'], [`Active members${stats.expired ? ` (${stats.expired} expired)` : ''}`, stats.active, 'text-emerald-300'],
    ['Total sign-ups', stats.total, 'text-sky'], ['Membership revenue (RM)', stats.revenue, 'text-spike'], ['Event revenue (RM)', stats.event_revenue, 'text-spike'],
  ] as const)

  const TABS = [
    ['review', 'Payments to review', 'M3 10h18M7 15h2m4 0h4M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', pending.length],
    ['all', 'All members', 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0', 0],
    ['events', 'Events', 'M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 0],
    ['announce', 'Announcements', 'M4 13v-2a1 1 0 0 1 1-1h3l7-4v12l-7-4H5a1 1 0 0 1-1-1zM18 9a4 4 0 0 1 0 6', 0],
    ['funds', 'Sponsorship & spending', 'M12 3v18m4-14H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H8', 0],
    ['reports', 'Reports', 'M4 20V10m6 10V4m6 16v-7m6 7H2', 0],
    ['settings', 'Payment settings', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z', 0],
  ] as const
  const NAV = user.super ? [...TABS, ['admins', 'Admins', 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3zM9 12l2 2 4-4', 0] as const, ['activity', 'Activity log', 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', 0] as const] : TABS
  const TITLE = { review: 'Payments to review', all: 'All members', events: 'Events', announce: 'Announcements', funds: 'Sponsorship & spending', reports: 'Reports', settings: 'Payment settings', admins: 'Admins', activity: 'Activity log' }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/" className="flex shrink-0 items-center gap-3 px-5 py-5"><img src="/logo.jpg" alt="" className="h-11 w-11 rounded-xl shadow-[0_0_24px_rgba(229,37,27,.5)]" /><span className="font-display text-2xl leading-6">ADMIN<br /><span className="text-gold">CONSOLE</span></span></Link>
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 pb-2" aria-label="Admin menu">
        {NAV.map(([k, label, icon, badge]) => (
          <button key={k} onClick={() => { setTab(k); setMenu(false) }} aria-current={tab === k ? 'page' : undefined}
            className={`flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm font-bold transition [@media(min-height:760px)]:py-3 ${tab === k ? 'btn-fire text-white' : 'text-white/75 hover:bg-white/10'}`}>
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            <span className="flex-1">{label}</span>
            {badge > 0 && <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${tab === k ? 'bg-white/25' : 'bg-gold text-court'}`}>{badge}</span>}
          </button>
        ))}
      </nav>
      <div className="m-3 shrink-0 space-y-3 rounded-2xl bg-white/[.06] p-4 ring-1 ring-white/10">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-spike to-gold font-display text-2xl text-white">{user.name.trim().charAt(0).toUpperCase()}</span>
          <div className="min-w-0"><div className="truncate text-sm font-bold">{user.name}</div><div className="truncate text-xs text-white/55">{user.email}</div><div className="mt-0.5 text-[11px] font-bold uppercase tracking-widest text-gold">{user.super ? 'Super admin' : 'Admin'}</div></div>
        </div>
        <Link to={user.role === 'member' ? '/status' : '/register'} className="block w-full rounded-full bg-white/10 py-2.5 text-center text-sm font-bold transition hover:bg-white/20">{user.role === 'member' ? 'Switch to member view' : 'Join the club as a member'}</Link>
        <button onClick={async () => { await logout(); nav('/admin/login') }} className="flex w-full items-center justify-center gap-2 rounded-full border border-white/25 py-2.5 text-sm font-bold transition hover:bg-white/10">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>Log out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-gold/20 bg-court-2/80 backdrop-blur-xl lg:block">{sidebar}</aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-court/80 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link to="/" className="flex items-center gap-2"><img src="/logo.jpg" alt="" className="h-9 w-9 rounded-lg" /><span className="font-display text-xl">ADMIN <span className="text-gold">CONSOLE</span></span></Link>
        <button onClick={() => setMenu(true)} aria-label="Open menu" className="relative grid h-10 w-10 place-items-center rounded-full bg-white/10">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          {pending.length > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-gold" />}
        </button>
      </header>
      <AnimatePresence>
        {menu && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 lg:hidden" onClick={() => setMenu(false)}>
            <motion.aside initial={{ x: -288 }} animate={{ x: 0 }} exit={{ x: -288 }} transition={{ type: 'tween', duration: 0.2 }} onClick={e => e.stopPropagation()} className="h-full w-72 max-w-[85vw] border-r border-gold/20 bg-court-2">{sidebar}</motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

    <RefreshBar />
    <main className="mx-auto max-w-6xl px-5 py-8">
      <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6"><h1 className="font-display text-4xl sm:text-5xl">{TITLE[tab].toUpperCase()}</h1>{tab !== 'settings' && <RefreshButton />}</div>
      <RefreshOverlay>

      {err && <p role="alert" className="mb-4 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

      <div className="-mx-5 mb-6 flex snap-x gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:mb-8 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5">
        {!cards && Array.from({ length: 5 }, (_, i) => <div key={i} className="min-w-[8.5rem] shrink-0 rounded-3xl bg-white/[.05] p-4 ring-1 ring-white/10 sm:min-w-0 sm:p-5"><Skeleton className="mb-3 h-12 w-20" /><Skeleton className="h-3 w-28" /></div>)}
        {cards?.map(([l, n, c], i) => (
          <motion.div key={l} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="min-w-[8.5rem] shrink-0 snap-start rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-4 ring-1 ring-gold/15 sm:min-w-0 sm:p-5">
            <div className={`font-display text-4xl sm:text-6xl ${c}`}>{n}</div><div className="text-xs text-white/60 sm:text-sm">{l}</div>
          </motion.div>
        ))}
      </div>

      {tab === 'activity' && user.super ? <AdminActivity /> : tab === 'admins' && user.super ? <AdminAdmins /> : tab === 'events' ? <AdminEvents onChanged={loadSummary} /> : tab === 'announce' ? <AdminAnnouncements /> : tab === 'funds' ? <AdminFunds /> : tab === 'reports' ? <AdminReports /> : tab === 'settings' ? <SettingsPanel onSaved={setPrice} /> : tab === 'review' ? (
        <div className="space-y-3">
          {!summaryLoaded && <LoadingBlock text="Loading payments..." />}
          {summaryLoaded && pending.length === 0 && <p className="rounded-3xl bg-gradient-to-br from-white/[.06] to-spike/10 p-10 text-center ring-1 ring-gold/15 text-white/60">All caught up. No payments waiting for review.</p>}
          <AnimatePresence>
            {pending.map(m => (
              <motion.div key={m.id} layout exit={{ opacity: 0, x: 80 }} className="flex flex-wrap items-center gap-4 rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-5 ring-1 ring-gold/15">
                <div className="min-w-48 flex-1">
                  <div className="text-lg font-bold">{m.name}</div>
                  <div className="text-sm text-white/60">{m.email} · {m.phone}</div>
                </div>
                <div className="text-sm">
                  <div className="font-display text-3xl text-gold">RM{price ?? '...'}</div>
                  <div className="text-white/60">Annual membership</div>
                </div>
                <div className="min-w-40 text-sm text-white/70">
                  Says the receipt was sent on WhatsApp. Check it there, then approve.
                </div>
                <div className="flex gap-2">
                  <button onClick={() => act(m, 'approve')} className="rounded-full bg-emerald-400 px-5 py-2 text-sm font-bold text-court transition hover:scale-105">Approve</button>
                  <button onClick={() => act(m, 'reject')} className="rounded-full bg-spike/20 px-5 py-2 text-sm font-bold text-spike transition hover:bg-spike/30">Reject</button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap gap-3">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, member no., email or phone" className="input max-w-sm" />
            <Select label="Filter by status" value={filter} onChange={setFilter} className="w-full sm:w-56" options={[{ value: 'all', label: 'All statuses' }, { value: 'expiring', label: 'Expiring in 30 days' }, ...(Object.keys(LABEL) as Status[]).map(k => ({ value: k, label: LABEL[k] }))]} />
          </div>
          <div className="overflow-hidden rounded-3xl border-t border-gold/30 bg-gradient-to-br from-white/[.06] to-spike/[.07] ring-1 ring-white/10">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-xs font-bold uppercase tracking-widest text-white/50">
              <span>{list ? `${list.length} member${list.length === 1 ? '' : 's'}` : 'Members'}</span>
              {loadingList && list && <Spinner size={16} className="text-gold" />}
            </div>
            {!list ? <LoadingBlock text="Loading members..." className="rounded-none bg-transparent ring-0" /> : (
            <div>
            <table className="w-full table-fixed text-left text-sm">
              <thead className="text-[11px] uppercase tracking-widest text-white/45">
                <tr>
                  <th className="px-4 py-3 font-bold">Member</th>
                  <th className="hidden px-3 py-3 font-bold md:table-cell md:w-36">Phone</th>
                  <th className="hidden px-3 py-3 font-bold xl:table-cell xl:w-24">Gender</th>
                  <th className="hidden w-40 px-3 py-3 font-bold sm:table-cell">Status</th>
                  <th className="hidden px-3 py-3 font-bold xl:table-cell xl:w-32">Valid until</th>
                  <th className="w-[8.5rem] px-3 py-3 sm:w-44"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className={loadingList ? 'opacity-60 transition' : 'transition'}>
                {list.map(m => (
                  <Fragment key={m.id}>
                  <tr className="border-t border-white/[.07] transition hover:bg-white/[.04]">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-spike to-gold font-display text-xl text-white">{m.name.trim().charAt(0).toUpperCase()}</span>
                        <div className="min-w-0">
                          <div className="truncate font-bold" title={m.name}>{m.name}</div>
                          <div className="truncate text-xs text-white/55" title={m.email}>{m.email}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {m.member_no && <span className="rounded-full bg-gold/15 px-2 py-0.5 font-mono text-[11px] font-bold text-gold">{m.member_no}</span>}
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold sm:hidden ${COLOR[m.status]}`}>{LABEL[m.status]}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden truncate px-3 py-3.5 text-white/85 md:table-cell">{m.phone}</td>
                    <td className="hidden px-3 py-3.5 xl:table-cell"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${m.gender === 'Female' ? 'bg-pink-400/15 text-pink-200' : 'bg-sky/15 text-sky'}`}>{m.gender === 'Female' ? 'Female' : m.gender === 'Male' ? 'Male' : '-'}</span></td>
                    <td className="hidden px-3 py-3.5 sm:table-cell"><span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${COLOR[m.status]}`}>{LABEL[m.status]}</span>{m.approved_by && <div className="mt-1 truncate text-[11px] text-white/50" title={`Approved by ${m.approved_by.name}`}>by {m.approved_by.name}</div>}</td>
                    <td className="hidden px-3 py-3.5 text-white/80 xl:table-cell">{fmtShort(m.membership_ends_at)}</td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button onClick={() => setOpen(open === m.id ? null : m.id)} className="rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-bold text-white/80 transition hover:bg-white/10">{open === m.id ? 'Hide' : 'Details'}</button>
                        {m.status === 'active'
                          ? <button onClick={() => act(m, 'reject')} className="rounded-full bg-spike/15 px-3.5 py-1.5 text-xs font-bold text-spike transition hover:bg-spike/25">Revoke</button>
                          : <button onClick={() => act(m, 'approve')} className="rounded-full bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-court transition hover:scale-105">Approve</button>}
                      </div>
                    </td>
                  </tr>
                  {open === m.id && (
                    <tr className="bg-black/20"><td colSpan={6} className="px-5 py-5">
                      <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                        {([
                          ['IC number', fmtIc(m.ic_number)], ['Date of birth', fmtShort(m.birthday)],
                          ['Phone', m.phone || '-'], ['Gender', m.gender === 'Male' ? 'Lelaki (Male)' : m.gender === 'Female' ? 'Perempuan (Female)' : '-'],
                          ['Membership valid until', fmtShort(m.membership_ends_at)], ['Events attended', String(m.events_attended ?? 0)],
                          ['Played volleyball before', yn(m.has_played, 'Pernah', 'Tidak pernah')], ['Preferred positions', m.positions?.length ? m.positions.join(', ') : '-'],
                          ['Played in tournaments', yn(m.played_tournament, 'Pernah', 'Tidak pernah')], ['Other club / team experience', m.other_club_experience || '-'],
                          ['Reason for joining', m.join_reason || '-'], ['Ready for regular training', yn(m.ready_training, 'Ya', 'Tidak')],
                          ['Ready for tournaments for SSVC', yn(m.ready_tournament, 'Ya', 'Tidak')],
                          ['Membership approved by', m.approved_by ? `${m.approved_by.name} (${m.approved_by.email}), ${new Date(m.approved_by.at).toLocaleString('en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}` : '-'],
                        ] as const).map(([k, v]) => <div key={k}><dt className="mb-0.5 text-[11px] font-bold uppercase tracking-widest text-gold/80">{k}</dt><dd className="text-white/90">{v}</dd></div>)}
                      </dl>
                    </td></tr>
                  )}
                  </Fragment>
                ))}
                {list.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-white/50">No members found.</td></tr>}
              </tbody>
            </table>
            </div>
            )}
          </div>
        </div>
      )}
      </RefreshOverlay>
    </main>
    </div>
  )
}

function SettingsPanel({ onSaved }: { onSaved: (price: number) => void }) {
  const [cfg, setCfg] = useState<PaymentSettings | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => { paymentSettings().then(setCfg).catch(x => setMsg({ ok: false, text: (x as Error).message })) }, [])

  async function removeQr() {
    if (!await confirmDialog({ tone: 'danger', title: 'Remove the payment QR?', message: 'Members will see a sample QR until you upload a new one.', confirmLabel: 'Remove QR' })) return
    const f = new FormData()
    f.set('remove_qr', '1')
    setBusy(true); setMsg(null)
    try { setCfg(await saveSettings(f)); setPreview(null); setMsg({ ok: true, text: 'QR removed.' }) } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } finally { setBusy(false) }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    if (!(f.get('qr') as File)?.size) f.delete('qr')
    setBusy(true); setMsg(null)
    try {
      const saved = await saveSettings(f)
      setCfg(saved); onSaved(saved.price); setPreview(null); form.reset()
      setMsg({ ok: true, text: 'Saved. Members now see these details on the payment page.' })
    } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } finally { setBusy(false) }
  }

  if (!cfg) return msg ? <p className="text-white/60">{msg.text}</p> : <LoadingBlock text="Loading settings..." />
  const shown = preview ?? cfg.qr_url
  return (
    <form onSubmit={submit} className="grid gap-8 rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-6 ring-1 ring-gold/15 md:grid-cols-[18rem_1fr]">
      <div className="text-center">
        <div className="grid aspect-square place-items-center rounded-2xl bg-white p-3">
          {shown ? <img src={shown} alt="Payment QR" className="max-h-full max-w-full" /> : <span className="text-sm text-court/60">No QR uploaded yet</span>}
        </div>
        {cfg.qr_url && <button type="button" disabled={busy} onClick={removeQr} className="mt-3 text-sm text-spike hover:underline">Remove QR</button>}
      </div>
      <div className="space-y-4">
        <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Yearly membership price (RM)</span>
          <input name="price" type="number" min="0" step="0.01" required defaultValue={cfg.price} className="input" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Bank QR image (JPG, PNG or WebP, max 2 MB)</span>
          <input name="qr" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null) }} className="input file:mr-3 file:rounded-full file:border-0 file:bg-gold file:px-4 file:py-1 file:font-bold file:text-court" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Bank name</span>
          <input name="bank_name" defaultValue={cfg.bank_name ?? ''} className="input" placeholder="Maybank" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Account name</span>
          <input name="account_name" defaultValue={cfg.account_name ?? ''} className="input" placeholder="SSVC" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Note for members</span>
          <input name="note" defaultValue={cfg.note ?? ''} className="input" placeholder="Please add your name in the payment reference" /></label>
        <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="mb-1 text-xs font-bold uppercase tracking-widest text-white/60">WhatsApp links for receipts (shown to members)</p>
          <p className="mb-3 text-xs text-white/50">Use a wa.me, wa.link or chat.whatsapp.com link, e.g. https://wa.me/60123456789. Leave blank to hide.</p>
          {[0, 1].map(i => (
            <div key={i} className="mb-3 grid gap-3 sm:grid-cols-[10rem_1fr]">
              <input name={`whatsapp_${i + 1}_label`} defaultValue={cfg.whatsapp_slots[i]?.label ?? ''} className="input" placeholder={i === 0 ? 'Treasurer' : 'Committee'} maxLength={60} />
              <input name={`whatsapp_${i + 1}_url`} defaultValue={cfg.whatsapp_slots[i]?.url ?? ''} className="input" placeholder="https://wa.me/60123456789" inputMode="url" />
            </div>
          ))}
        </div>
        {msg && <p role="alert" className={`rounded-xl px-4 py-2 text-sm ${msg.ok ? 'bg-emerald-400/20 text-emerald-300' : 'bg-spike/20 text-spike'}`}>{msg.text}</p>}
        <button disabled={busy} className="btn-fire rounded-full px-8 py-3 font-bold transition hover:scale-105 disabled:opacity-60">{busy ? 'Saving...' : 'Save settings'}</button>
      </div>
    </form>
  )
}
