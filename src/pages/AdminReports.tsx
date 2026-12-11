import { useEffect, useMemo, useState } from 'react'
import { adminReport, type Report } from '../lib/api'
import { LoadingBlock } from '../components/Loading'
import Select from '../components/Select'
import { useAutoRefresh } from '../lib/useAutoRefresh'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const rm = (n: number) => `${n < 0 ? '-' : ''}RM ${Math.abs(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const KIND = { membership: 'Membership', event: 'Event', refund: 'Refund' } as const
const KIND_COLOR = { membership: 'bg-gold/15 text-gold', event: 'bg-sky/15 text-sky', refund: 'bg-spike/20 text-[#ff9a90]' } as const
const csv = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`

/** Money in and out of the club, month by month: membership fees, event fees and refunds. */
export default function AdminReports() {
  const [year, setYear] = useState<number | undefined>()
  const [rep, setRep] = useState<Report | null>(null)
  const [err, setErr] = useState('')
  const [month, setMonth] = useState(0) // 0 = whole year
  useEffect(() => { setRep(null); setErr(''); adminReport(year).then(r => { setRep(r); setYear(r.year) }).catch(x => setErr((x as Error).message)) }, [year])

  useAutoRefresh(() => { adminReport(year).then(setRep).catch(() => undefined) }, year !== undefined)

  const max = useMemo(() => Math.max(1, ...(rep?.months.map(m => m.membership + m.events) ?? [1])), [rep])
  const shown = useMemo(() => (rep?.transactions ?? []).filter(t => !month || t.month === month), [rep, month])

  if (err) return <p role="alert" className="rounded-2xl bg-spike/20 p-4 text-spike">{err}</p>
  if (!rep) return <LoadingBlock text="Loading report..." />

  function download() {
    if (!rep) return
    const lines = [['Date', 'Type', 'Member', 'Member no.', 'Details', 'Amount (RM)'].map(csv).join(',')]
    for (const t of [...shown].reverse()) lines.push([new Date(t.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }), KIND[t.kind], t.name, t.member_no, t.what, t.amount.toFixed(2)].map(csv).join(','))
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `ssvc-money-${rep.year}${month ? '-' + String(month).padStart(2, '0') : ''}.csv`; a.click(); URL.revokeObjectURL(url)
  }

  const cards = [
    ['Money in (membership)', rep.totals.membership, 'text-gold'], ['Money in (events)', rep.totals.events, 'text-sky'],
    ['Refunds paid back', -rep.totals.refunds, 'text-[#ff9a90]'], ['Net total', rep.totals.net, 'text-emerald-300'],
  ] as const

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-white/65">Counted when an admin approves a payment (or marks a refund as paid back). Malaysia time.</p>
        <div className="flex items-center gap-2">
          <Select label="Year" className="w-28" value={String(rep.year)} onChange={v => { setMonth(0); setYear(Number(v)) }} options={rep.years.map(y => ({ value: String(y), label: String(y) }))} />
          <button onClick={download} disabled={!shown.length} className="rounded-full bg-white/10 px-4 py-2.5 text-sm font-bold hover:bg-white/20 disabled:opacity-40">Download CSV</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
        <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-white/70"><span className="font-bold uppercase tracking-widest">By month</span>
          <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-gold" />Membership</span><span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-sm bg-sky" />Events</span></div>
        <div className="flex h-44 items-end gap-1.5 sm:gap-3" role="img" aria-label="Bar chart of money in per month">
          {rep.months.map(m => (
            <button key={m.month} onClick={() => setMonth(month === m.month ? 0 : m.month)} title={`${MONTHS[m.month - 1]}: ${rm(m.membership + m.events)} in`}
              className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-lg px-0.5 pt-1 transition hover:bg-white/5 ${month === m.month ? 'bg-white/10' : ''}`}>
              <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-md" style={{ height: `${((m.membership + m.events) / max) * 85}%`, minHeight: m.membership + m.events > 0 ? 4 : 0 }}>
                <div className="bg-sky" style={{ flex: m.events }} /><div className="bg-gold" style={{ flex: m.membership }} />
              </div>
              <span className="text-[10px] font-bold text-white/60 sm:text-xs">{MONTHS[m.month - 1].slice(0, 3)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card overflow-hidden rounded-3xl">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-white/[.04] text-xs uppercase tracking-widest text-white/55">
            <tr><th className="px-4 py-3 font-bold">Month</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Membership</th><th className="hidden px-3 py-3 text-right font-bold sm:table-cell">Events</th><th className="hidden px-3 py-3 text-right font-bold md:table-cell">Refunds</th><th className="px-4 py-3 text-right font-bold">Net</th></tr>
          </thead>
          <tbody>
            {rep.months.map(m => (
              <tr key={m.month} onClick={() => setMonth(month === m.month ? 0 : m.month)} className={`cursor-pointer border-t border-white/[.07] transition hover:bg-white/[.05] ${month === m.month ? 'bg-white/[.08]' : ''} ${m.count ? '' : 'text-white/40'}`}>
                <td className="px-4 py-3 font-bold">{MONTHS[m.month - 1]}</td>
                <td className="hidden px-3 py-3 text-right sm:table-cell">{rm(m.membership)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{rm(m.events)}</td>
                <td className="hidden px-3 py-3 text-right md:table-cell">{m.refunds ? rm(-m.refunds) : '-'}</td><td className="px-4 py-3 text-right font-bold">{rm(m.net)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-white/15 bg-white/[.04] font-bold"><td className="px-4 py-3">Total {rep.year}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{rm(rep.totals.membership)}</td><td className="hidden px-3 py-3 text-right sm:table-cell">{rm(rep.totals.events)}</td><td className="hidden px-3 py-3 text-right md:table-cell">{rep.totals.refunds ? rm(-rep.totals.refunds) : '-'}</td><td className="px-4 py-3 text-right text-emerald-300">{rm(rep.totals.net)}</td></tr>
          </tbody>
        </table>
      </section>

      <section className="card overflow-hidden rounded-3xl" aria-label="Transactions">
        <div className="flex items-center justify-between gap-3 px-5 py-4"><h3 className="font-display text-2xl">{month ? `${MONTHS[month - 1].toUpperCase()} ${rep.year}` : `ALL OF ${rep.year}`}</h3>
          {month > 0 && <button onClick={() => setMonth(0)} className="text-sm font-bold text-gold hover:underline">Show whole year</button>}</div>
        {shown.length === 0 ? <p className="border-t border-white/[.07] px-5 py-10 text-center text-white/50">No payments in this period.</p> : (
          <ul className="divide-y divide-white/[.07] border-t border-white/[.07]">
            {shown.map((t, i) => (
              <li key={i} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{t.name} {t.member_no && <span className="ml-1 rounded-full bg-gold/15 px-2 py-0.5 font-mono text-[11px] text-gold">{t.member_no}</span>}</div>
                  <div className="truncate text-xs text-white/55"><span className={`mr-2 rounded-full px-2 py-0.5 text-[11px] font-bold ${KIND_COLOR[t.kind]}`}>{KIND[t.kind]}</span>{t.what} · {new Date(t.at).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div>
                </div>
                <div className={`shrink-0 font-bold ${t.amount < 0 ? 'text-[#ff9a90]' : 'text-emerald-300'}`}>{t.amount > 0 ? '+' : ''}{rm(t.amount)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
