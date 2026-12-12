import { useEffect, useState, type FormEvent } from 'react'
import { confirmDialog } from '../components/Dialog'
import { adminAdd, adminRemove, adminTeam, ApiError, type AdminPerson } from '../lib/api'
import { LoadingBlock, Spinner } from '../components/Loading'
import { useAutoRefresh } from '../lib/useAutoRefresh'

/** Super admin only: add or remove the people who can use the admin console. */
export default function AdminAdmins() {
  const [team, setTeam] = useState<AdminPerson[] | null>(null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  useEffect(() => { adminTeam().then(setTeam).catch(x => setErr((x as Error).message)) }, [])
  useAutoRefresh(() => adminTeam().then(setTeam).catch(() => undefined))

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(''); setOk('')
    try {
      setTeam(await adminAdd(email.trim()))
      setOk(`${email.trim().toLowerCase()} can now use the admin console once they have an account.`)
      setEmail('')
    } catch (x) { setErr(x instanceof ApiError && x.errors.email ? x.errors.email[0] : (x as Error).message) } finally { setBusy(false) }
  }

  async function remove(p: AdminPerson) {
    if (!await confirmDialog({ tone: 'danger', title: 'Remove this admin?', subject: p.email, message: 'They lose access to the admin console straight away. They stay a member if they have a club profile.', confirmLabel: 'Remove admin' })) return
    setErr(''); setOk('')
    try { setTeam(await adminRemove(p.email)); setOk(`${p.email} is no longer an admin.`) } catch (x) { setErr((x as Error).message) }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={add} className="rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-5 ring-1 ring-gold/15 sm:p-6">
        <h2 className="font-display text-3xl">ADD AN ADMIN</h2>
        <p className="mb-4 mt-1 text-sm text-white/65">Enter their email. They then create an SSVC account with that same email on the normal <b>Join now</b> page, and log in at the admin page. Admins can manage members, payments and events, but cannot add other admins.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="off" maxLength={254} className="input flex-1" aria-label="New admin email" />
          <button disabled={busy} className="btn-fire flex items-center justify-center gap-2 rounded-full px-7 py-3 font-bold transition hover:scale-105 disabled:opacity-60">{busy && <Spinner size={16} />}Add admin</button>
        </div>
        {err && <p role="alert" className="mt-3 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        {ok && <p role="status" className="mt-3 rounded-xl bg-emerald-400/20 px-4 py-2 text-sm text-emerald-300">{ok}</p>}
      </form>

      {!team ? (err ? null : <LoadingBlock text="Loading admins..." />) : (
        <ul className="divide-y divide-white/10 overflow-hidden rounded-3xl bg-white/[.04] ring-1 ring-white/10">
          {team.map(p => (
            <li key={p.email} className="flex flex-wrap items-center gap-3 px-5 py-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-spike to-gold font-display text-2xl text-white">{(p.name ?? p.email).trim().charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{p.name ?? p.email}</div>
                {p.name && <div className="truncate text-sm text-white/55">{p.email}</div>}
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${p.super ? 'bg-gold text-court' : 'bg-white/10 text-white/80'}`}>{p.super ? 'Super admin' : 'Admin'}</span>
              {!p.joined && <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/60">Waiting for them to sign up</span>}
              {!p.super && <button onClick={() => remove(p)} className="rounded-full bg-spike/15 px-4 py-1.5 text-xs font-bold text-spike transition hover:bg-spike/25">Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
