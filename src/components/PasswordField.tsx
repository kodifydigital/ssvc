import { useState } from 'react'
import { passwordCheck } from '../../server/validate.js'

/** Password input with a show/hide eye and a live checklist of the password rules (8+ characters, upper, lower, number, symbol, nothing common or built from your email/name). */
export default function PasswordField({ value, onChange, who, label = 'Password', placeholder = 'Create a password', showErrors }: {
  value: string; onChange: (v: string) => void; who: { email?: string; name?: string }; label?: string; placeholder?: string; showErrors?: boolean
}) {
  const [show, setShow] = useState(false)
  const check = passwordCheck(value, who)
  return (
    <div>
      <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">{label}</span>
        <span className="relative block">
          <input type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} autoComplete="new-password" placeholder={placeholder} maxLength={72} className="input pr-12" />
          <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gold hover:text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {show ? <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.7 9.7 0 0 1 12 5c6 0 9.5 7 9.5 7a15 15 0 0 1-3.1 3.9M6.1 6.1C3.7 7.8 2.5 12 2.5 12S6 19 12 19a9.6 9.6 0 0 0 4.1-.9" /> : <><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" /><circle cx="12" cy="12" r="3" /></>}
            </svg>
          </button>
        </span>
      </label>
      <ul className="mt-2.5 grid gap-1 text-xs sm:grid-cols-2" aria-label="Password rules">
        {check.rules.map(r => (
          <li key={r.id} className={`flex items-center gap-2 ${r.ok ? 'text-emerald-300' : showErrors ? 'text-[#ff9a90]' : 'text-white/55'}`}>
            <span aria-hidden="true" className={`grid h-4 w-4 place-items-center rounded-full text-[10px] ${r.ok ? 'bg-emerald-400/25' : 'bg-white/10'}`}>{r.ok ? '✓' : ''}</span>{r.label}
            <span className="sr-only">{r.ok ? 'done' : 'not yet'}</span>
          </li>
        ))}
      </ul>
      {check.blocked && <p role="alert" className="mt-2 text-xs font-semibold text-[#ff9a90]">{check.blocked}</p>}
    </div>
  )
}
