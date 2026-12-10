/** Loading indicators shared by every page that waits for data. */

export function Spinner({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg role="progressbar" aria-label="Loading" width={size} height={size} viewBox="0 0 24 24" className={`animate-spin ${className}`} fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** Centred spinner with a message, for a block of content that is still loading. */
export function LoadingBlock({ text = 'Loading...', className = '' }: { text?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-3 rounded-3xl bg-white/[.04] p-10 text-sm text-white/60 ring-1 ring-white/10 ${className}`}>
      <Spinner className="text-gold" size={34} />
      {text}
    </div>
  )
}

/** Full-screen loader for whole pages. */
export function PageLoading({ text = 'Loading...' }: { text?: string }) {
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <LoadingBlock text={text} className="min-w-52" />
    </div>
  )
}

/** Pulsing grey bar placeholder. */
export const Skeleton = ({ className = '' }: { className?: string }) => <div className={`animate-pulse rounded-lg bg-white/10 ${className}`} />
