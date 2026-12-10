import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useInstall } from '../lib/install'

const Download = () => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14" /></svg>

/** Step-by-step instructions for phones that cannot install with one tap. */
function Guide({ mode, onClose }: { mode: 'ios' | 'manual'; onClose: () => void }) {
  useEffect(() => { const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc) }, [onClose])
  const steps = mode === 'ios'
    ? [['Open this page in Safari', 'Add to Home Screen only works from Safari on iPhone and iPad.'], ['Tap the Share button', 'The square with an arrow pointing up, at the bottom of the screen.'], ['Choose "Add to Home Screen"', 'Scroll down the list if you cannot see it.'], ['Tap "Add"', 'Then open SSVC from your home screen and turn on alerts.']]
    : [['Tap the menu button', 'The three dots (⋮) at the top right of your browser.'], ['Choose "Install app" or "Add to Home screen"', 'The wording depends on your phone.'], ['Tap "Install" or "Add"', 'Then open SSVC from your home screen and turn on alerts.']]
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-end bg-black/70 backdrop-blur-sm sm:place-items-center sm:px-5" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <motion.div initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={e => e.stopPropagation()} className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] border-t-2 border-gold/60 bg-court-2 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-gold/25 sm:rounded-[2rem]">
        <h2 id="guide-title" className="font-display text-4xl">ADD SSVC TO YOUR PHONE</h2>
        <p className="mb-5 mt-1 text-sm text-white/65">Do this once, and you get an alert the moment a new event is posted.</p>
        <ol className="space-y-4">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold font-bold text-court">{i + 1}</span>
              <div><div className="font-bold">{t}</div><div className="text-sm text-white/60">{d}</div></div>
            </li>
          ))}
        </ol>
        <button onClick={onClose} className="btn-fire mt-6 w-full rounded-full py-3 font-bold">Got it</button>
      </motion.div>
    </motion.div>
  )
}

/** "Add to Home Screen": one tap on Android/Chrome, a clear step-by-step guide elsewhere. Renders nothing when already installed or on a computer. */
export default function InstallButton({ className = '', variant = 'outline', label = 'Add SSVC to your home screen' }: { className?: string; variant?: 'outline' | 'solid' | 'menu'; label?: string }) {
  const { mode, install } = useInstall()
  const [guide, setGuide] = useState(false)
  if (mode === 'none') return null
  const style = variant === 'solid' ? 'btn-fire w-full justify-center rounded-full px-5 py-2.5 font-bold'
    : variant === 'menu' ? 'w-full rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-gold hover:bg-white/10'
    : 'w-full justify-center rounded-full border border-gold/60 py-2.5 text-sm font-bold text-gold hover:bg-gold/10'
  return (
    <div className={className}>
      <button type="button" onClick={() => (mode === 'prompt' ? void install() : setGuide(true))} className={`flex items-center gap-2 transition ${style}`}><Download />{label}</button>
      {/* Portal: a parent with backdrop-filter (the install bar) would otherwise trap this "fixed" panel inside itself. */}
      {createPortal(<AnimatePresence>{guide && (mode === 'ios' || mode === 'manual') && <Guide mode={mode} onClose={() => setGuide(false)} />}</AnimatePresence>, document.body)}
    </div>
  )
}
