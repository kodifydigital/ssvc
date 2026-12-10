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

// ---- passwords ---------------------------------------------------------------------------------------------
// Clerk itself rejects leaked passwords (Have I Been Pwned) and weak ones (zxcvbn "Strong"); these are our own extra rules.
const COMMON = new Set(`password password1 password12 password123 password1234 passw0rd p@ssw0rd p@ssword p@ssw0rd1 pass1234 qwerty qwerty1 qwerty12 qwerty123 qwertyuiop qwerty123456 qwertyui
123456 1234567 12345678 123456789 1234567890 12345 123123 111111 000000 654321 123321 112233 121212 666666 7777777 987654321 abc123 abc12345 abcd1234 abcdefgh 1q2w3e4r 1q2w3e 1qaz2wsx
iloveyou iloveyou1 letmein welcome welcome1 welcome123 admin admin123 admin1234 administrator root toor login master hello hello123 monkey dragon football baseball soccer batman superman
sunshine princess shadow michael jennifer jordan trustno1 whatever freedom starwars zaq12wsx asdfgh asdfghjk asdf1234 zxcvbn zxcvbnm zxcv1234 changeme default guest test test123 test1234 secret
volleyball ssvc shrimp spikers shrimpspikers kodify kodifydigital malaysia kualalumpur sayang cintakamu abcd123 passwd letmein123 monkey123 dragon123 master123 hello1234 iloveyou123`.split(/\s+/))

const leet = s => s.toLowerCase().replace(/@/g, 'a').replace(/\$/g, 's').replace(/[!|]/g, 'i').replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
const strip = s => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const SEQ = 'abcdefghijklmnopqrstuvwxyz0123456789'
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890']
const hasRun = (p, n) => {
  const l = p.toLowerCase()
  for (let i = 0; i + n <= l.length; i++) {
    const w = l.slice(i, i + n), r = [...w].reverse().join('')
    if (SEQ.includes(w) || SEQ.includes(r) || KEYS.some(k => k.includes(w) || k.includes(r))) return true
  }
  return false
}

/**
 * Checks a new password. `who` = { email, name } so it cannot be built from the person's own details.
 * Returns the rule list (for a live checklist) and the first blocking reason beyond those rules, if any.
 */
export function passwordCheck(password, who = {}) {
  const p = String(password ?? '')
  const rules = [
    { id: 'length', label: 'At least 8 characters', ok: p.length >= 8 },
    { id: 'lower', label: 'A lowercase letter (a-z)', ok: /[a-z]/.test(p) },
    { id: 'upper', label: 'An uppercase letter (A-Z)', ok: /[A-Z]/.test(p) },
    { id: 'number', label: 'A number (0-9)', ok: /\d/.test(p) },
    { id: 'symbol', label: 'A symbol, like ! @ # $ % & *', ok: /[^A-Za-z0-9\s]/.test(p) },
  ]
  let blocked = ''
  if (p.length > 72) blocked = 'Use at most 72 characters.'
  else if (/\s/.test(p)) blocked = 'Spaces are not allowed.'
  else if (p.length >= 8) {
    const norm = strip(leet(p)), plain = strip(p)
    const email = String(who.email ?? '').toLowerCase()
    const parts = [email.split('@')[0], ...String(who.name ?? '').toLowerCase().split(/\s+/)].map(strip).filter(x => x.length >= 3)
    if ([...COMMON].some(c => plain === c || norm === strip(leet(c)) || (c.length >= 6 && (plain.startsWith(c) || norm.startsWith(strip(leet(c)))) && plain.length <= c.length + 4))) blocked = 'That password is too common. Choose something harder to guess.'
    else if (parts.some(x => plain.includes(x) || norm.includes(strip(leet(x))))) blocked = 'Your password must not contain your email or name.'
    else if (/(.)\1{3,}/.test(p)) blocked = 'Avoid repeating the same character many times.'
    else if (hasRun(p, 5)) blocked = 'Avoid simple sequences like 12345 or qwerty.'
  }
  return { rules, ok: rules.every(r => r.ok) && !blocked, blocked }
}
