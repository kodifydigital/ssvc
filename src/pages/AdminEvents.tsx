import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { confirmDialog, askDialog } from '../components/Dialog'
import {
  adminAttendance, adminCancelEvent, adminCreateEvent, adminEvents, adminRegAction, adminRegistrations, adminUpdateEvent,
  type EventInput, type EventItem, type RegStatus, type Registration,
} from '../lib/api'
import { fmtDateTime, fmtMoney, toInputValue } from '../lib/format'
import { LoadingBlock } from '../components/Loading'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const LABEL: Record<RegStatus, string> = {
  reserved: 'Reserved, unpaid', payment_submitted: 'Needs review', confirmed: 'Confirmed', waitlisted: 'Waiting list', cancelled: 'Not joining',
}
const COLOR: Record<RegStatus, string> = {
  reserved: 'bg-white/10 text-white/80', payment_submitted: 'bg-gold text-court', confirmed: 'bg-emerald-400/20 text-emerald-300',
  waitlisted: 'bg-sky/20 text-sky', cancelled: 'bg-white/5 text-white/40',
}
const label = 'mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60'

function EventForm({ initial, onSaved, onCancel }: { initial?: EventItem; onSaved: (e: EventItem) => void; onCancel: () => void }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body: EventInput = {
      title: String(f.get('title')).trim(), description: String(f.get('description')).trim(), venue: String(f.get('venue')).trim(),
      starts_at: String(f.get('starts_at')), capacity: Number(f.get('capacity')), fee: Number(f.get('fee')),
    }
    setBusy(true); setErr('')
    try { onSaved(initial ? await adminUpdateEvent(initial.id, body) : await adminCreateEvent(body)) } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-3xl bg-white/5 p-6 ring-1 ring-gold/40 sm:grid-cols-2">
      <h3 className="font-display text-3xl sm:col-span-2">{initial ? 'EDIT EVENT' : 'NEW EVENT'}</h3>
      <label className="sm:col-span-2"><span className={label}>Event name</span><input name="title" required maxLength={150} defaultValue={initial?.title} className="input" placeholder="Friday Fun Game" /></label>
      <label><span className={label}>Date and time</span><input name="starts_at" type="datetime-local" required defaultValue={initial ? toInputValue(initial.starts_at) : ''} className="input" /></label>
      <label><span className={label}>Venue</span><input name="venue" required maxLength={150} defaultValue={initial?.venue} className="input" placeholder="Court address" /></label>
      <label><span className={label}>Places (max people)</span><input name="capacity" type="number" min={1} max={1000} required defaultValue={initial?.capacity ?? 12} className="input" /></label>
      <label><span className={label}>Fee per person (RM, 0 = free)</span><input name="fee" type="number" min={0} step="0.01" required defaultValue={initial?.fee ?? 10} className="input" /></label>
      <label className="sm:col-span-2"><span className={label}>Details</span><textarea name="description" rows={4} maxLength={2000} defaultValue={initial?.description ?? ''} className="input" placeholder="What to bring, skill level, rules..." /></label>
      <p className="text-sm text-white/60 sm:col-span-2">Payment is due by <b>5PM the day before</b> the event. {initial ? '' : 'Every registered member is notified as soon as you create the event.'}</p>
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike sm:col-span-2">{err}</p>}
      <div className="flex gap-3 sm:col-span-2">
        <button disabled={busy} className="btn-fire rounded-full px-8 py-3 font-bold transition hover:scale-105 disabled:opacity-60">{busy ? 'Saving...' : initial ? 'Save changes' : 'Create and notify members'}</button>
        <button type="button" onClick={onCancel} className="rounded-full border border-white/25 px-6 py-3 font-bold hover:bg-white/10">Close</button>
      </div>
    </form>
  )
}

function Participants({ ev, onChanged }: { ev: EventItem; onChanged: () => void }) {
  const [rows, setRows] = useState<Registration[] | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => { adminRegistrations(ev.id).then(setRows).catch(x => setErr((x as Error).message)) }, [ev.id])
  useEffect(load, [load])
  useAutoRefresh(() => adminRegistrations(ev.id).then(setRows).catch(() => undefined))

  async function act(r: Registration, action: 'approve' | 'reject' | 'remove' | 'refunded') {
    setErr('')
    let note: string | undefined
    const who = { subject: r.member.name, subjectNote: r.member.email }
    if (action === 'reject') { const n = await askDialog({ ...who, tone: 'danger', title: 'Reject this payment?', message: 'They are told the payment could not be verified.', confirmLabel: 'Reject payment', input: { label: 'Note for the member', optional: true } }); if (n === null) return; note = n || undefined }
    if (action === 'remove' && !await confirmDialog({ ...who, tone: 'danger', title: 'Remove from this event?', confirmLabel: 'Remove', message: r.refund_needed || r.status === 'confirmed' || r.status === 'payment_submitted' ? 'They have paid, so a refund will be flagged.' : 'They lose their place.' })) return
    try { await adminRegAction(r.id, action, note); load(); onChanged() } catch (x) { setErr((x as Error).message) }
  }

  async function mark(r: Registration, attended: boolean) {
    setErr('')
    try { const u = await adminAttendance(r.id, r.attended === attended ? null : attended); setRows(rs => rs && rs.map(x => (x.id === u.id ? u : x))) } catch (x) { setErr((x as Error).message) }
  }

  if (!rows) return err ? <p className="text-white/60">{err}</p> : <LoadingBlock text="Loading participants..." />
  const started = new Date(ev.starts_at) <= new Date()
  const confirmed = rows.filter(r => r.status === 'confirmed')
  const came = confirmed.filter(r => r.attended === true).length
  const shown = rows.filter(r => r.status !== 'cancelled' || r.refund_needed || r.refunded)
  const declined = rows.length - shown.length
  return (
    <div>
      {err && <p role="alert" className="mb-3 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      {confirmed.length > 0 && <p className="mb-3 text-sm text-white/70">{started ? <>Attendance: <b className="text-emerald-300">{came}</b> of {confirmed.length} confirmed came.</> : 'You can tick who came once the event has started.'}</p>}
      <div className="overflow-x-auto rounded-2xl ring-1 ring-white/10">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/10 text-xs uppercase tracking-widest text-white/60"><tr>{['Member', 'Status', 'Payment', 'Pay by', ''].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id} className="border-t border-white/10 align-top">
                <td className="px-4 py-3"><div className="font-semibold">{r.member.name}</div><div className="text-white/60">{r.member.email} · {r.member.phone}</div></td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${COLOR[r.status]}`}>{LABEL[r.status]}{r.waitlist_position ? ` #${r.waitlist_position}` : ''}</span>
                  {r.lapsed && r.status === 'waitlisted' && <div className="mt-1 text-xs text-white/50">did not pay in time</div>}
                  {r.refund_needed && <div className="mt-1 text-xs font-bold text-spike">Refund RM{r.amount} due</div>}
                  {r.refunded && <div className="mt-1 text-xs text-emerald-300">Refunded</div>}
                </td>
                <td className="px-4 py-3 text-white/80">
                  {r.status === 'payment_submitted' ? <span>Says the receipt was sent on WhatsApp</span> : <span className="text-white/40">-</span>}
                </td>
                <td className="px-4 py-3 text-white/70">{r.pay_by && r.status === 'reserved' ? fmtDateTime(r.pay_by) : '-'}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {r.status === 'payment_submitted' && <><button onClick={() => act(r, 'approve')} className="rounded-full bg-emerald-400 px-4 py-1.5 text-xs font-bold text-court">Approve</button><button onClick={() => act(r, 'reject')} className="rounded-full bg-spike/20 px-4 py-1.5 text-xs font-bold text-spike">Reject</button></>}
                    {r.refund_needed && <button onClick={() => act(r, 'refunded')} className="rounded-full bg-gold px-4 py-1.5 text-xs font-bold text-court">Mark refunded</button>}
                    {r.status === 'confirmed' && started && (
                      <span className="inline-flex overflow-hidden rounded-full ring-1 ring-white/20" role="group" aria-label={`Attendance for ${r.member.name}`}>
                        <button onClick={() => mark(r, true)} aria-pressed={r.attended === true} className={`px-3 py-1.5 text-xs font-bold ${r.attended === true ? 'bg-emerald-400 text-court' : 'text-white/70 hover:bg-white/10'}`}>Came</button>
                        <button onClick={() => mark(r, false)} aria-pressed={r.attended === false} className={`px-3 py-1.5 text-xs font-bold ${r.attended === false ? 'bg-spike text-white' : 'text-white/70 hover:bg-white/10'}`}>Absent</button>
                      </span>
                    )}
                    {r.status !== 'cancelled' && <button onClick={() => act(r, 'remove')} className="text-xs text-white/50 hover:text-spike hover:underline">Remove</button>}
                  </div>
                </td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-white/50">Nobody has responded yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {declined > 0 && <p className="mt-2 text-xs text-white/40">{declined} member{declined === 1 ? '' : 's'} said they are not joining.</p>}
    </div>
  )
}

export default function AdminEvents({ onChanged }: { onChanged: () => unknown }) {
  const [list, setList] = useState<EventItem[] | null>(null)
  const [form, setForm] = useState<'new' | number | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [view, setView] = useState<'upcoming' | 'history' | 'cancelled'>('upcoming')
  const load = useCallback(() => { adminEvents().then(setList).catch(x => setErr((x as Error).message)) }, [])
  useEffect(load, [load])
  useAutoRefresh(() => Promise.all([adminEvents().then(setList).catch(() => undefined), onChanged()]))
  const refresh = () => { load(); onChanged() }

  const bucket = (e: EventItem): 'upcoming' | 'history' | 'cancelled' => (e.status === 'cancelled' ? 'cancelled' : new Date(e.starts_at) < new Date() ? 'history' : 'upcoming')
  const counts = { upcoming: 0, history: 0, cancelled: 0 }
  for (const e of list ?? []) counts[bucket(e)]++
  const shown = (list ?? []).filter(e => bucket(e) === view).sort((a, b) => (view === 'upcoming' ? 1 : -1) * (new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()))
  const EMPTY = { upcoming: 'No upcoming events. Create one above.', history: 'No past events yet.', cancelled: 'No cancelled events.' }

  async function cancel(ev: EventItem) {
    if (!await confirmDialog({ tone: 'danger', title: 'Cancel this event?', subject: ev.title, message: 'Everyone who signed up is notified, and anyone who paid is flagged for a refund.', confirmLabel: 'Cancel event', cancelLabel: 'Keep event' })) return
    try { await adminCancelEvent(ev.id); refresh() } catch (x) { setErr((x as Error).message) }
  }

  return (
    <div className="space-y-5">
      {msg && <p role="status" className="rounded-xl bg-emerald-400/20 px-4 py-2 text-sm text-emerald-300">{msg}</p>}
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

      <div className="flex items-center gap-2 sm:gap-3">
      <div role="tablist" className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto rounded-full bg-white/[.06] p-1 ring-1 ring-white/10 sm:flex-none sm:gap-1">
        {([['upcoming', 'Upcoming'], ['history', 'History'], ['cancelled', 'Cancelled']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => { setView(k); setOpen(null); setForm(null) }} className={`flex-1 whitespace-nowrap rounded-full px-1.5 py-2 text-[13px] font-bold transition sm:flex-none sm:px-5 sm:text-sm ${view === k ? 'bg-gold text-court' : 'text-white/70 hover:bg-white/10'}`}>{l}<span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] sm:ml-2 sm:px-2 sm:text-xs ${view === k ? 'bg-court/15' : 'bg-white/10'}`}>{list ? counts[k] : '-'}</span></button>
        ))}
      </div>
      {form !== 'new' && <button onClick={() => { setForm('new'); setMsg('') }} aria-label="Create event" className="btn-fire ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-bold transition hover:scale-105 sm:h-auto sm:w-auto sm:px-6 sm:py-2.5"><span className="text-2xl leading-none sm:hidden">+</span><span className="hidden sm:inline">+ Create event</span></button>}
      </div>

      {form === 'new' && <EventForm onCancel={() => setForm(null)} onSaved={() => { setForm(null); setView('upcoming'); setMsg('Event created. All registered members have been notified.'); refresh() }} />}

      {!list ? (err ? null : <LoadingBlock text="Loading events..." />) : shown.length === 0 && <p className="rounded-3xl bg-gradient-to-br from-white/[.06] to-spike/10 p-10 text-center ring-1 ring-gold/15 text-white/60">{EMPTY[view]}</p>}

      {shown.map(ev => {
        const past = new Date(ev.starts_at) < new Date()
        return (
          <div key={ev.id} className="rounded-3xl border-t border-gold/40 bg-gradient-to-br from-white/[.07] to-spike/10 p-5 ring-1 ring-gold/15">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-3xl">{ev.title}{ev.status === 'cancelled' && <span className="ml-3 rounded-full bg-spike/20 px-3 py-1 align-middle font-body text-xs font-bold text-spike">CANCELLED</span>}{past && ev.status !== 'cancelled' && <span className="ml-3 rounded-full bg-white/10 px-3 py-1 align-middle font-body text-xs font-bold text-white/60">PAST</span>}</h3>
                <p className="text-gold">{fmtDateTime(ev.starts_at)}</p>
                <p className="text-sm text-white/60">{ev.venue} · {fmtMoney(ev.fee)} · pay by {fmtDateTime(ev.payment_deadline)}</p>
              </div>
              <div className="text-right text-sm">
                <div><b className="font-display text-3xl text-gold">{ev.holding}</b><span className="text-white/60"> / {ev.capacity} places</span></div>
                <div className="text-white/60">{ev.confirmed} confirmed · {ev.waitlist} waiting</div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!!ev.needs_review && <span className="rounded-full bg-gold px-3 py-1 text-xs font-bold text-court">{ev.needs_review} payment{ev.needs_review === 1 ? '' : 's'} to review</span>}
              {!!ev.refunds_due && <span className="rounded-full bg-spike/20 px-3 py-1 text-xs font-bold text-spike">{ev.refunds_due} refund{ev.refunds_due === 1 ? '' : 's'} due</span>}
              <button onClick={() => setOpen(open === ev.id ? null : ev.id)} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold hover:bg-white/20">{open === ev.id ? 'Hide participants' : 'Participants'}</button>
              {ev.status === 'published' && !past && <><button onClick={() => { setForm(ev.id); setMsg('') }} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold hover:bg-white/20">Edit</button><button onClick={() => cancel(ev)} className="px-3 py-1.5 text-sm text-spike hover:underline">Cancel event</button></>}
            </div>
            {form === ev.id && <div className="mt-4"><EventForm initial={ev} onCancel={() => setForm(null)} onSaved={() => { setForm(null); setMsg('Event updated.'); refresh() }} /></div>}
            {open === ev.id && <div className="mt-4"><Participants ev={ev} onChanged={refresh} /></div>}
          </div>
        )
      })}
    </div>
  )
}
