import { useState } from 'react'
import { useInstall } from '../lib/install'
import InstallButton from './InstallButton'

const KEY = 'ssvc.installBannerDismissedAt'

/** A card at the top of the member pages: install the app so event alerts reach the phone. Hidden once installed; "Later" hides it for a week. */
export default function InstallBanner() {
  const { mode } = useInstall()
  const [hidden, setHidden] = useState(() => Date.now() - Number(localStorage.getItem(KEY) || 0) < 7 * 86_400_000)
  if (mode === 'none' || hidden) return null
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-3xl border border-gold/30 bg-gradient-to-br from-gold/15 to-spike/10 p-5 sm:flex-row sm:items-center">
      <img src="/logo.jpg" alt="" className="h-14 w-14 shrink-0 rounded-xl" />
      <div className="flex-1">
        <div className="font-bold">Get event alerts on your phone</div>
        <p className="text-sm text-white/70">Add SSVC to your home screen. Then we can tell you the moment a new event is posted, even when the app is closed.</p>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:w-56">
        <InstallButton variant="solid" />
        <button onClick={() => { localStorage.setItem(KEY, String(Date.now())); setHidden(true) }} className="text-xs text-white/50 hover:text-white">Later</button>
      </div>
    </div>
  )
}
