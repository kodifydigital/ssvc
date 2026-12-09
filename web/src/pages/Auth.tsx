import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ApiError, MEMBERSHIP, POSITIONS, login, register } from '../lib/api'
import { usePaymentSettings } from '../components/PaymentPanel'
import { fmtMoney } from '../lib/format'

export function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 pb-12 pt-28">
      <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-sky/25 blur-3xl" />
      <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-spike/25 blur-3xl" />
      <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-xl rounded-[2rem] border-t-2 border-gold/60 bg-gradient-to-br from-white/[.09] to-spike/15 p-8 shadow-[0_0_60px_rgba(229,37,27,.2)] ring-1 ring-gold/25 backdrop-blur-xl md:p-10">
        <img src="/logo.jpg" alt="SSVC logo" className="absolute -right-4 -top-10 h-24 w-24 rounded-2xl shadow-[0_0_40px_rgba(229,37,27,.5)]" />
        <h1 className="pr-16 font-display text-6xl">{title}</h1>
        <p className="mb-7 mt-1 text-white/65">{sub}</p>
        {children}
      </motion.div>
    </div>
  )
}

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-white/45">{hint}</span>}
  </label>
)

/** Two pill buttons (e.g. YA / TIDAK) that behave like a required radio group. */
function Choice({ label, value, onChange, options }: { label: string; value: boolean | undefined; onChange: (v: boolean) => void; options: [string, string] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/60">{label}</legend>
      <div className="flex gap-3" role="radiogroup" aria-label={label}>
        {([true, false] as const).map((v, i) => (
          <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
            className={`flex-1 rounded-full border px-5 py-2.5 text-sm font-bold transition ${value === v ? 'btn-fire border-transparent text-white' : 'border-white/25 hover:bg-white/10'}`}>{options[i]}</button>
        ))}
      </div>
    </fieldset>
  )
}

interface Data {
  email: string; name: string; ic: string; birthday: string; phone: string; gender: string
  hasPlayed?: boolean; positions: string[]; playedTournament?: boolean; otherClub: string
  reason: string; readyTraining?: boolean; readyTournament?: boolean; agree?: boolean
  password: string; confirm: string
}

const STEPS = ['Maklumat Peribadi', 'Maklumat Sukan', 'Maklumat Keahlian']
const PERSONAL = ['email', 'name', 'ic_number', 'phone', 'gender', 'birthday']

export function Register() {
  const nav = useNavigate()
  const cfg = usePaymentSettings()
  const form = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [d, setD] = useState<Data>({ email: '', name: '', ic: '', birthday: '', phone: '', gender: '', positions: [], otherClub: '', reason: '', password: '', confirm: '' })
  const set = <K extends keyof Data>(k: K, v: Data[K]) => setD(x => ({ ...x, [k]: v }))
  const icDigits = d.ic.replace(/\D/g, '')

  /** Checks the questions of the current page. Returns an error message, or '' when the page is complete. */
  function problem(): string {
    if (!form.current?.reportValidity()) return ' '
    if (step === 0 && icDigits.length !== 12) return 'The IC number must have 12 digits, e.g. 000501-10-1234.'
    if (step === 1) {
      if (d.hasPlayed === undefined || d.playedTournament === undefined) return 'Please answer all the questions.'
      if (d.positions.length === 0) return 'Choose at least one playing position.'
    }
    if (step === 2) {
      if (d.readyTraining === undefined || d.readyTournament === undefined || d.agree === undefined) return 'Please answer all the questions.'
      if (!d.agree) return 'You need to agree to follow the club rules to become a member.'
      if (d.password.length < 8) return 'Password must be at least 8 characters.'
      if (d.password !== d.confirm) return 'Passwords do not match.'
    }
    return ''
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const p = problem()
    if (p) return setErr(p.trim())
    setErr('')
    if (step < 2) return setStep(step + 1)
    setBusy(true)
    try {
      await register({
        email: d.email.trim(), name: d.name.trim(), ic_number: icDigits, birthday: d.birthday, phone: d.phone, gender: d.gender,
        has_played: d.hasPlayed, positions: d.positions, played_tournament: d.playedTournament, other_club_experience: d.otherClub.trim(),
        join_reason: d.reason.trim(), ready_training: d.readyTraining, ready_tournament: d.readyTournament, agreed_rules: d.agree,
        password: d.password, password_confirmation: d.confirm,
      })
      nav('/status')
    } catch (x) {
      setErr((x as Error).message)
      if (x instanceof ApiError && Object.keys(x.errors).some(k => PERSONAL.includes(k))) setStep(0)
    } finally { setBusy(false) }
  }

  return (
    <Shell title="JOIN THE TEAM" sub="Pendaftaran keahlian SSVC. You can pay now or later.">
      <ol className="mb-2 flex gap-2 sm:mb-6" aria-label="Registration steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <div className={`h-1.5 rounded-full ${i <= step ? 'bg-gradient-to-r from-spike to-sky' : 'bg-white/15'}`} />
            <div className={`mt-1.5 hidden text-[11px] font-bold uppercase tracking-wider sm:block ${i === step ? 'text-gold' : 'text-white/40'}`}>{i + 1}. {s}</div>
          </li>
        ))}
      </ol>
      <p className="mb-5 text-xs font-bold uppercase tracking-wider text-gold sm:hidden">{step + 1} / 3 · {STEPS[step]}</p>

      <form ref={form} onSubmit={submit} className="space-y-4">
        {step === 0 && (
          <>
            <Field label="Email"><input type="email" required value={d.email} onChange={e => set('email', e.target.value)} className="input" placeholder="you@email.com" autoComplete="email" /></Field>
            <Field label="Nama penuh (huruf besar)" hint="Full name, in capital letters"><input required value={d.name} onChange={e => set('name', e.target.value.toUpperCase())} className="input uppercase" placeholder="NAMA PENUH" autoComplete="name" maxLength={120} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="No. kad pengenalan" hint="IC number, 12 digits"><input required value={d.ic} onChange={e => set('ic', e.target.value)} className="input" placeholder="000501-10-1234" inputMode="numeric" pattern="[0-9\- ]{12,16}" maxLength={16} /></Field>
              <Field label="Tarikh lahir" hint="Date of birth"><input type="date" required value={d.birthday} onChange={e => set('birthday', e.target.value)} max={new Date().toISOString().slice(0, 10)} className="input" /></Field>
              <Field label="No. telefon / WhatsApp" hint="A number we can easily reach you on"><input required value={d.phone} onChange={e => set('phone', e.target.value)} className="input" placeholder="012-3456789" inputMode="tel" pattern="\+?[0-9 \-]{9,15}" autoComplete="tel" /></Field>
              <Field label="Jantina" hint="Gender">
                <select required value={d.gender} onChange={e => set('gender', e.target.value)} className="input"><option value="" disabled>Select</option><option value="Male">Lelaki (Male)</option><option value="Female">Perempuan (Female)</option></select>
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Choice label="Pernah bermain bola tampar?" value={d.hasPlayed} onChange={v => set('hasPlayed', v)} options={['PERNAH', 'TIDAK PERNAH']} />
            <fieldset>
              <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/60">Posisi permainan pilihan</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {POSITIONS.map(pos => {
                  const on = d.positions.includes(pos)
                  return (
                    <label key={pos} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm transition ${on ? 'border-gold bg-gold/15' : 'border-white/20 hover:bg-white/10'}`}>
                      <input type="checkbox" checked={on} onChange={() => set('positions', on ? d.positions.filter(x => x !== pos) : [...d.positions, pos])} className="h-4 w-4 accent-[#f6b92b]" />
                      {pos}
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <Choice label="Pernah menyertai kejohanan? (tournament)" value={d.playedTournament} onChange={v => set('playedTournament', v)} options={['PERNAH', 'TIDAK PERNAH']} />
            <Field label="Pengalaman bermain dalam kelab atau pasukan lain?" hint="Experience in other clubs or teams. Write “Tiada” if none.">
              <textarea required rows={2} maxLength={500} value={d.otherClub} onChange={e => set('otherClub', e.target.value)} className="input" />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field label="Tujuan menyertai SSVC" hint="Why do you want to join SSVC?">
              <textarea required rows={2} maxLength={500} value={d.reason} onChange={e => set('reason', e.target.value)} className="input" />
            </Field>
            <Choice label="Bersedia menghadiri latihan secara berkala?" value={d.readyTraining} onChange={v => set('readyTraining', v)} options={['YA', 'TIDAK']} />
            <Choice label="Bersedia menyertai kejohanan mewakili SSVC?" value={d.readyTournament} onChange={v => set('readyTournament', v)} options={['YA', 'TIDAK']} />
            <Choice label="Bersetuju mematuhi peraturan kelab?" value={d.agree} onChange={v => set('agree', v)} options={['YA', 'TIDAK']} />
            <div className="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
              <Field label="Password"><input type="password" required minLength={8} value={d.password} onChange={e => set('password', e.target.value)} className="input" placeholder="Min 8 characters" autoComplete="new-password" /></Field>
              <Field label="Confirm password"><input type="password" required value={d.confirm} onChange={e => set('confirm', e.target.value)} className="input" autoComplete="new-password" /></Field>
            </div>
            <div className="rounded-2xl bg-gold/10 px-5 py-4 ring-1 ring-gold/40">
              <div className="flex items-baseline justify-between"><span className="font-display text-2xl">{MEMBERSHIP.name}</span><span className="font-display text-3xl text-gold">{cfg ? fmtMoney(cfg.price) : ''} <span className="font-body text-sm text-white/60">/ {MEMBERSHIP.per}</span></span></div>
              <p className="mt-1 text-sm text-white/70">Pay any time after signing up. Your 12 months start from the day you pay, and events unlock once you are a paid member.</p>
            </div>
          </>
        )}

        <p className="text-xs text-white/45">Segala maklumat yang diberikan akan digunakan untuk urusan rasmi kelab sahaja.</p>
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

        <div className="flex gap-3">
          {step > 0 && <button type="button" onClick={() => { setErr(''); setStep(step - 1) }} className="rounded-full border border-white/25 px-6 py-3.5 font-bold hover:bg-white/10">Back</button>}
          <button disabled={busy} className="btn-fire flex-1 rounded-full py-3.5 font-bold transition hover:scale-[1.02] disabled:opacity-60">{step < 2 ? 'Next' : busy ? 'Creating account...' : 'Create my account'}</button>
        </div>
        <p className="text-center text-sm text-white/60">Already a member? <Link to="/login" className="font-bold text-gold">Log in</Link></p>
      </form>
    </Shell>
  )
}

export function Login() {
  const nav = useNavigate()
  const [err, setErr] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    try { await login(String(f.get('email')), String(f.get('password'))); nav('/status') } catch (x) { setErr((x as Error).message) }
  }
  return (
    <Shell title="WELCOME BACK" sub="Log in to see your membership.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input name="email" type="email" required className="input" autoComplete="email" /></Field>
        <Field label="Password"><input name="password" type="password" required className="input" autoComplete="current-password" /></Field>
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        <button className="btn-fire w-full rounded-full py-3.5 font-bold transition hover:scale-[1.02]">Log in</button>
        <p className="text-center text-sm text-white/60">New here? <Link to="/register" className="font-bold text-gold">Join now</Link></p>
      </form>
    </Shell>
  )
}
