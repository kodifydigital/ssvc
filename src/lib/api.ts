// Client for the SSVC API (see /api and /server). Sign-in is handled by Clerk; every call sends the Clerk session token.
import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@clerk/react'
import { useManualRefresh } from './useAutoRefresh'

export type Status = 'pending_payment' | 'awaiting_approval' | 'active' | 'expired' | 'rejected'

export interface Member {
  consent_version?: string | null
  approved_by?: { name: string; email: string; at: string } | null
  events_attended?: number; attendance?: { attended: number; marked: number }
  id: number; admin?: boolean; super?: boolean; member_no: string | null; name: string; email: string; phone: string; gender: string; birthday: string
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

type ClerkGlobal = { session?: { getToken(): Promise<string | null> } | null; signOut(): Promise<void> }
const clerk = () => (window as unknown as { Clerk?: ClerkGlobal }).Clerk

export class ApiError extends Error {
  status: number
  errors: Record<string, string[]>
  constructor(message: string, status: number, errors: Record<string, string[]> = {}) { super(message); this.status = status; this.errors = errors }
}

export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const token = await clerk()?.session?.getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let payload: BodyInit | undefined
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }

  const res = await fetch(`/api${path}`, { method, headers, body: payload })
  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const first = data?.errors ? (Object.values(data.errors)[0] as string[])[0] : undefined
    throw new ApiError(first || data?.message || 'Something went wrong. Please try again.', res.status, data?.errors)
  }
  return data as T
}

/** Creates the club profile for the signed-in Clerk user (the 3-step registration form). */
export const acceptConsent = () => call<{ user: Member }>('POST', '/me/consent', { consent: true }).then(r => r.user)
export const exportMyData = () => call<Record<string, unknown>>('GET', '/me/export')
export const register = (d: Record<string, unknown>) => call<{ user: Member }>('POST', '/register', d).then(r => r.user)

/** Playing positions offered by the club's registration form (same list as the API). */
export const POSITIONS = ['Setter', 'Outside Hitter (Open)', 'Opposite Hitter', 'Middle Blocker', 'Libero', 'Belum mempunyai posisi / Beginner']
export const me = () => call<{ user: Member | null }>('GET', '/me').then(r => r.user)
export const logout = async () => { await clerk()?.signOut() }
/** "I have paid and sent my receipt on WhatsApp": tells the admin to check. */
export const submitPayment = () => call<{ user: Member }>('POST', '/payments').then(r => r.user)

export const adminStats = () => call<Stats>('GET', '/admin/stats')
export const adminMembers = (q: string, status: string) =>
  call<{ data: Member[] }>('GET', `/admin/members?${new URLSearchParams({ ...(q && { q }), ...(status !== 'all' && { status }) })}`).then(r => r.data)
export const adminApprove = (id: number) => call('POST', `/admin/members/${id}/approve`)
export const adminReject = (id: number, note?: string) => call('POST', `/admin/members/${id}/reject`, { note })

/**
 * Current member. user: undefined while loading, null when signed out OR signed in without a club profile yet
 * (then signedIn tells you which, so the page can send them to log in or to finish registering).
 */
export function useMe() {
  const { isLoaded, isSignedIn } = useAuth()
  const [user, setUser] = useState<Member | null | undefined>(undefined)
  const refresh = useCallback(async () => {
    if (!isSignedIn) return setUser(null)
    try { setUser(await me()) } catch { setUser(null) }
  }, [isSignedIn])
  useEffect(() => { if (isLoaded) void refresh() }, [isLoaded, refresh])
  useManualRefresh(() => refresh(), isLoaded)
  return { user: isLoaded ? user : undefined, refresh, signedIn: !!isSignedIn, loaded: isLoaded }
}

export interface WhatsAppLink { label: string | null; url: string | null }
export interface PaymentSettings {
  qr_url: string | null; bank_name: string | null; account_name: string | null; note: string | null
  price: number; whatsapp: WhatsAppLink[]; whatsapp_slots: WhatsAppLink[]
}
export const paymentSettings = () => call<PaymentSettings>('GET', '/payment-settings')
const readDataUrl = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('Could not read the image.')); r.readAsDataURL(file) })
/** Saves payment settings. The QR image is stored in the database as a data URL (a Worker has no writable disk). */
export async function saveSettings(f: FormData) {
  const body: Record<string, unknown> = {}
  for (const [k, v] of f.entries()) {
    if (k === 'qr') { if (v instanceof File && v.size) body.qr = await readDataUrl(v) } else body[k] = v
  }
  return call<PaymentSettings>('POST', '/admin/settings', body)
}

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
  waitlist_position: number | null; lapsed: boolean; refund_needed: boolean; refunded: boolean; attended: boolean | null
}
export interface Notice { id: string; kind: string; title: string; body: string; event_id: number | null; read: boolean; created_at: string }

export const events = () => call<EventItem[]>('GET', '/events')
export const joinEvent = (id: number) => call<EventItem>('POST', `/events/${id}/join`)
export const leaveEvent = (id: number) => call<EventItem>('POST', `/events/${id}/leave`)
export const payEvent = (id: number) => call<EventItem>('POST', `/events/${id}/pay`)
export const notifications = (limit?: number) => call<{ unread: number; items: Notice[] }>('GET', `/notifications${limit ? `?limit=${limit}` : ''}`)
export const markNotificationsRead = () => call('POST', '/notifications/read')

export const adminEvents = () => call<EventItem[]>('GET', '/admin/events')
export const adminCreateEvent = (d: EventInput) => call<EventItem>('POST', '/admin/events', d)
export const adminUpdateEvent = (id: number, d: Partial<EventInput>) => call<EventItem>('PUT', `/admin/events/${id}`, d)
export const adminCancelEvent = (id: number) => call<EventItem>('POST', `/admin/events/${id}/cancel`)
export const adminRegistrations = (id: number) => call<Registration[]>('GET', `/admin/events/${id}/registrations`)
export const adminRegAction = (id: number, action: 'approve' | 'reject' | 'remove' | 'refunded', note?: string) =>
  call<Registration>('POST', `/admin/registrations/${id}/${action}`, action === 'reject' ? { note } : undefined)

export const adminAttendance = (id: number, attended: boolean | null) => call<Registration>('POST', `/admin/registrations/${id}/attendance`, { attended })

export interface AdminPerson { email: string; super: boolean; name: string | null; joined: boolean; added_at: string | null }
export const adminTeam = () => call<{ data: AdminPerson[] }>('GET', '/admin/admins').then(r => r.data)
export const adminAdd = (email: string) => call<{ data: AdminPerson[] }>('POST', '/admin/admins', { email }).then(r => r.data)
export const adminRemove = (email: string) => call<{ data: AdminPerson[] }>('POST', '/admin/admins/remove', { email }).then(r => r.data)

export interface ReportMonth { month: number; membership: number; events: number; sponsorship: number; refunds: number; spending: number; net: number; balance: number; opening_added: number; count: number }
export interface ReportTx { at: string; month: number; kind: 'membership' | 'event' | 'sponsorship' | 'refund' | 'spending'; name: string; member_no: string | null; what: string; amount: number }
export interface Report {
  year: number; years: number[]; months: ReportMonth[]; transactions: ReportTx[]; opening_balance: number; closing_balance: number; opening_setting: { amount: number; date: string | null }
  totals: { membership: number; events: number; sponsorship: number; refunds: number; spending: number; net: number }
  refunds_owed: { amount: number; count: number }; awaiting_check: { amount: number; count: number }
}
export const adminSaveOpeningBalance = (amount: string, date: string) => call<{ amount: number; date: string | null }>('POST', '/admin/opening-balance', { amount, date })
export const adminReport = (year?: number) => call<Report>('GET', `/admin/reports${year ? `?year=${year}` : ''}`)

export interface Announcement { id: number; title: string; body: string; audience: 'all' | 'active'; sent_by: string | null; recipients: number; devices: number; created_at: string }
export const adminAnnouncements = () => call<{ data: Announcement[]; audience: { all: number; active: number; with_push: number } }>('GET', '/admin/announcements')
export const adminSendAnnouncement = (d: { title: string; body: string; audience: 'all' | 'active' }) => call<Announcement>('POST', '/admin/announcements', d)

export interface ActivityItem { id: number; at: string; admin: string | null; email: string; action: string; target: string | null; detail: string | null }
export const adminActivity = (p: { admin?: string; q?: string; before?: number }) =>
  call<{ data: ActivityItem[]; more: boolean; admins: { email: string; name: string | null }[] }>('GET', `/admin/activity?${new URLSearchParams({ ...(p.admin && { admin: p.admin }), ...(p.q && { q: p.q }), ...(p.before && { before: String(p.before) }) })}`)

export interface LedgerEntry { id: number; kind: 'sponsorship' | 'expense'; date: string; title: string; category: string | null; amount: number; note: string | null; by: string | null; created_at: string }
export interface LedgerInput { kind: 'sponsorship' | 'expense'; title: string; amount: string; date: string; category?: string; note?: string }
export const adminLedger = (year?: number) => call<{ year: number; years: number[]; data: LedgerEntry[]; categories: string[]; totals: { sponsorship: number; expense: number } }>('GET', `/admin/ledger${year ? `?year=${year}` : ''}`)
export const adminLedgerSave = (d: LedgerInput, id?: number) => (id ? call<LedgerEntry>('PUT', `/admin/ledger/${id}`, d) : call<LedgerEntry>('POST', '/admin/ledger', d))
export const adminLedgerDelete = (id: number) => call<LedgerEntry>('POST', `/admin/ledger/${id}/delete`)
