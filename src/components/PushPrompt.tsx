import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useMe } from '../lib/api'
import { usePush } from '../lib/push'
import { Spinner } from './Loading'
import InstallButton from './InstallButton'

const KEY = 'ssvc.pushPromptDismissedAt'
const REASK_DAYS = 3

/** Friendly pop-up asking members to turn on phone alerts. Shown again every few days until they allow it. */
export default function PushPrompt() {
  const { user } = useMe()
  const push = usePush()
  const [open, setOpen] = useState(false)

  const eligible = user?.role === 'member' && (push.state === 'off' || push.state === 'needs-install')
  useEffect(() => {
    if (!eligible) return setOpen(false)
    const last = Number(localStorage.getItem(KEY) || 0)
    if (Date.now() - last < REASK_DAYS * 86_400_000) return
    const t = setTimeout(() => setOpen(true), 1500)
    return () => clearTimeout(t)
  }, [eligible])
  useEffect(() => { if (push.state === 'on') setOpen(false) }, [push.state])

  const later = () => { localStorage.setItem(KEY, String(Date.now())); setOpen(false) }

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[60] grid place-items-center bg-black/70 px-5 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="push-title">
          <motion.div initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} className="relative w-full max-w-sm rounded-[2rem] border-t-2 border-gold/60 bg-court-2 p-7 text-center shadow-[0_0_60px_rgba(229,37,27,.3)] ring-1 ring-gold/25">
            <img src="/logo.jpg" alt="" className="mx-auto mb-4 h-20 w-20 rounded-2xl shadow-[0_0_30px_rgba(229,37,27,.5)]" />
            <h2 id="push-title" className="font-display text-4xl">NEVER MISS AN EVENT</h2>
            {push.state === 'needs-install' ? (
              <>
                <p className="mt-2 text-white/70">On iPhone, alerts work once SSVC is on your home screen. It only takes a few seconds.</p>
                <InstallButton className="mt-5" />
                <button onClick={later} className="mt-3 w-full rounded-full py-2 text-sm text-white/55 hover:text-white">Not now</button>
              </>
            ) : (
              <>
                <p className="mt-2 text-white/70">Places fill up fast. Turn on alerts and we will tell you the moment a new event is posted, even when the app is closed.</p>
                {push.error && <p role="alert" className="mt-3 text-sm text-spike">{push.error}</p>}
                <button onClick={push.enable} disabled={push.busy} className="btn-fire mt-6 flex w-full items-center justify-center gap-2 rounded-full py-3 font-bold disabled:opacity-60">{push.busy && <Spinner size={18} />}Turn on alerts</button>
                <InstallButton className="mt-3" />
                <button onClick={later} className="mt-3 w-full rounded-full py-2 text-sm text-white/55 hover:text-white">Not now</button>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
