import { useState } from 'react'
import { useMe, acceptConsent, logout } from '../lib/api'
import { CONSENT_VERSION } from '../lib/legal'
import ConsentBox from './ConsentBox'
import { Spinner } from './Loading'

/** Asks existing members to agree again when the Privacy Notice or Terms changed (or they joined before consent was recorded). */
export default function ConsentGate() {
  const { user, refresh } = useMe()
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!user || user.role !== 'member' || user.consent_version === CONSENT_VERSION) return null
  async function accept() {
    if (!ok) return setErr('x')
    setBusy(true); setErr('')
    try { await acceptConsent(); await refresh() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true" aria-label="Privacy Notice and Terms">
      <div className="my-auto w-full max-w-lg rounded-[2rem] border-t-2 border-gold/60 bg-court-2 p-6 ring-1 ring-white/10">
        <h2 className="font-display text-3xl">PRIVACY NOTICE &amp; TERMS</h2>
        <p className="mt-2 text-sm text-white/75">{user.consent_version ? 'We updated our Privacy Notice and Terms & Conditions.' : 'To follow the Personal Data Protection Act (PDPA), we need your agreement to our Privacy Notice and Terms & Conditions.'} Please read and agree to keep using SSVC.</p>
        <p className="mt-1 text-sm text-white/55">{user.consent_version ? 'Kami telah mengemas kini Notis Privasi dan Terma & Syarat kami.' : 'Untuk mematuhi PDPA, kami memerlukan persetujuan anda terhadap Notis Privasi dan Terma & Syarat kami.'}</p>
        <div className="mt-4"><ConsentBox checked={ok} onChange={v => { setOk(v); setErr('') }} error={err === 'x'} /></div>
        {err && err !== 'x' && <p role="alert" className="mt-3 rounded-xl bg-spike/20 px-4 py-2 text-sm text-spike">{err}</p>}
        <div className="mt-4 flex gap-3">
          <button onClick={() => void accept()} disabled={busy} className="btn-fire flex flex-1 items-center justify-center gap-2 rounded-full py-3.5 font-bold disabled:opacity-60">{busy && <Spinner size={16} />}I agree</button>
          <button onClick={() => void logout().then(() => { location.href = '/' })} className="rounded-full border border-white/25 px-5 py-3.5 text-sm font-bold hover:bg-white/10">Log out</button>
        </div>
      </div>
    </div>
  )
}
