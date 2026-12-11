import { useEffect, useState } from 'react'
import { adminActivity, type ActivityItem } from '../lib/api'
import { LoadingBlock, Spinner } from '../components/Loading'
import Select from '../components/Select'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const when = (t: string) => new Date(t).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const TONE = (a: string) => /^(Rejected|Removed|Cancelled)/.test(a) ? 'bg-spike/20 text-[#ff9a90]' : /^(Approved|Created|Added|Marked refund)/.test(a) ? 'bg-emerald-400/15 text-emerald-300' : 'bg-white/10 text-white/80'

/** Super admin only: a record of what each admin did, newest first. */
export default function AdminActivity() {
  const [rows, setRows] = useState<ActivityItem[] | null>(null)
  const [more, setMore] = useState(false)
  const [admins, setAdmins] = useState<{ email: string; name: string | null }[]>([])
  const [admin, setAdmin] = useState('all')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      setBusy(true); setErr('')
      adminActivity({ admin: admin === 'all' ? undefined : admin, q: q.trim() || undefined })
        .then(r => { if (live) { setRows(r.data); setMore(r.more); setAdmins(r.admins) } })
        .catch(x => live && setErr((x as Error).message)).finally(() => live && setBusy(false))
    }, q ? 300 : 0)
    return () => { live = false; clearTimeout(t) }
  }, [admin, q])

  useAutoRefresh(() => {
    if (busy || (rows?.length ?? 0) > 50) return // do not disturb someone who has scrolled to older entries
    return adminActivity({ admin: admin === 'all' ? undefined : admin, q: q.trim() || undefined }).then(r => { setRows(r.data); setMore(r.more); setAdmins(r.admins) }).catch(() => undefined)
  })

  async function loadMore() {
    if (!rows?.length) return
    setBusy(true)
    try { const r = await adminActivity({ admin: admin === 'all' ? undefined : admin, q: q.trim() || undefined, before: rows[rows.length - 1].id }); setRows([...rows, ...r.data]); setMore(r.more) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (err && !rows) return <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p>
  if (!rows) return <LoadingBlock text="Loading activity..." />
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search action, member, event or detail" aria-label="Search activity" className="input sm:max-w-sm sm:flex-1" />
        <Select label="Filter by admin" value={admin} onChange={setAdmin} className="w-full sm:w-64" options={[{ value: 'all', label: 'All admins' }, ...admins.map(a => ({ value: a.email, label: a.name || a.email }))]} />
      </div>
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      <section className={`card overflow-hidden rounded-3xl transition ${busy ? 'opacity-70' : ''}`} aria-label="Admin activity">
        {rows.length === 0 ? <p className="px-5 py-12 text-center text-white/50">No activity recorded yet. Actions admins take from now on will appear here.</p> : (
          <ul className="divide-y divide-white/[.07]">
            {rows.map(r => (
              <li key={r.id} className="flex flex-col gap-1.5 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${TONE(r.action)}`}>{r.action}</span>{r.target && <span className="truncate font-bold">{r.target}</span>}</div>
                  {r.detail && <div className="mt-1 truncate text-xs text-white/55" title={r.detail}>{r.detail}</div>}
                </div>
                <div className="shrink-0 text-xs text-white/55 sm:text-right"><div className="font-bold text-white/80">{r.admin || r.email}</div><div>{when(r.at)}</div></div>
              </li>
            ))}
          </ul>
        )}
        {more && <div className="border-t border-white/[.07] p-3 text-center"><button onClick={loadMore} disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-2 text-sm font-bold hover:bg-white/20">{busy && <Spinner size={14} />}Show older</button></div>}
      </section>
    </div>
  )
}
