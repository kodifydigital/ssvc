import { useCallback, useEffect, useState } from 'react'
import { call } from './api'

export type PushState = 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'on'

const b64 = (s: string) => {
  const raw = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

async function registration() {
  return navigator.serviceWorker.register('/sw.js')
}

/** Lets the signed-in member turn phone notifications on or off for this device. */
export function usePush() {
  const [state, setState] = useState<PushState>('off')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (isIos && !standalone) return setState('needs-install')
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('unsupported')
    if (Notification.permission === 'denied') return setState('blocked')
    const sub = await (await registration()).pushManager.getSubscription()
    setState(sub && Notification.permission === 'granted' ? 'on' : 'off')
  }, [])
  useEffect(() => { void refresh().catch(() => setState('unsupported')) }, [refresh])

  // Keep the server's copy fresh (e.g. after someone else used this device, or after re-login).
  useEffect(() => {
    if (state !== 'on') return
    void registration().then(r => r.pushManager.getSubscription()).then(sub => sub && call('POST', '/push/subscribe', { subscription: sub.toJSON() })).catch(() => undefined)
  }, [state])

  async function enable() {
    setBusy(true); setError('')
    try {
      const { key } = await call<{ key: string | null }>('GET', '/push/key')
      if (!key) throw new Error('Phone alerts are not set up on the server yet.')
      if ((await Notification.requestPermission()) !== 'granted') { await refresh(); return }
      const reg = await registration()
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) })
      await call('POST', '/push/subscribe', { subscription: sub.toJSON() })
      setState('on')
    } catch (x) { setError((x as Error).message) } finally { setBusy(false) }
  }

  async function disable() {
    setBusy(true); setError('')
    try {
      const sub = await (await registration()).pushManager.getSubscription()
      if (sub) { await call('POST', '/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined); await sub.unsubscribe() }
      setState('off')
    } catch (x) { setError((x as Error).message) } finally { setBusy(false) }
  }

  return { state, busy, error, enable, disable }
}
