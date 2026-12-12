import { useEffect, useState, type FormEvent } from 'react'
import { confirmDialog } from '../components/Dialog'
import { adminLedger, adminLedgerDelete, adminLedgerSave, ApiError, type LedgerEntry } from '../lib/api'
import { LoadingBlock, Spinner } from '../components/Loading'
import Select from '../components/Select'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const todayKL = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)
const niceDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-MY', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
type Kind = 'sponsorship' | 'expense'
const WORDS = { sponsorship: { tab: 'Sponsorship', add: 'Add sponsorship', who: 'Sponsor name', whoHint: 'e.g. Kedai Sukan Ali', empty: 'No sponsorship recorded for this year yet.', total: 'Sponsorship received', color: 'text-emerald-300' },
  expense: { tab: 'Spending', add: 'Add spending', who: 'What was bought', whoHint: 'e.g. 10 volleyballs', empty: 'No spending recorded for this year yet.', total: 'Money spent', color: 'text-[#ff9a90]' } } as const

/** Sponsorship the club receives and money it spends. Both feed into the Reports page. */
export default function AdminFunds() {
  const [year, setYear] = useState<number | undefined>()
  const [data, setData] = useState<Awaited<ReturnType<typeof adminLedger>> | null>(null)
  const [kind, setKind] = useState<Kind>('sponsorship')
  const [form, setForm] = useState<{ id?: number } | null>(null)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const load = () => adminLedger(year).then(r => { setData(r); setYear(r.year) }).catch(x => setErr((x as Error).message))
  useEffect(() => { if (data && data.year === year) return; setData(null); void load() }, [year]) // eslint-disable-line react-hooks/exhaustive-deps
  useAutoRefresh(() => (form ? undefined : adminLedger(year).then(setData).catch(() => undefined)), !!data)

  if (!data) return err ? <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p> : <LoadingBlock text="Loading..." />
  const rows = data.data.filter(r => r.kind === kind)
  const w = WORDS[kind]
  const editing = form?.id ? data.data.find(r => r.id === form.id) : undefined

  async function remove(r: LedgerEntry) {
    if (!await confirmDialog({ tone: 'danger', title: 'Delete this entry?', subject: r.title, subjectNote: rm(r.amount), message: 'It is removed from the reports too.', confirmLabel: 'Delete' })) return
    setErr(''); setMsg('')
    try { await adminLedgerDelete(r.id); setMsg('Deleted.'); await load() } catch (x) { setErr((x as Error).message) }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="card rounded-2xl p-4"><div className="font-display text-2xl text-emerald-300 sm:text-3xl">{rm(data.totals.sponsorship)}</div><div className="mt-1 text-xs text-white/60 sm:text-sm">Sponsorship received {data.year}</div></div>
        <div className="card rounded-2xl p-4"><div className="font-display text-2xl text-[#ff9a90] sm:text-3xl">{rm(data.totals.expense)}</div><div className="mt-1 text-xs text-white/60 sm:text-sm">Money spent {data.year}</div></div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div role="tablist" className="flex flex-1 gap-1 rounded-full bg-white/[.06] p-1 ring-1 ring-white/10 sm:flex-none">
          {(['sponsorship', 'expense'] as const).map(k => (
            <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setForm(null); setMsg('') }} className={`flex-1 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition sm:flex-none ${kind === k ? 'btn-fire text-white' : 'text-white/70 hover:bg-white/10'}`}>{WORDS[k].tab}</button>
          ))}
        </div>
        <Select label="Year" className="ml-auto w-28" value={String(data.year)} onChange={v => { setForm(null); setYear(Number(v)) }} options={data.years.map(y => ({ value: String(y), label: String(y) }))} />
      </div>

      {msg && <p role="status" className="rounded-xl bg-emerald-400/20 px-4 py-2 text-sm text-emerald-300">{msg}</p>}
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

      {form ? <EntryForm key={form.id ?? 'new'} kind={kind} categories={data.categories} entry={editing} onCancel={() => setForm(null)} onSaved={async m => { setForm(null); setMsg(m); setErr(''); await load() }} />
        : <button onClick={() => { setForm({}); setMsg('') }} className="btn-fire rounded-full px-6 py-3 text-sm font-bold">+ {w.add}</button>}

      <section className="card overflow-hidden rounded-3xl" aria-label={w.tab}>
        <div className="flex items-center justify-between px-5 py-4"><h3 className="font-display text-2xl">{w.tab.toUpperCase()} {data.year}</h3><span className={`font-bold ${w.color}`}>{rm(kind === 'sponsorship' ? data.totals.sponsorship : data.totals.expense)}</span></div>
        {rows.length === 0 ? <p className="border-t border-white/[.07] px-5 py-10 text-center text-white/50">{w.empty}</p> : (
          <ul className="divide-y divide-white/[.07] border-t border-white/[.07]">
            {rows.map(r => (
              <li key={r.id} className="flex items-start gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{r.title}</div>
                  <div className="text-xs text-white/55">{niceDate(r.date)}{r.category && <> · <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold text-white/75">{r.category}</span></>}{r.by && <> · by {r.by}</>}</div>
                  {r.note && <div className="mt-1 whitespace-pre-line text-sm text-white/70">{r.note}</div>}
                  <div className="mt-1.5 flex gap-4 text-xs"><button onClick={() => { setForm({ id: r.id }); setMsg('') }} className="font-bold text-gold hover:underline">Edit</button><button onClick={() => remove(r)} className="text-white/50 hover:text-spike hover:underline">Delete</button></div>
                </div>
                <div className={`shrink-0 font-bold ${w.color}`}>{kind === 'expense' ? '-' : '+'}{rm(r.amount)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function EntryForm({ kind, categories, entry, onCancel, onSaved }: { kind: Kind; categories: string[]; entry?: LedgerEntry; onCancel: () => void; onSaved: (msg: string) => void }) {
  const w = WORDS[kind]
  const [title, setTitle] = useState(entry?.title ?? '')
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '')
  const [date, setDate] = useState(entry?.date ?? todayKL())
  const [category, setCategory] = useState(entry?.category ?? categories[0])
  const [note, setNote] = useState(entry?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [fe, setFe] = useState<Record<string, string[]>>({})
  const label = 'mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60'
  const bad = (k: string) => fe[k] && <span role="alert" className="mt-1 block text-xs font-semibold text-[#ff9a90]">{fe[k][0]}</span>

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(''); setFe({})
    try {
      await adminLedgerSave({ kind, title, amount, date, note, ...(kind === 'expense' && { category }) }, entry?.id)
      onSaved(entry ? 'Changes saved.' : kind === 'sponsorship' ? 'Sponsorship recorded. It now counts in the reports.' : 'Spending recorded. It now counts in the reports.')
    } catch (x) { if (x instanceof ApiError && x.errors) setFe(x.errors); else setErr((x as Error).message) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save} className="card space-y-4 rounded-3xl p-5" noValidate>
      <h3 className="font-display text-2xl">{entry ? 'EDIT' : 'NEW'} {kind === 'sponsorship' ? 'SPONSORSHIP' : 'SPENDING'}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className={label}>{w.who}</span><input value={title} onChange={e => setTitle(e.target.value)} maxLength={100} placeholder={w.whoHint} className="input" />{bad('title')}</label>
        <label className="block"><span className={label}>Amount (RM)</span><input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="0.00" className="input" />{bad('amount')}</label>
        <label className="block"><span className={label}>{kind === 'sponsorship' ? 'Date received' : 'Date spent'}</span><input type="date" value={date} max={todayKL()} onChange={e => setDate(e.target.value)} className="input" />{bad('date')}</label>
        {kind === 'expense' && <div className="sm:col-span-2"><span className={label}>Category</span><Select label="Category" value={category} onChange={setCategory} options={categories.map(c => ({ value: c, label: c }))} />{bad('category')}</div>}
        <label className="block sm:col-span-2"><span className={label}>Note (optional)</span><textarea value={note} onChange={e => setNote(e.target.value)} maxLength={300} rows={2} placeholder={kind === 'sponsorship' ? 'e.g. Cash given at training, for jerseys' : 'e.g. Bought at Decathlon, receipt kept by treasurer'} className="input resize-y" />{bad('note')}</label>
      </div>
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      <div className="flex gap-3">
        <button disabled={busy} className="btn-fire flex items-center gap-2 rounded-full px-7 py-3 text-sm font-bold disabled:opacity-60">{busy && <Spinner size={16} />}{entry ? 'Save changes' : 'Save'}</button>
        <button type="button" onClick={onCancel} className="rounded-full bg-white/10 px-6 py-3 text-sm font-bold hover:bg-white/20">Cancel</button>
      </div>
    </form>
  )
}
