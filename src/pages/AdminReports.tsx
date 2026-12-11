import { useEffect, useMemo, useState } from 'react'
import { adminReport, adminSaveOpeningBalance, ApiError, type Report, type ReportTx } from '../lib/api'
import { LoadingBlock, Spinner } from '../components/Loading'
import Select from '../components/Select'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const rm = (n: number) => `${n < 0 ? '-' : ''}RM ${Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const KIND: Record<ReportTx['kind'], string> = { membership: 'Membership', event: 'Event', sponsorship: 'Sponsorship', refund: 'Refund', spending: 'Spending' }
const KIND_COLOR: Record<ReportTx['kind'], string> = { membership: 'bg-gold/15 text-gold', event: 'bg-sky/15 text-sky', sponsorship: 'bg-emerald-400/15 text-emerald-300', refund: 'bg-spike/20 text-[#ff9a90]', spending: 'bg-spike/20 text-[#ff9a90]' }
const csv = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`
const nowMonth = () => Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(5, 7))
const nowYear = () => Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 4))
// Downloads cover the last 12 months up to the current month, e.g. in Dec 2026: Dec 2025 to Dec 2026.
const index = (y: number, m: number) => y * 12 + m
const canDownload = (y: number, m: number) => index(y, m) <= index(nowYear(), nowMonth()) && index(y, m) >= index(nowYear(), nowMonth()) - 12
const downloadYears = () => [nowYear(), nowYear() - 1]
const allowedMonths = (y: number) => MONTHS.map((_, i) => i + 1).filter(m => canDownload(y, m))

/** Money in and out of the club, month by month: membership, events, sponsorship, refunds and spending. */
export default function AdminReports() {
  const [year, setYear] = useState<number | undefined>()
  const [rep, setRep] = useState<Report | null>(null)
  const [err, setErr] = useState('')
  const [month, setMonth] = useState(0) // month shown in Transactions; 0 = the whole year
  const [tab, setTab] = useState<'summary' | 'months' | 'transactions' | 'download'>('summary')
  const [type, setType] = useState<'all' | ReportTx['kind']>('all')
  const [dlYear, setDlYear] = useState(nowYear()) // what to download: a year ...
  const [dlMonth, setDlMonth] = useState(nowMonth()) // ... and one month of it, or 0 for the whole year
  const [dlBusy, setDlBusy] = useState(false)
  useEffect(() => { setRep(null); setErr(''); adminReport(year).then(r => { setRep(r); setYear(r.year) }).catch(x => setErr((x as Error).message)) }, [year])
  useAutoRefresh(() => adminReport(year).then(setRep).catch(() => undefined), year !== undefined)

  const max = useMemo(() => Math.max(1, ...(rep?.months.flatMap(m => [m.membership + m.events + m.sponsorship, m.refunds + m.spending]) ?? [1])), [rep])
  const shown = useMemo(() => (rep?.transactions ?? []).filter(t => !month || t.month === month), [rep, month])

  if (err) return <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p>
  if (!rep) return <LoadingBlock text="Loading report..." />

  /** A statement for one month, or for a whole year (only the months inside the 12-month download window). */
  async function download() {
    if (!rep) return
    const months = dlMonth ? [dlMonth] : allowedMonths(dlYear)
    if (!months.length || (dlMonth && !canDownload(dlYear, dlMonth))) return
    setDlBusy(true)
    try {
      const r = dlYear === rep.year ? rep : await adminReport(dlYear)
      const rows = months.map(m => r.months[m - 1])
      const sum = (k: 'membership' | 'events' | 'sponsorship' | 'refunds' | 'spending' | 'net' | 'opening_added') => rows.reduce((a, m) => a + m[k], 0)
      const tx = r.transactions.filter(x => months.includes(x.month)).reverse()
      const row = (...c: (string | number | null)[]) => c.map(csv).join(',')
      const title = dlMonth ? `${MONTHS[dlMonth - 1]} ${dlYear}` : months.length === 12 ? String(dlYear) : `${MONTHS[months[0] - 1]} to ${MONTHS[months[months.length - 1] - 1]} ${dlYear}`
      const lines = [
        row(`SSVC money report - ${title}`), '',
        row('Summary', 'Amount (RM)'),
        row('Membership fees', sum('membership').toFixed(2)), row('Event fees', sum('events').toFixed(2)), row('Sponsorship', sum('sponsorship').toFixed(2)),
        row('Total money in', (sum('membership') + sum('events') + sum('sponsorship')).toFixed(2)),
        row('Refunds paid back', (-sum('refunds')).toFixed(2)), row('Spending', (-sum('spending')).toFixed(2)),
        row('Total money out', (-(sum('refunds') + sum('spending'))).toFixed(2)),
        row('Net', sum('net').toFixed(2)),
        row('Balance brought forward', (rows[0].balance - rows[0].net - rows[0].opening_added).toFixed(2)),
        ...(sum('opening_added') ? [row('Opening balance entered (money the club had before using this app)', sum('opening_added').toFixed(2))] : []),
        row('Balance carried forward', rows[rows.length - 1].balance.toFixed(2)), '',
        ...(months.length > 1 ? [
          row('Month', 'Membership', 'Events', 'Sponsorship', 'Refunds', 'Spending', 'Net', 'Balance at month end'),
          ...rows.map(m => row(MONTHS[m.month - 1], m.membership.toFixed(2), m.events.toFixed(2), m.sponsorship.toFixed(2), (-m.refunds).toFixed(2), (-m.spending).toFixed(2), m.net.toFixed(2), m.balance.toFixed(2))), '',
        ] : []),
        row('Date', 'Type', 'Name', 'Member no.', 'Details', 'Amount (RM)'),
        ...tx.map(x => row(new Date(x.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }), KIND[x.kind], x.name, x.member_no, x.what, x.amount.toFixed(2))),
      ]
      const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = dlMonth ? `ssvc-money-${dlYear}-${String(dlMonth).padStart(2, '0')}-${MONTHS[dlMonth - 1].toLowerCase()}.csv` : months.length === 12 ? `ssvc-money-${dlYear}-full-year.csv` : `ssvc-money-${dlYear}-${String(months[0]).padStart(2, '0')}-to-${String(months[months.length - 1]).padStart(2, '0')}.csv`
      link.click(); URL.revokeObjectURL(url)
    } finally { setDlBusy(false) }
  }

  const t = rep.totals
  const moneyIn = t.membership + t.events + t.sponsorship, moneyOut = t.refunds + t.spending
  const goTo = (m: number) => { setMonth(m); setTab('transactions') }
  const kindCount = (k: ReportTx['kind']) => (rep.transactions.filter(x => (!month || x.month === month) && x.kind === k).length)
  const list = shown.filter(x => type === 'all' || x.kind === type)
  const listTotal = list.reduce((a, x) => a + x.amount, 0)
  const TABS = [['summary', 'Summary'], ['months', 'By month'], ['transactions', 'Transactions'], ['download', 'Download']] as const
  const pct = (v: number, of: number) => (of > 0 ? Math.round((v / of) * 100) : 0)

  const inRows = [['Membership fees', t.membership, 'bg-gold'], ['Event fees', t.events, 'bg-sky'], ['Sponsorship', t.sponsorship, 'bg-emerald-400']] as const
  const outRows = [['Refunds paid back', t.refunds, 'bg-spike'], ['Spending', t.spending, 'bg-[#ff9a90]']] as const
  const Stat = ({ label, value, tone = '' }: { label: string; value: string; tone?: string }) => <div><div className="text-xs text-white/60">{label}</div><div className={`font-display text-2xl ${tone}`}>{value}</div></div>
  const Breakdown = ({ title, rows, total, tone }: { title: string; rows: readonly (readonly [string, number, string])[]; total: number; tone: string }) => (
    <section className="card rounded-3xl p-5" aria-label={title}>
      <div className="mb-4 flex items-baseline justify-between"><h3 className="text-xs font-bold uppercase tracking-widest text-white/60">{title}</h3><span className={`font-display text-2xl ${tone}`}>{rm(total)}</span></div>
      <ul className="space-y-3.5">
        {rows.map(([label, v, bar]) => (
          <li key={label}>
            <div className="flex justify-between text-sm"><span className="text-white/80">{label}</span><span className="font-bold">{rm(v)}</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${bar}`} style={{ width: `${pct(v, total)}%` }} /></div>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><Select label="Year" className="w-28" value={String(rep.year)} onChange={v => { setMonth(0); setType('all'); setYear(Number(v)) }} options={rep.years.map(y => ({ value: String(y), label: String(y) }))} />
          <span className="hidden text-sm text-white/55 md:inline">Payments count when approved. Sponsorship and spending count on the date entered.</span></div>
        <div role="tablist" className="flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-white/[.06] p-1 ring-1 ring-white/10">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${tab === k ? 'btn-fire text-white' : 'text-white/70 hover:bg-white/10'}`}>{l}</button>)}
        </div>
      </div>

      {tab === 'summary' && (
        <>
          <section className="rounded-3xl border-t border-gold/50 bg-gradient-to-br from-gold/15 via-white/[.05] to-spike/10 p-5 ring-1 ring-gold/25 sm:p-6" aria-label="Club balance">
            <div className="text-xs font-bold uppercase tracking-widest text-gold">{rep.year === nowYear() ? 'Club balance today' : `Club balance at the end of ${rep.year}`}</div>
            <div className={`font-display text-5xl sm:text-6xl ${rep.closing_balance < 0 ? 'text-[#ff9a90]' : 'text-white'}`}>{rm(rep.closing_balance)}</div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-4">
              <Stat label={`Brought forward (before ${rep.year})`} value={rm(rep.opening_balance)} />
              <Stat label="Money in" value={`+${rm(moneyIn)}`} tone="text-emerald-300" />
              <Stat label="Money out" value={moneyOut ? `-${rm(moneyOut)}` : rm(0)} tone="text-[#ff9a90]" />
              <Stat label={`Net for ${rep.year}`} value={`${t.net < 0 ? '' : '+'}${rm(t.net)}`} tone={t.net < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'} />
            </div>
          </section>

          {(rep.refunds_owed.count > 0 || rep.awaiting_check.count > 0) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {rep.awaiting_check.count > 0 && <div className="rounded-2xl bg-gold/10 p-4 text-sm ring-1 ring-gold/30"><b className="text-gold">{rm(rep.awaiting_check.amount)}</b> in {rep.awaiting_check.count} event payment{rep.awaiting_check.count > 1 ? 's' : ''} still waiting for you to check.</div>}
              {rep.refunds_owed.count > 0 && <div className="rounded-2xl bg-spike/10 p-4 text-sm ring-1 ring-spike/30"><b className="text-[#ff9a90]">{rm(rep.refunds_owed.amount)}</b> in {rep.refunds_owed.count} refund{rep.refunds_owed.count > 1 ? 's' : ''} still to pay back (mark them in each event's participants).</div>}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <Breakdown title={`Money in, ${rep.year}`} rows={inRows} total={moneyIn} tone="text-emerald-300" />
            <Breakdown title={`Money out, ${rep.year}`} rows={outRows} total={moneyOut} tone="text-[#ff9a90]" />
          </div>

          <section className="card rounded-3xl p-5" aria-label={`Money by month, ${rep.year}`}>
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70"><span className="font-bold uppercase tracking-widest">Each month</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-gold" />Membership</span><span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-sky" />Events</span>
              <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-emerald-400" />Sponsorship</span><span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-spike" />Money out</span></div>
            <div className="flex h-44 items-end gap-1 sm:gap-2.5" role="img" aria-label="Bar chart of money in and out per month">
              {rep.months.map(m => {
                const inn = m.membership + m.events + m.sponsorship, out = m.refunds + m.spending
                return (
                  <button key={m.month} onClick={() => goTo(m.month)} title={`${MONTHS[m.month - 1]}: ${rm(inn)} in, ${rm(out)} out. Tap to see the payments.`}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 pt-1 transition hover:bg-white/5">
                    <div className="flex h-[85%] w-full items-end justify-center gap-0.5">
                      <div className="flex w-1/2 flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${(inn / max) * 100}%`, minHeight: inn > 0 ? 3 : 0 }}>
                        <div className="bg-emerald-400" style={{ flex: m.sponsorship }} /><div className="bg-sky" style={{ flex: m.events }} /><div className="bg-gold" style={{ flex: m.membership }} />
                      </div>
                      <div className="w-1/2 rounded-t-sm bg-spike" style={{ height: `${(out / max) * 100}%`, minHeight: out > 0 ? 3 : 0 }} />
                    </div>
                    <span className="text-[10px] font-bold text-white/60 sm:text-xs">{MONTHS[m.month - 1].slice(0, 3)}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-white/45">Tap a month to see its payments.</p>
          </section>

          <OpeningBalance rep={rep} onSaved={() => { adminReport(year).then(setRep).catch(() => undefined) }} />
        </>
      )}

      {tab === 'months' && (
        <section className="card overflow-hidden rounded-3xl" aria-label="Month by month">
          <table className="w-full table-fixed text-left text-sm">
            <thead className="bg-white/[.04] text-xs uppercase tracking-widest text-white/55">
              <tr><th className="px-4 py-3 font-bold">Month</th><th className="hidden px-3 py-3 text-right font-bold lg:table-cell">Membership</th><th className="hidden px-3 py-3 text-right font-bold lg:table-cell">Events</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Sponsorship</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Out</th><th className="px-4 py-3 text-right font-bold">Net</th><th className="hidden px-4 py-3 text-right font-bold md:table-cell">Balance</th></tr>
            </thead>
            <tbody>
              {rep.months.map(m => (
                <tr key={m.month} onClick={() => goTo(m.month)} className={`cursor-pointer border-t border-white/[.07] transition hover:bg-white/[.05] ${m.count ? '' : 'text-white/40'}`}>
                  <td className="px-4 py-3 font-bold">{MONTHS[m.month - 1]}</td>
                  <td className="hidden px-3 py-3 text-right lg:table-cell">{rm(m.membership)}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(m.events)}</td>
                  <td className="hidden px-3 py-3 text-right sm:table-cell">{rm(m.sponsorship)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{m.refunds + m.spending ? rm(-(m.refunds + m.spending)) : '-'}</td>
                  <td className={`px-4 py-3 text-right font-bold ${m.net < 0 ? 'text-[#ff9a90]' : ''}`}>{rm(m.net)}</td>
                  <td className={`hidden px-4 py-3 text-right md:table-cell ${m.balance < 0 ? 'text-[#ff9a90]' : 'text-white/80'}`}>{rm(m.balance)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-white/15 bg-white/[.04] font-bold"><td className="px-4 py-3">Total {rep.year}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(t.membership)}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(t.events)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{rm(t.sponsorship)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{moneyOut ? rm(-moneyOut) : '-'}</td><td className={`px-4 py-3 text-right ${t.net < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'}`}>{rm(t.net)}</td><td className="hidden px-4 py-3 text-right text-gold md:table-cell">{rm(rep.closing_balance)}</td></tr>
            </tbody>
          </table>
          <p className="border-t border-white/[.07] px-4 py-3 text-xs text-white/45">Tap a month to see its payments.</p>
        </section>
      )}

      {tab === 'transactions' && (
        <section className="card overflow-hidden rounded-3xl" aria-label="Transactions">
          <div className="space-y-3 border-b border-white/[.07] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Select label="Month" className="w-48" value={String(month)} onChange={v => setMonth(Number(v))} options={[{ value: '0', label: `All of ${rep.year}` }, ...MONTHS.map((n, i) => ({ value: String(i + 1), label: n }))]} />
              <div className="text-right text-sm text-white/60">{list.length} item{list.length === 1 ? '' : 's'} · <b className={listTotal < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'}>{listTotal > 0 ? '+' : ''}{rm(listTotal)}</b></div>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by type">
              {([['all', 'All'], ['membership', 'Membership'], ['event', 'Events'], ['sponsorship', 'Sponsorship'], ['refund', 'Refunds'], ['spending', 'Spending']] as const).map(([k, l]) => {
                const n = k === 'all' ? shown.length : kindCount(k)
                return <button key={k} onClick={() => setType(k)} aria-pressed={type === k} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${type === k ? 'bg-gold text-court' : 'bg-white/10 text-white/75 hover:bg-white/20'}`}>{l} <span className="opacity-70">{n}</span></button>
              })}
            </div>
          </div>
          {list.length === 0 ? <p className="px-5 py-12 text-center text-white/50">Nothing matches.</p> : (
            <ul className="divide-y divide-white/[.07]">
              {list.map((x, i) => (
                <li key={i} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{x.name} {x.member_no && <span className="ml-1 rounded-full bg-gold/15 px-2 py-0.5 font-mono text-[11px] text-gold">{x.member_no}</span>}</div>
                    <div className="truncate text-xs text-white/55"><span className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${KIND_COLOR[x.kind]}`}>{KIND[x.kind]}</span>{x.what} · {new Date(x.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', ...(x.kind === 'sponsorship' || x.kind === 'spending' ? {} : { hour: 'numeric', minute: '2-digit' }) })}</div>
                  </div>
                  <div className={`shrink-0 font-bold ${x.amount < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'}`}>{x.amount > 0 ? '+' : ''}{rm(x.amount)}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === 'download' && (
        <section className="card rounded-3xl p-5" aria-label="Download a report">
          <h3 className="font-display text-2xl">DOWNLOAD A REPORT</h3>
          <p className="mt-1 text-sm text-white/65">A spreadsheet (CSV) with the summary and every payment, sponsorship and spending. Choose one month, or the whole year. Reports can be downloaded for the last 12 months only.</p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="flex gap-3">
              <div><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Month</span>
                <Select label="Month to download" className="w-40" value={String(dlMonth)} onChange={v => setDlMonth(Number(v))}
                  options={[{ value: '0', label: 'Whole year' }, ...allowedMonths(dlYear).map(m => ({ value: String(m), label: MONTHS[m - 1] }))]} /></div>
              <div><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Year</span>
                <Select label="Year to download" className="w-28" value={String(dlYear)} onChange={v => { const y = Number(v); setDlYear(y); if (dlMonth && !canDownload(y, dlMonth)) setDlMonth(0) }}
                  options={downloadYears().map(y => ({ value: String(y), label: String(y) }))} /></div>
            </div>
            <button onClick={() => void download()} disabled={dlBusy} className="btn-fire inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold disabled:opacity-60">{dlBusy && <Spinner size={16} />}Download {dlMonth ? `${MONTHS[dlMonth - 1]} ${dlYear}` : `${dlYear} (whole year)`}</button>
          </div>
          {!dlMonth && allowedMonths(dlYear).length < (dlYear === nowYear() ? nowMonth() : 12) && <p className="mt-3 text-xs text-white/55">For {dlYear}, the whole-year file only includes {allowedMonths(dlYear).map(m => MONTHS[m - 1]).join(', ')}, because older months are outside the 12-month limit.</p>}
          {!dlMonth && dlYear === nowYear() && <p className="mt-3 text-xs text-white/55">The {dlYear} file covers January to {MONTHS[nowMonth() - 1]}, the months so far.</p>}
        </section>
      )}
    </div>
  )
}

/** The money the club already had before it started using this app. It is added to the balance from the date given. */
function OpeningBalance({ rep, onSaved }: { rep: Report; onSaved: () => void }) {
  const set = rep.opening_setting
  const [edit, setEdit] = useState(false)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [fe, setFe] = useState<Record<string, string[]>>({})
  const label = 'mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60'
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)
  const nice = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-MY', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setErr(''); setFe({})
    try { await adminSaveOpeningBalance(amount, date); setEdit(false); onSaved() } catch (x) { if (x instanceof ApiError && x.errors) setFe(x.errors); else setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (!edit) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/[.05] px-5 py-4 ring-1 ring-white/10">
        <div className="text-sm">
          <div className="font-bold">Starting balance</div>
          <div className="text-white/65">{set.date ? <>The club had <b className="text-gold">{rm(set.amount)}</b> before using this app, counted from {nice(set.date)}.</> : 'Not set. Enter the money the club already had, so the balance below is correct.'}</div>
        </div>
        <button onClick={() => { setAmount(set.date ? String(set.amount) : ''); setDate(set.date ?? today); setEdit(true) }} className="rounded-full bg-white/10 px-5 py-2 text-sm font-bold hover:bg-white/20">{set.date ? 'Change' : 'Set starting balance'}</button>
      </div>
    )
  }
  return (
    <form onSubmit={save} className="card space-y-4 rounded-2xl p-5" noValidate>
      <h3 className="font-display text-2xl">STARTING BALANCE</h3>
      <p className="text-sm text-white/65">The money the club had in hand and in the bank before it started recording here. It is not counted as income. It is added to the balance from the date you choose.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className={label}>Amount (RM)</span><input value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="0.00" className="input" />{fe.amount && <span role="alert" className="mt-1 block text-xs font-semibold text-[#ff9a90]">{fe.amount[0]}</span>}</label>
        <label className="block"><span className={label}>Counted from</span><input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} className="input" />{fe.date && <span role="alert" className="mt-1 block text-xs font-semibold text-[#ff9a90]">{fe.date[0]}</span>}</label>
      </div>
      {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      <div className="flex gap-3">
        <button disabled={busy} className="btn-fire inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Save</button>
        <button type="button" onClick={() => setEdit(false)} className="rounded-full bg-white/10 px-6 py-3 text-sm font-bold hover:bg-white/20">Cancel</button>
      </div>
    </form>
  )
}
