import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { rejectDisruption } from '@/lib/services/recovery'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(req)
    await requireRole(STAFF)
    const { id } = await params
    if (!z.uuid().safeParse(id).success) return fail('BAD_REQUEST', 'Invalid disruption id.', 400)
    await rejectDisruption(id)
    return ok({ rejected: true })
  } catch (e) {
    return handleError(e)
  }
}
