import { useEffect, useRef } from 'react'

const MANUAL = 'ssvc:refresh'
/** Asks every screen that shows data to reload itself (used by the Refresh button). */
export const requestRefresh = () => window.dispatchEvent(new Event(MANUAL))

/** Reloads when the Refresh button is pressed. For data that is shared by many components, so it should not poll. */
export function useManualRefresh(refresh: () => void, enabled = true) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useEffect(() => {
    if (!enabled) return
    const run = () => latest.current()
    window.addEventListener(MANUAL, run)
    return () => window.removeEventListener(MANUAL, run)
  }, [enabled])
}

/**
 * Keeps a screen up to date without the user pressing anything: runs `refresh` when the browser tab or phone app comes back into view,
 * and every `ms` milliseconds while the page is visible. It also runs when the Refresh button is pressed.
 * `refresh` should reload quietly (no spinner) and ignore its own errors.
 */
export function useAutoRefresh(refresh: () => void, enabled = true, ms = 30_000) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useManualRefresh(refresh, enabled)
  useEffect(() => {
    if (!enabled) return
    let last = Date.now()
    const run = (force = false) => {
      if (document.visibilityState !== 'visible') return
      if (!force && Date.now() - last < 2000) return // focus and visibilitychange often fire together
      last = Date.now(); latest.current()
    }
    const tick = setInterval(() => run(true), ms)
    const back = () => run()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    window.addEventListener('online', back)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); window.removeEventListener('online', back) }
  }, [enabled, ms])
}
