import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Shell } from './Auth'
import { PageLoading } from '../components/Loading'
import { markNotificationsRead, notifications, useMe, type Notice } from '../lib/api'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import RefreshButton from '../components/RefreshButton'

const when = (t: string) => new Date(t).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Every message the club sent this member, in full: announcements, event updates, payment results. This is where a tapped push notification lands. */
export default function Notifications() {
  const { user, signedIn } = useMe()
  const [items, setItems] = useState<Notice[] | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set()) // unread when the page opened, so "new" stays visible while reading
  const load = (first = false) => notifications(100).then(r => {
    setItems(r.items)
    if (first) { setFresh(new Set(r.items.filter(i => !i.read).map(i => i.id))); if (r.unread) void markNotificationsRead().catch(() => undefined) }
  }).catch(() => (first ? setItems([]) : undefined))
  useEffect(() => { if (user) void load(true) }, [user])
  useAutoRefresh(() => { void load() }, !!user)

  if (user === null) return <Navigate to={signedIn ? '/register' : '/login'} />
  if (!user || !items) return <PageLoading text="Loading your notifications..." />

  return (
    <Shell title="NOTIFICATIONS" sub="Messages from the club, newest first." action={<RefreshButton />}>
      {items.length === 0 ? <p className="py-6 text-center text-white/60">Nothing yet.</p> : (
        <ul className="-mx-2 space-y-3">
          {items.map(n => (
            <li key={n.id} className={`rounded-2xl p-4 ring-1 ${n.kind === 'announcement' ? 'bg-gold/10 ring-gold/40' : 'bg-white/[.05] ring-white/10'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  {n.kind === 'announcement' && <span className="mb-1.5 inline-block rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-court">Announcement</span>}
                  <h2 className="font-bold leading-snug">{n.title}</h2>
                </div>
                {fresh.has(n.id) && <span className="mt-1 shrink-0 rounded-full bg-spike px-2 py-0.5 text-[11px] font-bold">New</span>}
              </div>
              <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-relaxed text-white/85">{n.body}</p>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-white/50">
                <span>{when(n.created_at)}</span>
                {n.event_id && <Link to="/events" className="font-bold text-gold hover:underline">Open events</Link>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  )
}
