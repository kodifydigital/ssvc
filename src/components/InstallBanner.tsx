import { useState } from 'react'
import { useInstall } from '../lib/install'
import InstallButton from './InstallButton'

const KEY = 'ssvc.installBannerDismissedAt'

/** Bar pinned to the bottom of every public and member page on phones: install the app so event alerts reach the phone.
 *  Hidden once installed (and on computers). "Later" hides it for 3 days. */
export default function InstallBanner() {
  const { mode } = useInstall()
  const [hidden, setHidden] = useState(() => Date.now() - Number(localStorage.getItem(KEY) || 0) < 3 * 86_400_000)
  if (mode === 'none' || hidden) return null
  return (
    <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-gold/40 bg-court-2/95 p-3 shadow-[0_10px_40px_rgba(0,0,0,.6)] backdrop-blur-md" role="region" aria-label="Install the app">
      <img src="/logo.jpg" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold">Get event alerts on your phone</div>
        <div className="text-xs text-white/60">Add SSVC to your home screen</div>
      </div>
      <InstallButton variant="solid" label="Add" className="shrink-0" />
      <button onClick={() => { localStorage.setItem(KEY, String(Date.now())); setHidden(true) }} aria-label="Hide for now" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  )
}
