import 'server-only'
import { NextResponse } from 'next/server'
import { getActor, type Actor, type Role } from '@/lib/auth'

export type ApiError = { ok: false; error: { code: string; message: string; details?: unknown } }

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function fail(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json({ ok: false, error: { code, message, details } } satisfies ApiError, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message)
  }
}

export async function requireRole(roles: Role[]): Promise<Actor> {
  const actor = await getActor()
  if (!actor) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in or enter demo mode to continue.')
  if (!roles.includes(actor.role)) throw new HttpError(403, 'FORBIDDEN', `This operation requires the ${roles.join(' or ')} role.`)
  return actor
}

export function handleError(err: unknown) {
  if (err instanceof HttpError) return fail(err.code, err.message, err.status, err.details)
  console.error('[classrescue] unexpected error', err)
  return fail('INTERNAL', 'A database or server error occurred. No timetable changes were made.', 500)
}

/** Rejects cross-site state-changing requests. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin) return
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, 'BAD_ORIGIN', 'Cross-origin request rejected.')
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(403, 'BAD_ORIGIN', 'Cross-origin request rejected.')
  }
}

const buckets = new Map<string, { count: number; reset: number }>()

/** Small in-memory fixed-window limiter (per instance) for expensive endpoints. */
export function rateLimit(req: Request, key: string, limit = 20, windowMs = 60_000) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local'
  const id = `${key}:${ip}`
  const now = Date.now()
  const b = buckets.get(id)
  if (!b || b.reset < now) {
    buckets.set(id, { count: 1, reset: now + windowMs })
    return
  }
  b.count++
  if (b.count > limit) throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and retry.')
}
