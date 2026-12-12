import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { SignIn } from '@clerk/react'
import { clerkAppearance } from '../lib/clerk'
import { motion } from 'framer-motion'
import { ApiError, MEMBERSHIP, POSITIONS, register, useMe } from '../lib/api'
import { usePaymentSettings } from '../components/PaymentPanel'
import { fmtMoney } from '../lib/format'
import { PageLoading } from '../components/Loading'
import LoginSwitch from '../components/LoginSwitch'
import PasswordSignUp from '../components/PasswordSignUp'
import ConsentBox from '../components/ConsentBox'
import RefreshOverlay from '../components/RefreshOverlay'
import { birthdayProblem, formatIc, icBirthday, icGender, icProblem, nameProblem, phoneProblem, textProblem } from '../../server/validate.js'

/** Small red message under a field. Renders nothing when there is no message. */
const Err = ({ msg }: { msg: string | false }) => (msg ? <p role="alert" className="mt-1.5 text-xs font-semibold text-[#ff9a90]">{msg}</p> : null)

export function Shell({ title, sub, action, children }: { title: string; sub: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 pb-12 pt-28">
      <div className="absolute -left-32 top-20 h-96 w-96 rounded-full bg-sky/25 blur-3xl" />
      <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-spike/25 blur-3xl" />
      <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-xl rounded-[2rem] border-t-2 border-gold/60 bg-gradient-to-br from-white/[.09] to-spike/15 p-8 shadow-[0_0_60px_rgba(229,37,27,.2)] ring-1 ring-gold/25 backdrop-blur-xl md:p-10">
        <img src="/logo.jpg" alt="SSVC logo" className="absolute -right-4 -top-10 h-24 w-24 rounded-2xl shadow-[0_0_40px_rgba(229,37,27,.5)]" />
        <h1 className="pr-16 font-display text-6xl">{title}</h1>
        <div className="mb-7 mt-1 flex items-start justify-between gap-3"><p className="text-white/65">{sub}</p>{action}</div>
        <RefreshOverlay>{children}</RefreshOverlay>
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
  name: string; ic: string; birthday: string; phone: string; gender: string
  hasPlayed?: boolean; positions: string[]; playedTournament?: boolean; otherClub: string
  consent?: boolean; reason: string; readyTraining?: boolean; readyTournament?: boolean; agree?: boolean
}

const STEPS = ['Maklumat Peribadi', 'Maklumat Sukan', 'Maklumat Keahlian']
const PERSONAL = ['name', 'ic_number', 'phone', 'gender', 'birthday']

function ProfileForm() {
  const nav = useNavigate()
  const cfg = usePaymentSettings()
  const form = useRef<HTMLFormElement>(null)
  const [step, setStep] = useState(0)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [d, setD] = useState<Data>({ name: '', ic: '', birthday: '', phone: '', gender: '', positions: [], otherClub: '', reason: '' })
  const set = <K extends keyof Data>(k: K, v: Data[K]) => setD(x => ({ ...x, [k]: v }))
  const icDigits = d.ic.replace(/\D/g, '')
  // Messages appear under a field once the person has left it (or tried to continue), not while they are still typing.
  const [shown, setShown] = useState<Record<string, boolean>>({})
  const see = (k: string) => setShown(s => ({ ...s, [k]: true }))

  const nameErr = nameProblem(d.name)
  const icErr = icProblem(icDigits, d.birthday, d.gender)
  const birthdayErr = birthdayProblem(d.birthday) || (d.birthday && icDigits.length === 12 && icBirthday(icDigits) && icBirthday(icDigits) !== d.birthday ? 'This does not match the date of birth in your IC number.' : '')
  const phoneErr = phoneProblem(d.phone)
  const genderErr = d.gender ? '' : 'Please choose Lelaki or Perempuan.'

  /** Typing the IC: dashes are added, and the date of birth and gender are filled in from it. */
  function onIc(raw: string) {
    const ic = formatIc(raw)
    const digits = ic.replace(/\D/g, '')
    setD(x => {
      const next = { ...x, ic }
      if (digits.length === 12 && !icProblem(digits)) {
        next.birthday = icBirthday(digits) ?? x.birthday
        next.gender = icGender(digits) ?? x.gender
      }
      return next
    })
  }

  /** Checks the questions of the current page. Returns an error message, or '' when the page is complete. */
  function problem(): string {
    if (step === 0) {
      setShown({ name: true, ic: true, birthday: true, phone: true, gender: true })
      return nameErr || icErr || birthdayErr || phoneErr || genderErr
    }
    if (!form.current?.reportValidity()) return ' '
    if (step === 1) {
      if (d.hasPlayed === undefined || d.playedTournament === undefined) return 'Please answer all the questions.'
      if (d.positions.length === 0) return 'Choose at least one playing position.'
      const t = textProblem(d.otherClub, 'Your answer about other clubs')
      if (t) return t
    }
    if (step === 2) {
      const t = textProblem(d.reason, 'Your reason for joining')
      if (t) return t
      if (d.readyTraining === undefined || d.readyTournament === undefined || d.agree === undefined) return 'Please answer all the questions.'
      if (!d.agree) return 'You need to agree to follow the club rules to become a member.'
      if (!d.consent) return 'Please tick the box to agree to the Privacy Notice and Terms & Conditions.'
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
        name: d.name.trim(), ic_number: icDigits, birthday: d.birthday, phone: d.phone, gender: d.gender,
        has_played: d.hasPlayed, positions: d.positions, played_tournament: d.playedTournament, other_club_experience: d.otherClub.trim(),
        join_reason: d.reason.trim(), ready_training: d.readyTraining, ready_tournament: d.readyTournament, agreed_rules: d.agree, consent: d.consent === true,
      })
      nav('/status')
    } catch (x) {
      setErr((x as Error).message)
      if (x instanceof ApiError && Object.keys(x.errors).some(k => PERSONAL.includes(k))) setStep(0)
    } finally { setBusy(false) }
  }

  return (
    <Shell title="JOIN THE TEAM" sub="Pendaftaran keahlian SSVC. Almost done: tell us about you. You can pay now or later.">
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
            <div>
              <Field label="Nama penuh (huruf besar)" hint="Full name as in your IC, in capital letters"><input required value={d.name} onChange={e => set('name', e.target.value.toUpperCase())} onBlur={() => see('name')} className="input uppercase" placeholder="NAMA PENUH" autoComplete="name" maxLength={120} /></Field>
              <Err msg={shown.name && nameErr} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Field label="No. kad pengenalan" hint="IC number: the dashes are added for you"><input required value={d.ic} onChange={e => onIc(e.target.value)} onBlur={() => see('ic')} className="input tracking-wider" placeholder="000501-10-1234" inputMode="numeric" autoComplete="off" maxLength={14} /></Field>
                <Err msg={(shown.ic || icDigits.length === 12) && icErr} />
              </div>
              <div>
                <Field label="Tarikh lahir" hint="Date of birth (filled in from your IC)"><input type="date" required value={d.birthday} onChange={e => set('birthday', e.target.value)} onBlur={() => see('birthday')} min="1920-01-01" max={new Date().toISOString().slice(0, 10)} className="input" /></Field>
                <Err msg={shown.birthday && birthdayErr} />
              </div>
              <div>
                <Field label="No. telefon / WhatsApp" hint="Malaysian mobile number we can reach you on"><input required value={d.phone} onChange={e => set('phone', e.target.value)} onBlur={() => see('phone')} className="input" placeholder="012-3456789" inputMode="tel" autoComplete="tel" maxLength={16} /></Field>
                <Err msg={shown.phone && phoneErr} />
              </div>
              <fieldset>
                <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/60">Jantina <span className="font-normal normal-case tracking-normal text-white/45">· Gender</span></legend>
                <div className="flex gap-3" role="radiogroup" aria-label="Gender">
                  {([['Male', 'Lelaki'], ['Female', 'Perempuan']] as const).map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={d.gender === v} onClick={() => { set('gender', v); see('gender') }}
                      className={`flex-1 rounded-xl border px-4 py-3 text-sm font-bold transition ${d.gender === v ? 'btn-fire border-transparent text-white' : 'border-white/25 hover:bg-white/10'}`}>{label}</button>
                  ))}
                </div>
                <Err msg={shown.gender && genderErr} />
              </fieldset>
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
            <div className="rounded-2xl bg-gold/10 px-5 py-4 ring-1 ring-gold/40">
              <div className="flex items-baseline justify-between"><span className="font-display text-2xl">{MEMBERSHIP.name}</span><span className="font-display text-3xl text-gold">{cfg ? fmtMoney(cfg.price) : ''} <span className="font-body text-sm text-white/60">/ {MEMBERSHIP.per}</span></span></div>
              <p className="mt-1 text-sm text-white/70">Pay any time after signing up. Your 12 months start from the day you pay, and events unlock once you are a paid member.</p>
            </div>
          </>
        )}

        {step === 2 && <ConsentBox checked={d.consent === true} onChange={v => set('consent', v)} error={!!err && !d.consent} />}
        <p className="text-xs text-white/45">Segala maklumat yang diberikan akan digunakan untuk urusan rasmi kelab sahaja.</p>
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}

        <div className="flex gap-3">
          {step > 0 && <button type="button" onClick={() => { setErr(''); setStep(step - 1) }} className="rounded-full border border-white/25 px-6 py-3.5 font-bold hover:bg-white/10">Back</button>}
          <button disabled={busy} className="btn-fire flex-1 rounded-full py-3.5 font-bold transition hover:scale-[1.02] disabled:opacity-60">{step < 2 ? 'Next' : busy ? 'Saving...' : 'Finish registration'}</button>
        </div>
              </form>
    </Shell>
  )
}

export function Register() {
  const { user, signedIn, loaded } = useMe()
  if (!loaded || (signedIn && user === undefined)) return <PageLoading />
  if (user?.role === 'member') return <Navigate to="/status" />
  if (signedIn) return <ProfileForm />
  return (
    <Shell title="JOIN THE TEAM" sub="Step 1: create your SSVC account. Step 2: tell us about you.">
      <PasswordSignUp />
    </Shell>
  )
}

export function Login() {
  const { user, signedIn, loaded } = useMe()
  if (!loaded || (signedIn && user === undefined)) return <PageLoading />
  if (signedIn) return <Navigate to={user?.role === 'member' ? '/status' : '/register'} />
  return (
    <Shell title="WELCOME BACK" sub="Log in to see your membership.">
      <LoginSwitch mode="member" />
      <SignIn routing="hash" signUpUrl="/register" forceRedirectUrl="/status" appearance={clerkAppearance} />
      <p className="mt-4 text-center text-sm"><Link to="/forgot-password" className="font-bold text-gold hover:underline">Forgot your password?</Link></p>
    </Shell>
  )
}
