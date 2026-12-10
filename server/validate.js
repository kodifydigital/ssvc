// Registration checks shared by the web form (src/pages/Auth.tsx) and the API (server/app.js).
// Keep this file free of Node-only imports: the browser bundles it too.
import { today } from './time.js'

/** '9001011234' -> '900101-12-34' as the user types. Digits only, 12 max. */
export function formatIc(raw) {
  const d = String(raw ?? '').replace(/\D/g, '').slice(0, 12)
  return d.length <= 6 ? d : d.length <= 8 ? `${d.slice(0, 6)}-${d.slice(6)}` : `${d.slice(0, 6)}-${d.slice(6, 8)}-${d.slice(8)}`
}

// Place-of-birth codes that exist on Malaysian IC cards (states, old state codes, foreign-born, unknown).
const badPlace = pb => pb === 0 || (pb >= 17 && pb <= 20) || pb === 69 || pb === 70

/** Date of birth encoded in the IC ('YYYY-MM-DD'), or null if the date does not exist. */
export function icBirthday(ic) {
  const d = String(ic).replace(/\D/g, '')
  if (d.length < 6) return null
  const yy = +d.slice(0, 2), mm = +d.slice(2, 4), dd = +d.slice(4, 6)
  const nowYY = +today().slice(2, 4)
  const year = yy > nowYY ? 1900 + yy : 2000 + yy
  const dt = new Date(Date.UTC(year, mm - 1, dd))
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== mm - 1 || dt.getUTCDate() !== dd) return null
  const iso = dt.toISOString().slice(0, 10)
  return iso > today() ? null : iso
}

/** Last IC digit: odd = male, even = female. */
export const icGender = ic => { const d = String(ic).replace(/\D/g, ''); return d.length === 12 ? (+d[11] % 2 ? 'Male' : 'Female') : null }

/** Returns an error message, or '' when the IC number is valid (and agrees with birthday/gender when given). */
export function icProblem(ic, birthday = '', gender = '') {
  const d = String(ic ?? '').replace(/\D/g, '')
  if (d.length !== 12) return 'The IC number must have 12 digits, e.g. 000501-10-1234.'
  const born = icBirthday(d)
  if (!born) return 'The first 6 digits must be a real date of birth (YYMMDD), e.g. 000501.'
  if (badPlace(+d.slice(6, 8))) return 'The middle 2 digits (place of birth code) are not valid.'
  if (/^(\d)\1{11}$/.test(d)) return 'Please enter your real IC number.'
  if (birthday && birthday !== born) return `Your IC number says you were born on ${born}, but the date of birth you entered is different.`
  if (gender && icGender(d) !== gender) return `Your IC number is for ${icGender(d) === 'Male' ? 'a male' : 'a female'}, but you chose ${gender === 'Male' ? 'Lelaki (Male)' : 'Perempuan (Female)'}.`
  return ''
}

/** Malaysian mobile number -> '0123456789' or '' if it is not one. Accepts 012-345 6789, +6012 3456789, 6012... */
export function normalizePhone(raw) {
  let d = String(raw ?? '').replace(/[\s\-().]/g, '')
  if (!/^\+?\d+$/.test(d)) return ''
  d = d.replace(/^\+/, '')
  if (d.startsWith('60')) d = '0' + d.slice(2)
  return /^01\d{8,9}$/.test(d) && !/^(\d)\1+$/.test(d) ? d : ''
}
export const phoneProblem = raw => (normalizePhone(raw) ? '' : 'Enter a Malaysian mobile number, e.g. 012-3456789.')

/** Full name: letters, spaces and . ' @ / - only, at least two words. */
export function nameProblem(raw) {
  const n = String(raw ?? '').trim().replace(/\s+/g, ' ')
  if (!/^[\p{L}\p{M}][\p{L}\p{M} .'@/-]*$/u.test(n)) return 'Use letters only for your name (no numbers or symbols).'
  const letters = n.replace(/[^\p{L}]/gu, '')
  if (letters.length < 4 || n.split(' ').length < 2) return 'Please enter your full name as in your IC (at least two words).'
  if (/^(.)\1+$/u.test(letters)) return 'Please enter your real name.'
  return ''
}

/** Free-text answers: not just spaces, symbols or one repeated character. */
export function textProblem(raw, what = 'This answer') {
  const t = String(raw ?? '').trim()
  const letters = t.replace(/[^\p{L}]/gu, '')
  if (t.length < 3 || letters.length < 2) return `${what} is too short. Please write a proper answer (write "Tiada" if none).`
  if (/^(.)\1+$/u.test(letters.toLowerCase())) return `${what} does not look real. Please write a proper answer.`
  return ''
}

/** Date of birth: a real date, in the past, aged 10 to 100. */
export function birthdayProblem(b) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b))) return 'Enter your date of birth.'
  const t = today()
  if (b >= t) return 'Date of birth must be in the past.'
  const age = (new Date(t) - new Date(b)) / (365.25 * 86400e3)
  if (age < 10) return 'You must be at least 10 years old to join.'
  if (age > 100) return 'Please check your date of birth.'
  return ''
}
