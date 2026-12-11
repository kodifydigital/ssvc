import { useEffect, useRef, useState } from 'react'
import { requestRefresh } from '../lib/useAutoRefresh'

/** "Refresh": reloads the data on the current page, in case something changed. */
export default function RefreshButton({ className = '' }: { className?: string }) {
  const [spin, setSpin] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  function press() {
    requestRefresh()
    setSpin(true); clearTimeout(timer.current)
    timer.current = setTimeout(() => setSpin(false), 900)
  }
  return (
    <button type="button" onClick={press} aria-label="Refresh this page" title="Refresh" className={`inline-flex shrink-0 items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white/85 transition hover:bg-white/20 ${className}`}>
      <svg viewBox="0 0 24 24" className={`h-4 w-4 ${spin ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg>
      <span className="hidden sm:inline">Refresh</span>
    </button>
  )
}
