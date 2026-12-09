import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import AdminEvents from './AdminEvents'
import {
  adminApprove, adminMembers, adminReject, adminStats, hasToken, login, logout, paymentSettings, saveSettings, useMe,
  type Member, type PaymentSettings, type Stats, type Status,
} from '../lib/api'

const LABEL: Record<Status, string> = { pending_payment: 'Unpaid', awaiting_approval: 'Needs review', active: 'Active', expired: 'Expired', rejected: 'Rejected' }
const yn = (v: boolean | null | undefined, yes: string, no: string) => (v === null || v === undefined ? '-' : v ? yes : no)
const COLOR: Record<Status, string> = {
  pending_payment: 'bg-white/10 text-white/70', awaiting_approval: 'bg-gold text-court', active: 'bg-emerald-400/20 text-emerald-300', expired: 'bg-white/10 text-white/50', rejected: 'bg-spike/20 text-spike',
}

export function AdminLogin() {
  const nav = useNavigate()
  const [err, setErr] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try {
      const u = await login(String(f.get('email')), String(f.get('password')))
      if (u.role !== 'admin') { await logout(); throw new Error('This account is not an admin.') }
      nav('/admin')
    } catch (x) { setErr((x as Error).message) }
  }
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-[2rem] border-t-2 border-gold/60 bg-gradient-to-br from-white/[.09] to-spike/15 p-8 ring-1 ring-gold/25 shadow-[0_0_60px_rgba(229,37,27,.2)]">
        <img src="/logo.jpg" alt="SSVC logo" className="h-20 w-20 rounded-2xl" />
        <h1 className="font-display text-5xl">ADMIN <span className="text-gold">CONSOLE</span></h1>
        <input name="email" type="email" required placeholder="Admin email" className="input" />
        <input name="password" type="password" required placeholder="Password" className="input" />
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        <button className="btn-fire w-full rounded-full py-3 font-bold">Sign in</button>
      </form>
    </div>
  )
}

export function AdminDashboard() {
  const nav = useNavigate()
  const { user } = useMe()
  const [tab, setTab] = useState<'review' | 'all' | 'events' | 'settings'>('review')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [stats, setStats] = useState<Stats | null>(null)
  const [pending, setPending] = useState<Member[]>([])
  const [list, setList] = useState<Member[]>([])
  const [err, setErr] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const isAdmin = user?.role === 'admin'

  const loadSummary = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([adminStats(), adminMembers('', 'awaiting_approval')])
      setStats(s); setPending(p)
    } catch (x) { setErr((x as Error).message) }
  }, [])

  useEffect(() => { if (isAdmin) void loadSummary() }, [isAdmin, loadSummary])
  useEffect(() => { if (isAdmin) paymentSettings().then(c => setPrice(c.price)).catch(() => undefined) }, [isAdmin])
  useEffect(() => {
    if (!isAdmin || tab !== 'all') return
    const t = setTimeout(() => { adminMembers(q, filter).then(setList).catch(x => setErr((x as Error).message)) }, 250)
    return () => clearTimeout(t)
  }, [isAdmin, tab, q, filter, stats])

  if (!hasToken() || user === null || (user && !isAdmin)) return <Navigate to="/admin/login" />
  if (!user) return null

  async function act(m: Member, kind: 'approve' | 'reject') {
    setErr('')
    try {
      if (kind === 'approve') {
        if (m.status !== 'awaiting_approval' && !window.confirm(`Mark ${m.name} as paid and approve? Their 12 months start today.`)) return
        await adminApprove(m.id)
      }
      else {
        const note = window.prompt(`Reject ${m.name}'s payment? Optional note for the member:`)
        if (note === null) return
        await adminReject(m.id, note.trim() || undefined)
      }
      await loadSummary()
    } catch (x) { setErr((x as Error).message) }
  }

  const cards = stats && ([
    ['Needs review', stats.needs_review, 'text-gold'], [`Active members${stats.expired ? ` (${stats.expired} expired)` : ''}`, stats.active, 'text-emerald-300'],
    ['Total sign-ups', stats.total, 'text-sky'], ['Membership revenue (RM)', stats.revenue, 'text-spike'], ['Event revenue (RM)', stats.event_revenue, 'text-spike'],
  ] as const)

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-8 flex items-center justify-between border-b border-gold/25 pb-5">
        <Link to="/" className="flex items-center gap-2"><img src="/logo.jpg" alt="" className="h-12 w-12 rounded-lg shadow-[0_0_24px_rgba(229,37,27,.5)]" /><span className="font-display text-3xl">ADMIN <span className="text-gold">CONSOLE</span></span></Link>
        <button onClick={async () => { await logout(); nav('/admin/login') }} className="rounded-full border border-white/25 px-5 py-2 text-sm font-bold hover:bg-white/10">Log out</button>
      </header>

      {err && <p role="alert" className="mb-4 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards?.map(([l, n, c], i) => (
          <motion.div key={l} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-5 ring-1 ring-gold/15">
            <div className={`font-display text-6xl ${c}`}>{n}</div><div className="text-sm text-white/60">{l}</div>
          </motion.div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {([['review', `Payments to review (${pending.length})`], ['all', 'All members'], ['events', 'Events'], ['settings', 'Payment settings']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-5 py-2 text-sm font-bold transition ${tab === k ? 'btn-fire text-white' : 'bg-white/10 hover:bg-white/20'}`}>{l}</button>
        ))}
      </div>

      {tab === 'events' ? <AdminEvents onChanged={loadSummary} /> : tab === 'settings' ? <SettingsPanel onSaved={setPrice} /> : tab === 'review' ? (
        <div className="space-y-3">
          {pending.length === 0 && <p className="rounded-3xl bg-gradient-to-br from-white/[.06] to-spike/10 p-10 text-center ring-1 ring-gold/15 text-white/60">All caught up. No payments waiting for review.</p>}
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
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email or phone" className="input max-w-sm" />
            <select value={filter} onChange={e => setFilter(e.target.value as Status | 'all')} className="input max-w-48">
              <option value="all">All statuses</option>
              {(Object.keys(LABEL) as Status[]).map(s => <option key={s} value={s}>{LABEL[s]}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto rounded-3xl ring-1 ring-white/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/10 text-xs uppercase tracking-widest text-white/60">
                <tr>{['Name', 'Email', 'Phone', 'IC number', 'Gender', 'Birthday', 'Status', 'Valid until', ''].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
              </thead>
              <tbody>
                {list.map(m => (
                  <Fragment key={m.id}>
                  <tr className="border-t border-white/10">
                    <td className="px-4 py-3 font-semibold">{m.name}</td><td className="px-4 py-3">{m.email}</td><td className="px-4 py-3">{m.phone}</td><td className="px-4 py-3 font-mono">{m.ic_number ?? '-'}</td>
                    <td className="px-4 py-3">{m.gender}</td><td className="px-4 py-3">{m.birthday}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-3 py-1 text-xs font-bold ${COLOR[m.status]}`}>{LABEL[m.status]}</span></td>
                    <td className="px-4 py-3">{m.membership_ends_at ?? '-'}</td>
                    <td className="space-x-3 whitespace-nowrap px-4 py-3"><button onClick={() => setOpen(open === m.id ? null : m.id)} className="text-xs text-gold hover:underline">{open === m.id ? 'Hide' : 'Details'}</button>{m.status === 'active' ? <button onClick={() => act(m, 'reject')} className="text-xs text-spike hover:underline">Revoke</button> : <button onClick={() => act(m, 'approve')} className="text-xs font-bold text-emerald-300 hover:underline">Mark paid and approve</button>}</td>
                  </tr>
                  {open === m.id && (
                    <tr className="bg-white/[.03]"><td colSpan={9} className="px-4 py-4">
                      <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                        {([
                          ['Played volleyball before', yn(m.has_played, 'Pernah', 'Tidak pernah')], ['Preferred positions', m.positions?.length ? m.positions.join(', ') : '-'],
                          ['Played in tournaments', yn(m.played_tournament, 'Pernah', 'Tidak pernah')], ['Other club / team experience', m.other_club_experience || '-'],
                          ['Reason for joining', m.join_reason || '-'], ['Ready for regular training', yn(m.ready_training, 'Ya', 'Tidak')],
                          ['Ready for tournaments for SSVC', yn(m.ready_tournament, 'Ya', 'Tidak')],
                        ] as const).map(([k, v]) => <div key={k}><dt className="text-xs uppercase tracking-widest text-white/50">{k}</dt><dd>{v}</dd></div>)}
                      </dl>
                    </td></tr>
                  )}
                  </Fragment>
                ))}
                {list.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-white/50">No members found.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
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
    if (!window.confirm('Remove the payment QR? Members will see a sample QR until you upload a new one.')) return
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

  if (!cfg) return <p className="text-white/60">{msg?.text ?? 'Loading...'}</p>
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
