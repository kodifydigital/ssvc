import { Link } from 'react-router-dom'

/** "Log in as: Member | Admin". Same account either way; this just picks where you land after signing in. */
export default function LoginSwitch({ mode }: { mode: 'member' | 'admin' }) {
  const tab = (on: boolean) => `flex-1 rounded-full px-4 py-2 text-center text-sm font-bold transition ${on ? 'btn-fire text-white' : 'text-white/70 hover:bg-white/10'}`
  return (
    <div className="mb-5">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-white/50">Log in as</p>
      <div role="tablist" aria-label="Log in as" className="flex gap-1 rounded-full bg-white/[.06] p-1 ring-1 ring-white/10">
        <Link role="tab" aria-selected={mode === 'member'} to="/login" className={tab(mode === 'member')}>Member</Link>
        <Link role="tab" aria-selected={mode === 'admin'} to="/admin/login" className={tab(mode === 'admin')}>Admin</Link>
      </div>
    </div>
  )
}
