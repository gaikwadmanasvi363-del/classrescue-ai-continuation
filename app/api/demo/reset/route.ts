import { assertSameOrigin, handleError, ok, rateLimit, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { resetDemo } from '@/lib/services/recovery'

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    await requireRole(STAFF)
    rateLimit(req, 'reset', 10)
    await resetDemo()
    return ok({ reset: true })
  } catch (e) {
    return handleError(e)
  }
}
