import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSignUp } from '@clerk/react/legacy'
import { passwordCheck } from '../../server/validate.js'
import { Spinner } from './Loading'
import PasswordField from './PasswordField'
import ConsentBox from './ConsentBox'

/** Clerk's own message for an API error, if there is one. */
const clerkMessage = (x: unknown) => {
  const e = x as { errors?: { code?: string; longMessage?: string; message?: string }[]; message?: string }
  if (e?.errors?.[0]?.code === 'form_identifier_exists') return 'EXISTS'
  return e?.errors?.[0]?.longMessage || e?.errors?.[0]?.message || e?.message || 'Something went wrong. Please try again.'
}

/**
 * Sign-up with our own password rules (8+ characters with upper, lower, number and symbol; no common passwords; nothing built from your email).
 * Clerk still checks leaked and weak passwords on its side, and sends the email verification code.
 */
export default function PasswordSignUp() {
  const { isLoaded, signUp, setActive } = useSignUp()
  const nav = useNavigate()
  const [step, setStep] = useState<'details' | 'code'>('details')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [agreed, setAgreed] = useState(false)

  const check = passwordCheck(password, { email })
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true); setErr('')
    if (!isLoaded || !emailOk || !check.ok || !agreed) return
    setBusy(true)
    try {
      await signUp.create({ emailAddress: email.trim().toLowerCase(), password })
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' })
      setStep('code'); setInfo(`We sent a 6-digit code to ${email.trim().toLowerCase()}.`)
    } catch (x) { setErr(clerkMessage(x)) } finally { setBusy(false) }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    if (!isLoaded) return
    setBusy(true); setErr('')
    try {
      const r = await signUp.attemptEmailAddressVerification({ code: code.trim() })
      if (r.status === 'complete' && r.createdSessionId) { await setActive({ session: r.createdSessionId }); nav('/register') }
      else setErr('We could not finish creating your account. Please try again.')
    } catch (x) { setErr(clerkMessage(x)) } finally { setBusy(false) }
  }

  async function resend() {
    setErr(''); setInfo('')
    try { await signUp?.prepareEmailAddressVerification({ strategy: 'email_code' }); setInfo('A new code is on its way.') } catch (x) { setErr(clerkMessage(x)) }
  }

  const label = 'mb-1.5 block text-xs font-bold uppercase tracking-widest text-white/60'

  if (step === 'code') {
    return (
      <form onSubmit={verify} className="space-y-4">
        <h2 className="font-display text-3xl">CHECK YOUR EMAIL</h2>
        {info && <p role="status" className="text-sm text-white/70">{info}</p>}
        <label className="block"><span className={label}>Verification code</span>
          <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" className="input text-center text-2xl tracking-[.5em]" /></label>
        {err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        <button disabled={busy || code.length < 6} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Verify and continue</button>
        <div className="flex justify-between text-sm"><button type="button" onClick={resend} className="text-gold hover:underline">Send a new code</button><button type="button" onClick={() => { setStep('details'); setErr(''); setCode('') }} className="text-white/60 hover:underline">Use a different email</button></div>
      </form>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <label className="block"><span className={label}>Email address</span>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} onBlur={() => setTouched(true)} autoComplete="email" placeholder="Enter your email address" className="input" />
        {touched && !emailOk && <span role="alert" className="mt-1.5 block text-xs font-semibold text-[#ff9a90]">Enter a valid email address.</span>}
      </label>
      <PasswordField value={password} onChange={setPassword} who={{ email }} showErrors={touched} />
      {err === 'EXISTS' ? (
        <p role="alert" className="rounded-xl bg-gold/15 px-4 py-3 text-sm text-white/90 ring-1 ring-gold/40">This email already has an SSVC account, so you do not need to sign up again. <Link to="/login" className="font-bold text-gold hover:underline">Log in</Link> and choose <b>Member</b> or <b>Admin</b>. Forgot the password? <Link to="/forgot-password" className="font-bold text-gold hover:underline">Reset it</Link>.</p>
      ) : err && <p role="alert" className="rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
      <ConsentBox checked={agreed} onChange={setAgreed} error={touched} />
      <div id="clerk-captcha" />
      <button disabled={busy || !isLoaded} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}Continue</button>
      <p className="text-center text-sm text-white/65">Already have an account? <Link to="/login" className="font-bold text-gold hover:underline">Sign in</Link></p>
    </form>
  )
}
