import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { logout, useMe } from '../lib/api'
import InstallButton from './InstallButton'

/** Avatar button in the top bar: who is signed in, links to profile and status, and Log out. */
export default function ProfileMenu() {
  const nav = useNavigate()
  const { user } = useMe()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])

  const name = user?.name ?? ''
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  const item = 'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-white/85 transition hover:bg-white/10'

  return (
    <div ref={root} className="relative">
      <button onClick={() => setOpen(o => !o)} aria-label="Account menu" aria-haspopup="menu" aria-expanded={open}
        className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-spike to-gold font-display text-xl text-white ring-2 ring-white/10 transition hover:scale-105">{initial}</button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.12 }}
            className="absolute right-0 top-12 z-50 w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-3xl border border-gold/25 bg-court-2 p-2 shadow-2xl ring-1 ring-white/10">
            <div className="px-3.5 pb-3 pt-2.5">
              <div className="truncate font-bold">{name || 'Your account'}</div>
              <div className="truncate text-xs text-white/55">{user?.email}</div>
              {user?.member_no && <div className="mt-2 inline-block rounded-full bg-gold/15 px-3 py-1 font-mono text-xs font-bold tracking-widest text-gold ring-1 ring-gold/40">{user.member_no}</div>}
            </div>
            <div className="border-t border-white/10 pt-1.5">
              {user?.role === 'member' ? (
                <>
                  <Link to="/profile" role="menuitem" onClick={() => setOpen(false)} className={item}>My profile</Link>
                  <Link to="/status" role="menuitem" onClick={() => setOpen(false)} className={item}>Membership status</Link>
                </>
              ) : user && (
                <Link to="/register" role="menuitem" onClick={() => setOpen(false)} className={item}>Join the club as a member</Link>
              )}
              {user?.admin && <Link to="/admin" role="menuitem" onClick={() => setOpen(false)} className={`${item} text-gold`}>Switch to admin console</Link>}
              {user?.role === 'member' && <InstallButton variant="menu" />}
              <button role="menuitem" onClick={async () => { setOpen(false); await logout(); nav('/') }} className={`${item} text-spike hover:bg-spike/15`}>Log out</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
