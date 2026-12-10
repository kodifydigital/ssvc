import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSignIn } from '@clerk/react/legacy'
import { Shell } from './Auth'
import PasswordField from '../components/PasswordField'
import { Spinner } from '../components/Loading'
import { passwordCheck } from '../../server/validate.js'

const clerkMessage = (x: unknown) => {
  const e = x as { errors?: { code?: string; longMessage?: string; message?: string }[]; message?: string }
  const first = e?.errors?.[0]
  if (first?.code === 'form_identifier_not_found') return 'We could not find an account with that email.'
  return first?.longMessage || first?.message || e?.message || 'Something went wrong. Please try again.'
}

/** Reset a forgotten password: email, then the 6-digit code together with the new password. Uses the same password rules as sign-up. */
export default function ForgotPassword() {
  const { isLoaded, signIn, setActive } = useSignIn()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const asAdmin = params.get('as') === 'admin'
  const back = asAdmin ? '/admin/login' : '/login'

  const [step, setStep] = useState<'email' | 'reset'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [tried, setTried] = useState(false)

  const cleanEmail = email.trim().toLowerCase()
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)

  async function sendCode(e?: FormEvent) {
    e?.preventDefault()
    setErr(''); setInfo(''); setTried(true)
    if (!isLoaded || !emailOk) return
    setBusy(true)
    try {
      await signIn.create({ strategy: 'reset_password_email_code', identifier: cleanEmail })
      setStep('reset'); setInfo(`We sent a 6-digit code to ${cleanEmail}.`)
    } catch (x) { setErr(clerkMessage(x)) } finally { setBusy(false) }
  }

  async function reset(e: FormEvent) {
    e.preventDefault()
    setErr(''); setTried(true)
    if (!isLoaded || code.length < 6 || !passwordCheck(password, { email: cleanEmail }).ok) return
    setBusy(true)
    try {
      const r = await signIn.attemptFirstFactor({ strategy: 'reset_password_email_code', code, password })
      if (r.status === 'complete' && r.createdSessionId) { await setActive({ session: r.createdSessionId }); nav(back) }
      else setErr('Your password was changed, but we could not sign you in automatically. Please log in with your new password.')
    } catch (x) { setErr(clerkMessage(x)) } finally { setBusy(false) }
  }

  return (
    <Shell title="RESET PASSWORD" sub={step === 'email' ? 'Enter your email and we will send you a code.' : 'Enter the code from your email and choose a new password.'}>
      {step === 'email' ? (
        <form onSubmit={sendCode} className="space-y-4" noValidate>
          <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Email address</span>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" autoFocus placeholder="Enter your email address" className="input" />
            {tried && !emailOk && <span role="alert" className="mt-1.5 block text-xs font-semibold text-[#ff9a90]">Enter a valid email address.</span>}
          </label>
          {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
          <button disabled={busy || !isLoaded} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Send code</button>
          <p className="text-center text-sm"><Link to={back} className="text-gold hover:underline">Back to log in</Link></p>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4" noValidate>
          {info && <p role="status" className="text-sm text-white/70">{info}</p>}
          <label className="block"><span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60">Verification code</span>
            <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" className="input text-center text-2xl tracking-[.5em]" /></label>
          <PasswordField label="New password" placeholder="Create a new password" value={password} onChange={setPassword} who={{ email: cleanEmail }} showErrors={tried} />
          {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
          <button disabled={busy} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Change password</button>
          <div className="flex justify-between text-sm"><button type="button" onClick={() => void sendCode()} className="text-gold hover:underline">Send a new code</button><button type="button" onClick={() => { setStep('email'); setErr(''); setCode(''); setPassword('') }} className="text-white/60 hover:underline">Use a different email</button></div>
        </form>
      )}
    </Shell>
  )
}
