import { z } from 'zod'
import { assertSameOrigin, fail, handleError, ok, rateLimit, requireRole } from '@/lib/api'
import { STAFF } from '@/lib/auth'
import { analyzeDisruption } from '@/lib/services/recovery'

const Body = z.object({ message: z.string().trim().min(3, 'Describe the disruption in a few words.').max(500, 'Keep the message under 500 characters.') })

export async function POST(req: Request) {
  try {
    assertSameOrigin(req)
    const actor = await requireRole(STAFF)
    rateLimit(req, 'analyze', 30)
    const parsed = Body.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return fail('BAD_REQUEST', parsed.error.issues[0]?.message ?? 'Invalid message.', 400)
    return ok(await analyzeDisruption(parsed.data.message, actor), 201)
  } catch (e) {
    return handleError(e)
  }
}
