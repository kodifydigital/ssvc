// Club time: all event times are shown in Malaysia time, whatever the visitor's device says.
const TZ = 'Asia/Kuala_Lumpur'

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-MY', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })

export const fmtDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00+08:00` : iso).toLocaleDateString('en-MY', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' })

export const fmtMoney = (n: number) => (n > 0 ? `RM${Number.isInteger(n) ? n : n.toFixed(2)}` : 'Free')

/** ISO time -> value for <input type="datetime-local"> in club time. */
export const toInputValue = (iso: string) =>
  new Date(iso).toLocaleString('sv-SE', { timeZone: TZ }).replace(' ', 'T').slice(0, 16)

export const timeAgo = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  return `${Math.floor(s / 86400)} d ago`
}
