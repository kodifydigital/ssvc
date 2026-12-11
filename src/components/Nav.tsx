import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@clerk/react'
import { markNotificationsRead, notifications, type Notice } from '../lib/api'
import { timeAgo } from '../lib/format'
import { usePush } from '../lib/push'
import { Spinner } from './Loading'
import InstallButton from './InstallButton'
import ProfileMenu from './ProfileMenu'

function Bell() {
  const { pathname } = useLocation()
  const [data, setData] = useState<{ unread: number; items: Notice[] }>({ unread: 0, items: [] })
  const [open, setOpen] = useState(false)
  const push = usePush()

  const load = useCallback(() => { notifications().then(setData).catch(() => undefined) }, [])
  useEffect(() => { load() }, [load, pathname])
  useEffect(() => { const t = setInterval(load, 60_000); return () => clearInterval(t) }, [load])

  async function toggle() {
    const next = !open
    setOpen(next)
    if (next && data.unread > 0) {
      await markNotificationsRead().catch(() => undefined)
      setData(d => ({ ...d, unread: 0 })) // keep items marked "new" visible until closed
    }
    if (!next) load()
  }

  return (
    <div className="relative">
      <button onClick={toggle} aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} className="relative grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {data.unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-spike px-1 text-[11px] font-bold">{data.unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-3xl bg-court-2 shadow-2xl ring-1 ring-white/15">
            <div className="border-b border-white/10 px-5 py-3 font-display text-2xl">NOTIFICATIONS</div>
            {push.state !== 'unsupported' && (
              <div className="border-b border-white/10 bg-white/[.04] px-5 py-3 text-sm">
                {push.state === 'on' ? (
                  <div className="flex items-center justify-between gap-3"><span className="text-emerald-300">Phone alerts are on</span><button onClick={push.disable} disabled={push.busy} className="text-xs text-white/50 hover:underline">Turn off</button></div>
                ) : push.state === 'needs-install' ? (
                  <p className="text-white/70">To get phone alerts on iPhone: tap Share, then <b>Add to Home Screen</b>, and open SSVC from there.</p>
                ) : push.state === 'blocked' ? (
                  <p className="text-white/70">Alerts are blocked. Allow notifications for this site in your browser settings.</p>
                ) : (
                  <button onClick={push.enable} disabled={push.busy} className="btn-fire flex w-full items-center justify-center gap-2 rounded-full py-2 font-bold disabled:opacity-60">{push.busy && <Spinner size={16} />}Get alerts on this device</button>
                )}
                {push.error && <p role="alert" className="mt-2 text-xs text-spike">{push.error}</p>}
              </div>
            )}
            <InstallButton className="border-b border-white/10 px-5 py-3" />
            <div className="max-h-96 overflow-y-auto">
              {data.items.length === 0 && <p className="px-5 py-8 text-center text-sm text-white/60">Nothing yet.</p>}
              {data.items.map(n => (
                <Link key={n.id} to={n.kind === 'announcement' || n.kind.startsWith('renewal') ? '/notifications' : '/events'} onClick={() => setOpen(false)} className="block border-b border-white/5 px-5 py-3 transition hover:bg-white/5">
                  <div className="flex items-start justify-between gap-3"><span className="font-bold">{n.title}</span>{!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" />}</div>
                  <p className="mt-0.5 line-clamp-3 text-sm text-white/70">{n.body}</p>{n.body.length > 120 && <span className="text-xs font-bold text-gold">Read more</span>}
                  <p className="mt-1 text-xs text-white/40">{timeAgo(n.created_at)}</p>
                </Link>
              ))}
            </div>
            <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-white/10 px-5 py-3 text-center text-sm font-bold text-gold hover:bg-white/5">See all notifications</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Nav() {
  const loggedIn = !!useAuth().isSignedIn
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-court/60 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-5">
        <Link to="/" className="flex items-center gap-2" aria-label="SSVC home">
          <img src="/logo.jpg" alt="" className="h-10 w-10 rounded-lg sm:h-11 sm:w-11" />
          <span className="font-display text-2xl leading-none tracking-wider sm:text-3xl">SS<span className="text-gold">VC</span></span>
          <span className="hidden text-xs font-semibold uppercase leading-tight tracking-widest text-white/60 lg:block">Shrimp Spikers<br />Volleyball Club</span>
        </Link>
        <nav className="flex items-center text-sm font-semibold sm:gap-3">
          {loggedIn && <Link to="/events" className="px-2 py-2 text-white/80 hover:text-white sm:px-3">Events</Link>}
          {!loggedIn && <Link to="/login" className="px-2 py-2 text-white/80 hover:text-white sm:px-3">Log in</Link>}
          {loggedIn ? <div className="flex items-center gap-2 pl-1"><Bell /><ProfileMenu /></div> : <Link to="/register" className="ml-1 rounded-full bg-gold px-4 py-2 text-court sm:px-5 transition hover:scale-105 hover:bg-white">Join now</Link>}
        </nav>
      </div>
    </header>
  )
}
