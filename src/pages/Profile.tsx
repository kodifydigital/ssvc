import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Shell } from './Auth'
import { PageLoading } from '../components/Loading'
import { logout, useMe, type Status } from '../lib/api'
import { fmtDate } from '../lib/format'
import RefreshButton from '../components/RefreshButton'

const LABEL: Record<Status, string> = { pending_payment: 'Unpaid', awaiting_approval: 'Needs review', active: 'Active', expired: 'Expired', rejected: 'Rejected' }
const yn = (v: boolean | null | undefined, yes: string, no: string) => (v === null || v === undefined ? '-' : v ? yes : no)
const fmtIc = (ic?: string | null) => (ic && /^\d{12}$/.test(ic) ? `${ic.slice(0, 6)}-${ic.slice(6, 8)}-${ic.slice(8)}` : ic || '-')

export default function Profile() {
  const nav = useNavigate()
  const { user, signedIn } = useMe()
  if (user === null) return <Navigate to={signedIn ? '/register' : '/login'} />
  if (!user) return <PageLoading text="Loading your profile..." />
  if (user.role === 'admin') return <Navigate to="/register" />

  const sections: [string, [string, string][]][] = [
    ['Membership', [
      ['Member number', user.member_no ?? 'Given when the admin approves you'],
      ['Status', LABEL[user.status]],
      ['Valid until', user.membership_ends_at ? fmtDate(user.membership_ends_at) : '-'],
      ['Events attended', user.attendance ? (user.attendance.marked ? `${user.attendance.attended} of ${user.attendance.marked} events you joined` : 'None recorded yet') : '-'],
    ]],
    ['Personal', [
      ['Full name', user.name], ['Email', user.email], ['Phone / WhatsApp', user.phone || '-'],
      ['IC number', fmtIc(user.ic_number)], ['Date of birth', user.birthday ? fmtDate(user.birthday) : '-'], ['Gender', user.gender === 'Male' ? 'Lelaki (Male)' : user.gender === 'Female' ? 'Perempuan (Female)' : '-'],
    ]],
    ['Volleyball', [
      ['Played before', yn(user.has_played, 'Pernah', 'Tidak pernah')], ['Preferred positions', user.positions?.length ? user.positions.join(', ') : '-'],
      ['Played in tournaments', yn(user.played_tournament, 'Pernah', 'Tidak pernah')], ['Other clubs / teams', user.other_club_experience || '-'],
      ['Ready for regular training', yn(user.ready_training, 'Ya', 'Tidak')], ['Ready for tournaments for SSVC', yn(user.ready_tournament, 'Ya', 'Tidak')],
    ]],
  ]

  return (
    <Shell title="MY PROFILE" sub="Your details as registered with SSVC. To change anything, message the club admin." action={<RefreshButton />}>
      <div className="space-y-7">
        {sections.map(([title, rows]) => (
          <section key={title}>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-gold">{title}</h2>
            <dl className="divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[.05] ring-1 ring-white/10">
              {rows.map(([k, v]) => (
                <div key={k} className="grid gap-0.5 px-4 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
                  <dt className="text-xs uppercase tracking-wider text-white/50 sm:pt-0.5">{k}</dt>
                  <dd className="break-words font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <div className="flex flex-wrap gap-3">
          <Link to="/status" className="flex-1 rounded-full border border-white/25 py-3 text-center font-bold hover:bg-white/10">Membership status</Link>
          <button onClick={async () => { await logout(); nav('/') }} className="flex-1 rounded-full bg-spike/20 py-3 font-bold text-spike transition hover:bg-spike/30">Log out</button>
        </div>
      </div>
    </Shell>
  )
}
