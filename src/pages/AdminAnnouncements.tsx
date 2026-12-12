import { useEffect, useState, type FormEvent } from 'react'
import { confirmDialog } from '../components/Dialog'
import { adminAnnouncements, adminSendAnnouncement, ApiError, type Announcement } from '../lib/api'
import { LoadingBlock, Spinner } from '../components/Loading'
import { useAutoRefresh } from '../lib/useAutoRefresh'

type Info = { all: number; active: number; with_push: number }

/** Send a message to members: it arrives as a push notification on their phones and stays in their notifications list in the app. */
export default function AdminAnnouncements() {
  const [data, setData] = useState<{ list: Announcement[]; info: Info } | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<'all' | 'active'>('all')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const [fieldErr, setFieldErr] = useState<Record<string, string[]>>({})
  const load = () => adminAnnouncements().then(r => setData({ list: r.data, info: r.audience })).catch(x => setErr((x as Error).message))
  useEffect(() => { void load() }, [])
  useAutoRefresh(() => adminAnnouncements().then(r => setData({ list: r.data, info: r.audience })).catch(() => undefined))

  const count = data ? (audience === 'all' ? data.info.all : data.info.active) : 0

  async function send(e: FormEvent) {
    e.preventDefault()
    setErr(''); setOk(''); setFieldErr({})
    if (!await confirmDialog({ tone: 'info', title: 'Send announcement?', subject: title.trim(), subjectNote: `To ${count} member${count === 1 ? '' : 's'} (${audience === 'all' ? 'all members' : 'active members'})`, message: 'Each member gets a phone alert and a notice in the app. It cannot be taken back once sent.', confirmLabel: `Send to ${count}` })) return
    setBusy(true)
    try {
      const a = await adminSendAnnouncement({ title, body, audience })
      setOk(`Sent to ${a.recipients} member${a.recipients === 1 ? '' : 's'}. ${a.devices} phone${a.devices === 1 ? '' : 's'} received the push; everyone sees it in the app's notifications.`)
      setTitle(''); setBody(''); await load()
    } catch (x) { if (x instanceof ApiError && x.errors) setFieldErr(x.errors); setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (!data) return err ? <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p> : <LoadingBlock text="Loading announcements..." />
  const label = 'mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60'
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <form onSubmit={send} className="card h-fit space-y-4 rounded-3xl p-5" noValidate>
        <h3 className="font-display text-2xl">NEW ANNOUNCEMENT</h3>
        <label className="block"><span className={label}>Title</span>
          <input value={title} onChange={e => setTitle(e.target.value)} maxLength={60} placeholder="e.g. No training this Friday" className="input" />
          {fieldErr.title && <span role="alert" className="mt-1 block text-xs font-semibold text-[#ff9a90]">{fieldErr.title[0]}</span>}</label>
        <label className="block"><span className={label}>Message</span>
          <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={500} rows={5} placeholder="What do members need to know?" className="input resize-y" />
          <span className="mt-1 flex justify-between text-xs text-white/50"><span>{fieldErr.body ? <span role="alert" className="font-semibold text-[#ff9a90]">{fieldErr.body[0]}</span> : 'The push shows the first 160 characters; the app shows it all.'}</span><span>{body.length}/500</span></span></label>
        <fieldset><legend className={label}>Send to</legend>
          <div className="grid gap-2">
            {([['all', 'All members', data.info.all], ['active', 'Active members only', data.info.active]] as const).map(([v, text, n]) => (
              <label key={v} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ring-1 transition ${audience === v ? 'bg-gold/10 ring-gold/60' : 'ring-white/15 hover:bg-white/5'}`}>
                <span className="flex items-center gap-3"><input type="radio" name="audience" checked={audience === v} onChange={() => setAudience(v)} className="accent-[#f5b82e]" />{text}</span><span className="text-white/60">{n}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-white/50">{data.info.with_push} of {data.info.all} members have switched on push notifications; the rest see it inside the app.</p>
        </fieldset>
        {err && !Object.keys(fieldErr).length && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        {ok && <p role="status" className="rounded-xl bg-emerald-400/15 px-4 py-2 text-sm text-emerald-200">{ok}</p>}
        <button disabled={busy || !count} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Send to {count} member{count === 1 ? '' : 's'}</button>
      </form>

      <section className="card overflow-hidden rounded-3xl" aria-label="Sent announcements">
        <h3 className="px-5 py-4 font-display text-2xl">SENT</h3>
        {data.list.length === 0 ? <p className="border-t border-white/[.07] px-5 py-10 text-center text-white/50">Nothing sent yet.</p> : (
          <ul className="divide-y divide-white/[.07] border-t border-white/[.07]">
            {data.list.map(a => (
              <li key={a.id} className="px-5 py-4">
                <div className="flex items-start justify-between gap-3"><div className="font-bold">{a.title}</div><div className="shrink-0 text-xs text-white/50">{new Date(a.created_at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div></div>
                <p className="mt-1 whitespace-pre-line text-sm text-white/75">{a.body}</p>
                <div className="mt-2 text-xs text-white/50">{a.audience === 'active' ? 'Active members' : 'All members'} · {a.recipients} member{a.recipients === 1 ? '' : 's'} · {a.devices} push · by {a.sent_by ?? 'admin'}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
