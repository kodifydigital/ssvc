// Club time is Malaysia (UTC+8, no daylight saving). Dates are handled as fixed-offset values.
const KL = 8 * 3600e3
export const DEADLINE_HOUR = 17
export const PROMOTION_WINDOW_HOURS = 3

/** Today's date in club time as 'YYYY-MM-DD'. */
export const today = (now = Date.now()) => new Date(now + KL).toISOString().slice(0, 10)
/** Date (club time) of a timestamp, as 'YYYY-MM-DD'. */
export const dayOf = t => new Date(new Date(t).getTime() + KL).toISOString().slice(0, 10)

/** Parse a datetime from the admin form. Without a zone ("2026-12-20T19:00") it means club time. */
export function parseClubTime(s) {
  const str = String(s || '').trim()
  if (!str) return null
  const t = /([zZ]|[+-]\d\d:?\d\d)$/.test(str) ? new Date(str) : new Date(str.replace(' ', 'T') + (str.length <= 16 ? ':00' : '') + '+08:00')
  return Number.isNaN(t.getTime()) ? null : t
}

/** Payment is due the day before the event at 5PM club time. */
export function deadlineFor(startsAt) {
  const k = new Date(new Date(startsAt).getTime() + KL)
  k.setUTCDate(k.getUTCDate() - 1)
  k.setUTCHours(DEADLINE_HOUR, 0, 0, 0)
  return new Date(k.getTime() - KL)
}

/** 'YYYY-MM-DD' plus n months (clamped to month end). */
export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 + n, 1))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  first.setUTCDate(Math.min(d, last))
  return first.toISOString().slice(0, 10)
}

export function fmtWhen(t) {
  const k = new Date(new Date(t).getTime() + KL)
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  let h = k.getUTCHours(); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12
  return `${days[k.getUTCDay()]} ${k.getUTCDate()} ${mons[k.getUTCMonth()]} ${k.getUTCFullYear()}, ${h}:${String(k.getUTCMinutes()).padStart(2, '0')}${ap}`
}
