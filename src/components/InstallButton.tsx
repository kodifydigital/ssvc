import { useState } from 'react'
import { useInstall } from '../lib/install'

/** "Add to Home Screen": one tap on Android/Chrome, step-by-step on iPhone. Renders nothing when already installed or not possible. */
export default function InstallButton({ className = '' }: { className?: string }) {
  const { mode, install } = useInstall()
  const [steps, setSteps] = useState(false)
  if (mode === 'none') return null
  return (
    <div className={className}>
      <button type="button" onClick={() => (mode === 'prompt' ? void install() : setSteps(s => !s))}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-gold/60 py-2.5 text-sm font-bold text-gold transition hover:bg-gold/10">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>
        Add SSVC to your home screen
      </button>
      {steps && (
        <ol className="mt-3 list-decimal space-y-1 rounded-2xl bg-white/5 py-3 pl-8 pr-4 text-left text-sm text-white/80">
          <li>Tap the <b>Share</b> button at the bottom of Safari.</li>
          <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>, then open SSVC from your home screen.</li>
        </ol>
      )}
    </div>
  )
}
