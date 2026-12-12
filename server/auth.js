// Clerk sign-in. The browser sends the Clerk session token as a Bearer token; we verify it and map it to a row in `users`.
// Super admins are the Clerk e-mail addresses in the ADMIN_EMAILS env var (comma separated). They can add and remove other admins
// (table `admins`) from the admin console. Anyone whose email is in either list is an admin once they sign in.
import { verifyToken, createClerkClient } from '@clerk/backend'
import { query, HttpError } from './db.js'

let clerk = null
const clerkClient = () => clerk ||= createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

/** identity = { clerkId, email, name }. Tests replace this resolver. */
let resolver = async req => {
  const h = req.headers?.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : null
  if (!token) return null
  let sub
  try { sub = (await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY })).sub } catch (e) {
    console.error('Clerk verifyToken failed:', e.reason || '', e.message)
    return null
  }
  const u = await clerkClient().users.getUser(sub)
  const primary = u.emailAddresses.find(e => e.id === u.primaryEmailAddressId) || u.emailAddresses[0]
  // Admin rights follow the email address, so only an address Clerk has verified (by emailed code) is trusted.
  if (!primary || primary.verification?.status !== 'verified') return null
  return {
    clerkId: sub, email: (primary?.emailAddress || '').toLowerCase(),
    name: [u.firstName, u.lastName].filter(Boolean).join(' ') || primary?.emailAddress || 'Member',
  }
}
export const setIdentityResolver = fn => { resolver = fn }

export const adminEmails = () => String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean)
export const isSuperEmail = email => adminEmails().includes(String(email || '').toLowerCase())

/** Verified Clerk identity, or 401. Does not need a club profile yet (used while registering). */
export async function identity(req) {
  const id = await resolver(req)
  if (!id) throw new HttpError(401, 'Please sign in.')
  return id
}

/** The signed-in member's row. Admin e-mails get an admin row automatically. Returns null if no profile yet. */
export async function currentUser(req) {
  const id = await identity(req)
  const isSuper = isSuperEmail(id.email)
  const isAdmin = isSuper || !!(await query('select 1 from admins where email=$1', [id.email]))[0]
  let [u] = await query('select * from users where clerk_id=$1', [id.clerkId])
  if (!u && isAdmin) {
    ;[u] = await query(`insert into users (clerk_id,name,email,role,status) values ($1,$2,$3,'admin','active')
      on conflict (email) do update set clerk_id=excluded.clerk_id, role='admin' returning *`, [id.clerkId, id.name.toUpperCase(), id.email])
  }
  if (u && !isAdmin && u.role === 'admin') {
    // Admin access was removed from someone who never joined as a member: their placeholder row goes away.
    await query('delete from users where id=$1', [u.id]); u = null
  }
  // One email can be both: role 'member' = has a club profile (and may also be an admin); role 'admin' = admin only, no profile yet.
  return { user: u || null, identity: id, isSuper, isAdmin }
}

export async function requireUser(req) {
  const { user } = await currentUser(req)
  if (!user) throw new HttpError(403, 'Finish your club registration first.')
  return user
}
export async function requireSuperAdmin(req) {
  const user = await requireAdmin(req)
  if (!isSuperEmail(user.email)) throw new HttpError(403, 'Only the super admin can do this.')
  return user
}
/** A signed-in person with a club member profile (an admin without one has to join first). */
export async function requireMember(req) {
  const user = await requireUser(req)
  if (user.role !== 'member') throw new HttpError(403, 'Finish your club registration first.')
  return user
}
export async function requireAdmin(req) {
  const { user, isAdmin } = await currentUser(req)
  if (!user || !isAdmin) throw new HttpError(403, 'Admins only.')
  return user
}
