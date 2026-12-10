import { useEffect, useState } from 'react'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

// Chrome / Edge / Android fire this once; keep it so any button can use it later.
let deferred: InstallEvent | null = null
const listeners = new Set<() => void>()
const ping = () => listeners.forEach(f => f())
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallEvent; ping() })
window.addEventListener('appinstalled', () => { deferred = null; ping() })

const ua = navigator.userAgent
const isIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
const isAndroid = /android/i.test(ua)
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

/**
 * 'prompt' = one tap installs (Chrome/Edge/Android), 'ios' = Share > Add to Home Screen steps,
 * 'manual' = a phone browser that did not offer one-tap install (show the browser-menu steps), 'none' = already installed / a computer.
 */
export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => { const f = () => force(n => n + 1); listeners.add(f); return () => { listeners.delete(f) } }, [])
  const mode: 'prompt' | 'ios' | 'manual' | 'none' = isInstalled() ? 'none' : deferred ? 'prompt' : isIos ? 'ios' : isAndroid ? 'manual' : 'none'
  async function install() {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    deferred = null
    ping()
  }
  return { mode, install }
}
