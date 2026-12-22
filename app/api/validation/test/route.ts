import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { runControlledTest } from '@/lib/services/recovery'

const Body = z.object({ test: z.enum(['teacher_clash', 'room_clash', 'lab_compat']) })

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    await requireRole(STAFF)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail('BAD_REQUEST', 'Unknown validation test.', 400)
    return ok(await runControlledTest(parsed.data.test))
  } catch (e) {
    return handleError(e)
  }
}
