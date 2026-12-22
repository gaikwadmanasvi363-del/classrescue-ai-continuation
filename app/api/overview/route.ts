import { fail, handleError, ok } from '@/lib/api'
import { getActor, isStaff } from '@/lib/auth'
import { currentValidation, loadDisruptions, loadNotices, loadPlans, loadState } from '@/lib/data'
import { DEMO_MESSAGES } from '@/lib/services/recovery'

export const dynamic = 'force-dynamic'

/** Single read endpoint for the control room: live timetable, validation, disruptions, plans and notices. */
export async function GET() {
  try {
    const actor = await getActor()
    if (!actor) return fail('UNAUTHENTICATED', 'Sign in or enter demo mode to continue.', 401)

    const state = await loadState()
    const validation = currentValidation(state)
    const staff = isStaff(actor)

    const studentClass = actor.classCode ? state.classes.find((c) => c.code === actor.classCode) : undefined
    const [disruptions, plans, notices] = await Promise.all([
      staff ? loadDisruptions(100) : Promise.resolve([]),
      staff ? loadPlans() : Promise.resolve([]),
      loadNotices(staff ? null : (studentClass?.id ?? '00000000-0000-0000-0000-000000000000')),
    ])

    return ok({
      actor: { role: actor.role, name: actor.name, classCode: actor.classCode, kind: actor.kind },
      state,
      validation,
      disruptions,
      plans,
      notices: staff ? notices : notices.filter((n) => n.status === 'published'),
      demoMessages: DEMO_MESSAGES,
    })
  } catch (e) {
    return handleError(e)
  }
}
