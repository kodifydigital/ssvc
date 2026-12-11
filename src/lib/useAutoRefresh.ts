import { useEffect, useRef, useSyncExternalStore } from 'react'

const MANUAL = 'ssvc:refresh'
const MIN_VISIBLE_MS = 500 // so a very quick reload is still noticeable
const GIVE_UP_MS = 20_000 // never leave the indicator on if a request hangs

// How many Refresh presses are still waiting for their data. The indicator is on while this is above 0.
let pending = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(l => l())

/** True from pressing Refresh until every screen has finished fetching its data. */
export const useRefreshing = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb) } }, () => pending > 0)

/** Asks every screen that shows data to reload itself (used by the Refresh button). Resolves when all of them have finished. */
export function requestRefresh(): Promise<void> {
  const fetches: Promise<unknown>[] = []
  window.dispatchEvent(new CustomEvent(MANUAL, { detail: fetches }))
  pending++; notify()
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
  return Promise.race([Promise.allSettled([...fetches, wait(MIN_VISIBLE_MS)]), wait(GIVE_UP_MS)]).then(() => { pending = Math.max(0, pending - 1); notify() })
}

/** Reloads when the Refresh button is pressed. `refresh` should return its fetch (a promise) so the indicator stays on until it finishes. */
export function useManualRefresh(refresh: () => unknown, enabled = true) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useEffect(() => {
    if (!enabled) return
    const run = (e: Event) => {
      const r = latest.current()
      if (r && typeof (r as Promise<unknown>).then === 'function') (e as CustomEvent<Promise<unknown>[]>).detail?.push(r as Promise<unknown>)
    }
    window.addEventListener(MANUAL, run)
    return () => window.removeEventListener(MANUAL, run)
  }, [enabled])
}

/**
 * Keeps a screen up to date without the user pressing anything: runs `refresh` when the browser tab or phone app comes back into view,
 * and every `ms` milliseconds while the page is visible. It also runs when the Refresh button is pressed.
 * `refresh` should reload quietly (no spinner), ignore its own errors, and return its fetch.
 */
export function useAutoRefresh(refresh: () => unknown, enabled = true, ms = 30_000) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useManualRefresh(refresh, enabled)
  useEffect(() => {
    if (!enabled) return
    let last = Date.now()
    const run = (force = false) => {
      if (document.visibilityState !== 'visible') return
      if (!force && Date.now() - last < 2000) return // focus and visibilitychange often fire together
      last = Date.now(); void latest.current()
    }
    const tick = setInterval(() => run(true), ms)
    const back = () => run()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    window.addEventListener('online', back)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); window.removeEventListener('online', back) }
  }, [enabled, ms])
}
