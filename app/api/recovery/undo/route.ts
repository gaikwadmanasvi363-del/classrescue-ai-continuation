import { assertSameOrigin, handleError, ok, rateLimit, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { undoLatest } from '@/lib/services/recovery'

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    await requireRole(STAFF)
    rateLimit(req, 'undo', 20)
    return ok(await undoLatest())
  } catch (e) {
    return handleError(e)
  }
}
