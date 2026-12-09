// Client for the Laravel API (see /api). In dev, Vite proxies /api to http://localhost:8000.
import { useCallback, useEffect, useState } from 'react'

export type Status = 'pending_payment' | 'awaiting_approval' | 'active' | 'expired' | 'rejected'

export interface Member {
  id: number; name: string; email: string; phone: string; gender: string; birthday: string
  role: 'member' | 'admin'; plan: 'yearly' | null; status: Status
  membership_starts_at: string | null; membership_ends_at: string | null
  ic_number: string | null; has_played: boolean | null; positions: string[]; played_tournament: boolean | null
  other_club_experience: string | null; join_reason: string | null; ready_training: boolean | null; ready_tournament: boolean | null
  payment: { reference: string | null; proof_url: string | null; note: string | null; status: string } | null
}
export interface Stats { needs_review: number; active: number; expired: number; total: number; revenue: number; event_revenue: number }

// SSVC has one membership: yearly. The price is set by the admin and comes from /payment-settings.
export const MEMBERSHIP = {
  name: 'Annual Membership', per: 'year',
  perks: ['Open play sessions', 'Join club events and tournaments', 'Member card and app access'],
}

const TOKEN = 'token'
export const hasToken = () => !!localStorage.getItem(TOKEN)

export class ApiError extends Error {
  status: number
  errors: Record<string, string[]>
  constructor(message: string, status: number, errors: Record<string, string[]> = {}) { super(message); this.status = status; this.errors = errors }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = localStorage.getItem(TOKEN)
  if (token) headers.Authorization = `Bearer ${token}`
  let payload: BodyInit | undefined
  if (body instanceof FormData) payload = body
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }

  const res = await fetch(`/api${path}`, { method, headers, body: payload })
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401) localStorage.removeItem(TOKEN)
    const first = data?.errors ? (Object.values(data.errors)[0] as string[])[0] : undefined
    throw new ApiError(first || data?.message || 'Something went wrong. Please try again.', res.status, data?.errors)
  }
  return data as T
}

async function authed(path: string, body: unknown): Promise<Member> {
  const r = await call<{ user: Member; token: string }>('POST', path, body)
  localStorage.setItem(TOKEN, r.token)
  return r.user
}

export const register = (d: Record<string, unknown>) => authed('/register', d)

/** Playing positions offered by the club's registration form (same list as the API). */
export const POSITIONS = ['Setter', 'Outside Hitter (Open)', 'Opposite Hitter', 'Middle Blocker', 'Libero', 'Belum mempunyai posisi / Beginner']
export const login = (email: string, password: string) => authed('/login', { email, password })
export const me = () => call<{ user: Member }>('GET', '/me').then(r => r.user)
export const logout = async () => { try { await call('POST', '/logout') } catch { /* token may already be invalid */ } localStorage.removeItem(TOKEN) }
/** "I have paid and sent my receipt on WhatsApp": tells the admin to check. */
export const submitPayment = () => call<{ user: Member }>('POST', '/payments').then(r => r.user)

export const adminStats = () => call<Stats>('GET', '/admin/stats')
export const adminMembers = (q: string, status: string) =>
  call<{ data: Member[] }>('GET', `/admin/members?${new URLSearchParams({ ...(q && { q }), ...(status !== 'all' && { status }) })}`).then(r => r.data)
export const adminApprove = (id: number) => call('POST', `/admin/members/${id}/approve`)
export const adminReject = (id: number, note?: string) => call('POST', `/admin/members/${id}/reject`, { note })

/** Current logged-in user (undefined while loading, null if logged out). */
export function useMe() {
  const [user, setUser] = useState<Member | null | undefined>(hasToken() ? undefined : null)
  const refresh = useCallback(() => (hasToken() ? me().then(setUser).catch(() => setUser(null)) : Promise.resolve(setUser(null))), [])
  useEffect(() => { void refresh() }, [refresh])
  // The login token is shared by every tab. If another tab logs in or out as someone else, follow it,
  // so this tab never keeps acting as the old account (e.g. an admin page quietly sending a member's token).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === TOKEN || e.key === null) void refresh() }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refresh])
  return { user, refresh }
}

export interface WhatsAppLink { label: string | null; url: string | null }
export interface PaymentSettings {
  qr_url: string | null; bank_name: string | null; account_name: string | null; note: string | null
  price: number; whatsapp: WhatsAppLink[]; whatsapp_slots: WhatsAppLink[]
}
export const paymentSettings = () => call<PaymentSettings>('GET', '/payment-settings')
export const saveSettings = (f: FormData) => call<PaymentSettings>('POST', '/admin/settings', f)

// ---- Events ---------------------------------------------------------------------------------------------
export type RegStatus = 'reserved' | 'payment_submitted' | 'confirmed' | 'waitlisted' | 'cancelled'
export interface MyRegistration {
  status: RegStatus; pay_by: string | null; waitlist_position: number | null
  reference: string | null; note: string | null; refund_needed: boolean
}
export interface EventItem {
  id: number; title: string; description: string | null; venue: string
  starts_at: string; payment_deadline: string; capacity: number; fee: number; status: 'published' | 'cancelled'
  holding: number; confirmed: number; waitlist: number; spots_left: number
  my: MyRegistration | null
  needs_review?: number; refunds_due?: number
}
export interface EventInput { title: string; description: string; venue: string; starts_at: string; capacity: number; fee: number }
export interface Registration {
  id: number; status: RegStatus; amount: number
  member: { id: number; name: string; email: string; phone: string }
  reference: string | null; proof_url: string | null; pay_by: string | null; note: string | null
  waitlist_position: number | null; lapsed: boolean; refund_needed: boolean; refunded: boolean
}
export interface Notice { id: string; kind: string; title: string; body: string; event_id: number | null; read: boolean; created_at: string }

export const events = () => call<EventItem[]>('GET', '/events')
export const joinEvent = (id: number) => call<EventItem>('POST', `/events/${id}/join`)
export const leaveEvent = (id: number) => call<EventItem>('POST', `/events/${id}/leave`)
export const payEvent = (id: number) => call<EventItem>('POST', `/events/${id}/pay`)
export const notifications = () => call<{ unread: number; items: Notice[] }>('GET', '/notifications')
export const markNotificationsRead = () => call('POST', '/notifications/read')

export const adminEvents = () => call<EventItem[]>('GET', '/admin/events')
export const adminCreateEvent = (d: EventInput) => call<EventItem>('POST', '/admin/events', d)
export const adminUpdateEvent = (id: number, d: Partial<EventInput>) => call<EventItem>('PUT', `/admin/events/${id}`, d)
export const adminCancelEvent = (id: number) => call<EventItem>('POST', `/admin/events/${id}/cancel`)
export const adminRegistrations = (id: number) => call<Registration[]>('GET', `/admin/events/${id}/registrations`)
export const adminRegAction = (id: number, action: 'approve' | 'reject' | 'remove' | 'refunded', note?: string) =>
  call<Registration>('POST', `/admin/registrations/${id}/${action}`, action === 'reject' ? { note } : undefined)
