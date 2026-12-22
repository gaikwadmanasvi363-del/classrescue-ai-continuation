import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, rateLimit, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { runDemo } from '@/lib/services/recovery'

const Body = z.object({ scenario: z.enum(['teacher', 'lab', 'sequential']) })

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    const actor = await requireRole(STAFF)
    rateLimit(req, 'demo-run', 10)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail('BAD_REQUEST', 'Unknown demo scenario.', 400)
    return ok(await runDemo(parsed.data.scenario, actor))
  } catch (e) {
    return handleError(e)
  }
}
