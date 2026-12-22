import { cookies } from 'next/headers'
import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, rateLimit } from '@/lib/api'
import { createDemoToken, DEMO_COOKIE, demoModeEnabled } from '@/lib/auth'

const Body = z.object({
  role: z.enum(['admin', 'coordinator', 'student']),
  classCode: z.enum(['SY-A', 'SY-B']).nullable().optional(),
})

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    rateLimit(req, 'demo-session', 30)
    if (!demoModeEnabled()) return fail('DEMO_DISABLED', 'Demo mode is disabled on this deployment.', 403)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail('BAD_REQUEST', 'Choose a valid demo role.', 400)
    const classCode = parsed.data.role === 'student' ? (parsed.data.classCode ?? 'SY-B') : null
    const token = createDemoToken(parsed.data.role, classCode)
    const store = await cookies()
    store.set(DEMO_COOKIE, token.value, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: token.maxAge,
    })
    return ok({ role: parsed.data.role, classCode })
  } catch (e) {
    return handleError(e)
  }
}

export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req)
    const store = await cookies()
    store.delete(DEMO_COOKIE)
    return ok({ signedOut: true })
  } catch (e) {
    return handleError(e)
  }
}
