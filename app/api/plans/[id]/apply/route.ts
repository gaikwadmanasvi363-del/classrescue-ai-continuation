import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, rateLimit, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { applyPlan } from '@/lib/services/recovery'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req)
    const actor = await requireRole(STAFF)
    rateLimit(req, 'apply', 30)
    const { id } = await params
    if (!z.uuid().safeParse(id).success) return fail('BAD_REQUEST', 'Invalid plan id.', 400)
    return ok(await applyPlan(id, actor))
  } catch (e) {
    return handleError(e)
  }
}
