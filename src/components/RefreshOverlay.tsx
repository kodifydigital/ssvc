import type { ReactNode } from 'react'
import { useRefreshing } from '../lib/useAutoRefresh'
import { Spinner } from './Loading'

/** Wraps the data on a page: while Refresh is running the data is dimmed and a "Refreshing data" notice is shown, until the new data has arrived. */
export default function RefreshOverlay({ children, className = '' }: { children: ReactNode; className?: string }) {
  const busy = useRefreshing()
  return (
    <div className={`relative ${className}`} aria-busy={busy}>
      {busy && (
        <div role="status" className="pointer-events-none sticky top-20 z-20 -mb-11 flex h-11 justify-center">
          <span className="flex items-center gap-2 rounded-full bg-court-2 px-5 py-2.5 text-sm font-bold text-gold shadow-xl ring-1 ring-gold/40"><Spinner size={16} />Refreshing data...</span>
        </div>
      )}
      <div className={`transition duration-200 ${busy ? 'pointer-events-none select-none opacity-40' : ''}`}>{children}</div>
    </div>
  )
}

/** A thin moving bar across the top of the screen while Refresh is running. */
export function RefreshBar() {
  const busy = useRefreshing()
  if (!busy) return null
  return <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-1 overflow-hidden bg-white/10"><div className="refresh-bar h-full w-1/3 bg-gradient-to-r from-spike via-gold to-sky" /></div>
}
