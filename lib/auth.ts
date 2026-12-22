import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export type Role = 'admin' | 'coordinator' | 'student'
export const STAFF: Role[] = ['admin', 'coordinator']

export interface Actor {
  kind: 'user' | 'demo'
  role: Role
  userId: string | null
  name: string
  classCode: string | null
}

export const DEMO_COOKIE = 'cr_demo'
const DEMO_TTL_SECONDS = 60 * 60 * 8
const VALID_CLASSES = ['SY-A', 'SY-B']

function demoSecret() {
  const s = process.env.DEMO_SESSION_SECRET ?? process.env.SUPABASE_JWT_SECRET
  return s && s.length >= 32 ? s : null
}

export function demoModeEnabled() {
  return process.env.DEMO_MODE !== 'false' && demoSecret() !== null
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

export function createDemoToken(role: Role, classCode: string | null) {
  const secret = demoSecret()
  if (!secret || !demoModeEnabled()) throw new Error('Demo mode is disabled')
  const payload = Buffer.from(
    JSON.stringify({ role, classCode, exp: Math.floor(Date.now() / 1000) + DEMO_TTL_SECONDS }),
  ).toString('base64url')
  return { value: `${payload}.${sign(payload, secret)}`, maxAge: DEMO_TTL_SECONDS }
}

function readDemoToken(token: string | undefined): Actor | null {
  const secret = demoSecret()
  if (!token || !secret || !demoModeEnabled()) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = Buffer.from(sign(payload, secret))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { role: Role; classCode: string | null; exp: number }
    if (data.exp < Date.now() / 1000) return null
    if (!['admin', 'coordinator', 'student'].includes(data.role)) return null
    const classCode = data.classCode && VALID_CLASSES.includes(data.classCode) ? data.classCode : null
    const label = data.role === 'admin' ? 'Demo Administrator' : data.role === 'coordinator' ? 'Demo Coordinator' : `Demo Student${classCode ? ` · ${classCode}` : ''}`
    return { kind: 'demo', role: data.role, userId: null, name: label, classCode }
  } catch {
    return null
  }
}

/** Resolves the current actor from a Supabase session first, then a signed demo session. */
export async function getActor(): Promise<Actor | null> {
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getUser()
    if (data.user) {
      const admin = createAdminClient()
      const { data: profile } = await admin.from('profiles').select('role, full_name, class_code').eq('id', data.user.id).maybeSingle()
      return {
        kind: 'user',
        role: (profile?.role as Role) ?? 'student',
        userId: data.user.id,
        name: profile?.full_name ?? data.user.email ?? 'User',
        classCode: profile?.class_code ?? null,
      }
    }
  } catch {
    // Fall through to demo session.
  }
  const store = await cookies()
  return readDemoToken(store.get(DEMO_COOKIE)?.value)
}

export function isStaff(actor: Actor | null): actor is Actor {
  return !!actor && STAFF.includes(actor.role)
}
