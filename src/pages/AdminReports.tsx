import { useEffect, useMemo, useState } from 'react'
import { adminReport, type Report, type ReportTx } from '../lib/api'
import { LoadingBlock } from '../components/Loading'
import Select from '../components/Select'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const rm = (n: number) => `${n < 0 ? '-' : ''}RM ${Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const KIND: Record<ReportTx['kind'], string> = { membership: 'Membership', event: 'Event', sponsorship: 'Sponsorship', refund: 'Refund', spending: 'Spending' }
const KIND_COLOR: Record<ReportTx['kind'], string> = { membership: 'bg-gold/15 text-gold', event: 'bg-sky/15 text-sky', sponsorship: 'bg-emerald-400/15 text-emerald-300', refund: 'bg-spike/20 text-[#ff9a90]', spending: 'bg-spike/20 text-[#ff9a90]' }
const csv = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`
const nowMonth = () => Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(5, 7))
const nowYear = () => Number(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 4))
const startMonth = (r: Report) => (r.year === nowYear() ? nowMonth() : ([...r.months].reverse().find(m => m.count > 0)?.month ?? 12))

/** Money in and out of the club, month by month: membership, events, sponsorship, refunds and spending. */
export default function AdminReports() {
  const [year, setYear] = useState<number | undefined>()
  const [rep, setRep] = useState<Report | null>(null)
  const [err, setErr] = useState('')
  const [month, setMonth] = useState(0) // 0 = whole year (for the list only)
  const [dl, setDl] = useState(0) // month to download
  useEffect(() => { setRep(null); setErr(''); adminReport(year).then(r => { setRep(r); setYear(r.year); setDl(startMonth(r)) }).catch(x => setErr((x as Error).message)) }, [year])
  useAutoRefresh(() => { adminReport(year).then(setRep).catch(() => undefined) }, year !== undefined)

  const max = useMemo(() => Math.max(1, ...(rep?.months.flatMap(m => [m.membership + m.events + m.sponsorship, m.refunds + m.spending]) ?? [1])), [rep])
  const shown = useMemo(() => (rep?.transactions ?? []).filter(t => !month || t.month === month), [rep, month])

  if (err) return <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p>
  if (!rep) return <LoadingBlock text="Loading report..." />

  /** One month's statement: a summary, then every payment in that month. */
  function download() {
    if (!rep || !dl) return
    const m = rep.months[dl - 1], tx = rep.transactions.filter(t => t.month === dl).reverse()
    const row = (...c: (string | number | null)[]) => c.map(csv).join(',')
    const lines = [
      row(`SSVC money report - ${MONTHS[dl - 1]} ${rep.year}`), '',
      row('Summary', 'Amount (RM)'),
      row('Membership fees', m.membership.toFixed(2)), row('Event fees', m.events.toFixed(2)), row('Sponsorship', m.sponsorship.toFixed(2)),
      row('Total money in', (m.membership + m.events + m.sponsorship).toFixed(2)),
      row('Refunds paid back', (-m.refunds).toFixed(2)), row('Spending', (-m.spending).toFixed(2)),
      row('Total money out', (-(m.refunds + m.spending)).toFixed(2)),
      row('Net for the month', m.net.toFixed(2)), '',
      row('Date', 'Type', 'Name', 'Member no.', 'Details', 'Amount (RM)'),
      ...tx.map(t => row(new Date(t.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }), KIND[t.kind], t.name, t.member_no, t.what, t.amount.toFixed(2))),
    ]
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `ssvc-money-${rep.year}-${String(dl).padStart(2, '0')}-${MONTHS[dl - 1].toLowerCase()}.csv`; a.click(); URL.revokeObjectURL(url)
  }

  const t = rep.totals
  const cards = [
    ['Membership', t.membership, 'text-gold'], ['Events', t.events, 'text-sky'], ['Sponsorship', t.sponsorship, 'text-emerald-300'],
    ['Refunds paid back', -t.refunds, 'text-[#ff9a90]'], ['Spending', -t.spending, 'text-[#ff9a90]'], ['Net total', t.net, t.net < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'],
  ] as const

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-white/65">Payments count when an admin approves them. Sponsorship and spending count on the date you entered. Malaysia time.</p>
        <Select label="Year" className="w-28" value={String(rep.year)} onChange={v => { setMonth(0); setYear(Number(v)) }} options={rep.years.map(y => ({ value: String(y), label: String(y) }))} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map(([label, v, color]) => (
          <div key={label} className="card rounded-2xl p-4"><div className={`font-display text-2xl sm:text-3xl ${color}`}>{rm(v)}</div><div className="mt-1 text-xs text-white/60 sm:text-sm">{label} {rep.year}</div></div>
        ))}
      </div>

      {(rep.refunds_owed.count > 0 || rep.awaiting_check.count > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {rep.awaiting_check.count > 0 && <div className="rounded-2xl bg-gold/10 p-4 text-sm ring-1 ring-gold/30"><b className="text-gold">{rm(rep.awaiting_check.amount)}</b> in {rep.awaiting_check.count} event payment{rep.awaiting_check.count > 1 ? 's' : ''} still waiting for you to check.</div>}
          {rep.refunds_owed.count > 0 && <div className="rounded-2xl bg-spike/10 p-4 text-sm ring-1 ring-spike/30"><b className="text-[#ff9a90]">{rm(rep.refunds_owed.amount)}</b> in {rep.refunds_owed.count} refund{rep.refunds_owed.count > 1 ? 's' : ''} still to pay back (mark them in each event's participants).</div>}
        </div>
      )}

      <section className="card rounded-3xl p-5" aria-label={`Money by month, ${rep.year}`}>
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/70"><span className="font-bold uppercase tracking-widest">By month</span>
          <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-gold" />Membership</span><span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-sky" />Events</span>
          <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-emerald-400" />Sponsorship</span><span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-spike" />Money out</span></div>
        <div className="flex h-44 items-end gap-1 sm:gap-2.5" role="img" aria-label="Bar chart of money in and out per month">
          {rep.months.map(m => {
            const inn = m.membership + m.events + m.sponsorship, out = m.refunds + m.spending
            return (
              <button key={m.month} onClick={() => setMonth(month === m.month ? 0 : m.month)} title={`${MONTHS[m.month - 1]}: ${rm(inn)} in, ${rm(out)} out`}
                className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 pt-1 transition hover:bg-white/5 ${month === m.month ? 'bg-white/10' : ''}`}>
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
      </section>

      <section className="card overflow-hidden rounded-3xl">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-white/[.04] text-xs uppercase tracking-widest text-white/55">
            <tr><th className="px-4 py-3 font-bold">Month</th><th className="hidden px-3 py-3 text-right font-bold lg:table-cell">Membership</th><th className="hidden px-3 py-3 text-right font-bold lg:table-cell">Events</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Sponsorship</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Out</th><th className="px-4 py-3 text-right font-bold">Net</th></tr>
          </thead>
          <tbody>
            {rep.months.map(m => (
              <tr key={m.month} onClick={() => setMonth(month === m.month ? 0 : m.month)} className={`cursor-pointer border-t border-white/[.07] transition hover:bg-white/[.05] ${month === m.month ? 'bg-white/[.08]' : ''} ${m.count ? '' : 'text-white/40'}`}>
                <td className="px-4 py-3 font-bold">{MONTHS[m.month - 1]}</td>
                <td className="hidden px-3 py-3 text-right lg:table-cell">{rm(m.membership)}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(m.events)}</td>
                <td className="hidden px-3 py-3 text-right sm:table-cell">{rm(m.sponsorship)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{m.refunds + m.spending ? rm(-(m.refunds + m.spending)) : '-'}</td>
                <td className={`px-4 py-3 text-right font-bold ${m.net < 0 ? 'text-[#ff9a90]' : ''}`}>{rm(m.net)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-white/15 bg-white/[.04] font-bold"><td className="px-4 py-3">Total {rep.year}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(t.membership)}</td><td className="hidden px-3 py-3 text-right lg:table-cell">{rm(t.events)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{rm(t.sponsorship)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{t.refunds + t.spending ? rm(-(t.refunds + t.spending)) : '-'}</td><td className={`px-4 py-3 text-right ${t.net < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'}`}>{rm(t.net)}</td></tr>
          </tbody>
        </table>
      </section>

      <section className="card rounded-3xl p-5" aria-label="Download a monthly report">
        <h3 className="font-display text-2xl">DOWNLOAD A MONTH</h3>
        <p className="mt-1 text-sm text-white/65">A spreadsheet (CSV) with the month's summary and every payment, sponsorship and spending in it.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Select label="Month to download" className="w-44" value={String(dl)} onChange={v => setDl(Number(v))} options={MONTHS.map((n, i) => ({ value: String(i + 1), label: `${n} ${rep.year}` }))} />
          <button onClick={download} disabled={!dl} className="btn-fire rounded-full px-6 py-3 text-sm font-bold disabled:opacity-40">Download {dl ? MONTHS[dl - 1] : ''} CSV</button>
        </div>
      </section>

      <section className="card overflow-hidden rounded-3xl" aria-label="Transactions">
        <div className="flex items-center justify-between gap-3 px-5 py-4"><h3 className="font-display text-2xl">{month ? `${MONTHS[month - 1].toUpperCase()} ${rep.year}` : `ALL OF ${rep.year}`}</h3>
          {month > 0 && <button onClick={() => setMonth(0)} className="text-sm font-bold text-gold hover:underline">Show whole year</button>}</div>
        {shown.length === 0 ? <p className="border-t border-white/[.07] px-5 py-10 text-center text-white/50">Nothing in this period.</p> : (
          <ul className="divide-y divide-white/[.07] border-t border-white/[.07]">
            {shown.map((x, i) => (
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
    </div>
  )
}
