import 'server-only'
import { HttpError } from '@/lib/api'
import type { Actor } from '@/lib/auth'
import { currentValidation, loadDisruption, loadState, type PlanRow } from '@/lib/data'
import { parseDisruption } from '@/lib/engine/parser'
import { generateRecoveryPlan, unavailabilityFor } from '@/lib/engine/scheduler'
import type { AvailabilityRecord, TimetableEntry } from '@/lib/engine/types'
import { validateTimetable } from '@/lib/engine/validator'
import { createAdminClient } from '@/lib/supabase/admin'

const RPC_ERRORS: Record<string, [number, string]> = {
  PLAN_NOT_FOUND: [404, 'That recovery plan no longer exists.'],
  PLAN_NOT_PROPOSED: [409, 'This plan has already been decided.'],
  PLAN_INVALID: [409, 'This plan did not pass validation and cannot be applied.'],
  DISRUPTION_NOT_OPEN: [409, 'This disruption is no longer open.'],
  STALE_SOURCE: [409, 'The timetable changed since this plan was generated. Re-analyse the disruption.'],
  NOTHING_TO_UNDO: [409, 'There is no approved recovery to undo.'],
  UNDO_BLOCKED: [409, 'A later change depends on this recovery. Undo the most recent change first.'],
}

function rpcError(message: string): never {
  const key = Object.keys(RPC_ERRORS).find((k) => message.includes(k))
  if (key) throw new HttpError(RPC_ERRORS[key][0], key, RPC_ERRORS[key][1])
  throw new Error(message)
}

export async function analyzeDisruption(message: string, actor: Actor) {
  const state = await loadState()
  const parsed = parseDisruption(message, state)
  if (!parsed.ok) {
    throw new HttpError(422, `CLARIFY_${parsed.reason.toUpperCase()}`, parsed.message, { suggestions: parsed.suggestions })
  }

  const preCheck = currentValidation(state)
  if (!preCheck.valid) {
    throw new HttpError(409, 'TIMETABLE_INVALID', 'The current timetable has conflicts. Resolve them in the Conflict Monitor before analysing new disruptions.', { conflicts: preCheck.conflicts })
  }

  const result = generateRecoveryPlan(parsed, state)
  const db = createAdminClient()

  const { data: disruption, error } = await db
    .from('disruptions')
    .insert({
      raw_message: message,
      resource_type: parsed.resourceType,
      teacher_id: parsed.teacherId,
      room_id: parsed.roomId,
      category: parsed.category,
      start_hour: parsed.startHour,
      end_hour: parsed.endHour,
      status: result.plans.length ? 'analyzed' : 'no_solution',
      affected_entry_ids: result.affected.map((a) => a.id),
      analysis: {
        categoryLabel: parsed.categoryLabel,
        resourceLabel: parsed.resourceLabel,
        timeLabel: parsed.timeLabel,
        evidence: parsed.evidence,
        unaffectedReasons: result.unaffectedReasons,
        failureReason: result.failureReason,
      },
      is_demo: true,
      created_by: actor.userId,
    })
    .select('id')
    .single()
  if (error || !disruption) throw new Error(error?.message ?? 'disruption insert failed')

  try {
    for (const plan of result.plans) {
      const { data: planRow, error: pErr } = await db
        .from('recovery_plans')
        .insert({
          disruption_id: disruption.id,
          rank: plan.rank,
          label: plan.label,
          score: plan.score,
          score_breakdown: plan.scoreBreakdown,
          explanation: plan.explanation,
          validation: plan.validation,
          notice_drafts: plan.noticeDrafts,
        })
        .select('id')
        .single()
      if (pErr || !planRow) throw new Error(pErr?.message ?? 'plan insert failed')
      if (plan.changes.length) {
        const { error: cErr } = await db.from('recovery_changes').insert(
          plan.changes.map((c) => ({
            plan_id: planRow.id,
            source_entry_id: c.sourceEntryId,
            session_code: c.sessionCode,
            original_teacher_id: c.original.teacherId,
            original_room_id: c.original.roomId,
            original_start_hour: c.original.startHour,
            original_end_hour: c.original.endHour,
            new_teacher_id: c.proposed.teacherId,
            new_room_id: c.proposed.roomId,
            new_start_hour: c.proposed.startHour,
            new_end_hour: c.proposed.endHour,
            change_kinds: c.changeKinds,
            reason: c.reason,
          })),
        )
        if (cErr) throw new Error(cErr.message)
      }
    }
  } catch (e) {
    await db.from('disruptions').delete().eq('id', disruption.id)
    throw e
  }

  return { disruptionId: disruption.id, plans: result.plans.length, failureReason: result.failureReason }
}

/** Server-side re-derivation of the proposed timetable from stored changes against the latest state. */
export function buildProposed(active: TimetableEntry[], plan: Pick<PlanRow, 'changes'>) {
  return active.map((e) => {
    const c = plan.changes.find((x) => x.source_entry_id === e.id)
    if (!c) return e
    return { ...e, id: `proposed:${e.id}`, teacher_id: c.new_teacher_id, room_id: c.new_room_id, start_hour: c.new_start_hour, end_hour: c.new_end_hour, origin: 'recovery' as const }
  })
}

export async function applyPlan(planId: string, actor: Actor) {
  const db = createAdminClient()
  const { data: plan, error } = await db.from('recovery_plans').select('*, changes:recovery_changes(*)').eq('id', planId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!plan) throw new HttpError(404, 'PLAN_NOT_FOUND', 'That recovery plan no longer exists.')
  if (plan.status !== 'proposed') throw new HttpError(409, 'PLAN_NOT_PROPOSED', `This plan is already ${plan.status}.`)

  const detail = await loadDisruption(plan.disruption_id)
  if (!detail || detail.disruption.status !== 'analyzed') throw new HttpError(409, 'DISRUPTION_NOT_OPEN', 'This disruption is no longer open.')
  const d = detail.disruption

  const state = await loadState()
  const active = state.entries.filter((e) => e.status === 'active')
  for (const c of plan.changes as PlanRow['changes']) {
    const src = active.find((e) => e.id === c.source_entry_id)
    if (!src || src.teacher_id !== c.original_teacher_id || src.room_id !== c.original_room_id || src.start_hour !== c.original_start_hour) {
      throw new HttpError(409, 'STALE_SOURCE', `${c.session_code} changed since this plan was generated. Re-analyse the disruption.`)
    }
  }

  const pending: AvailabilityRecord[] = unavailabilityFor(d).map((u) => ({
    resource_type: u.resource_type as 'teacher' | 'room',
    teacher_id: u.teacher_id || null,
    room_id: u.room_id || null,
    start_hour: u.start_hour,
    end_hour: u.end_hour,
    kind: 'unavailable',
    source: 'pending',
  }))
  const proposed = buildProposed(active, plan as PlanRow)
  const validation = validateTimetable(proposed, {
    catalog: state,
    unavailability: [...state.availability.filter((a) => a.kind === 'unavailable'), ...pending],
    expectedSessionCodes: [...new Set(state.entries.filter((e) => e.origin === 'original').map((e) => e.session_code))],
  })
  if (!validation.valid) {
    throw new HttpError(409, 'REVALIDATION_FAILED', 'Server revalidation rejected this plan against the latest timetable. Nothing was changed.', { conflicts: validation.conflicts })
  }

  const { data, error: rpcErr } = await db.rpc('apply_recovery_plan', {
    p_plan_id: planId,
    p_actor: actor.userId,
    p_unavailability: unavailabilityFor(d),
  })
  if (rpcErr) rpcError(rpcErr.message)
  return { ...(data as object), validation }
}

export async function rejectDisruption(disruptionId: string) {
  const { error } = await createAdminClient().rpc('reject_disruption', { p_disruption_id: disruptionId })
  if (error) rpcError(error.message)
}

export async function undoLatest() {
  const { data, error } = await createAdminClient().rpc('undo_latest_plan')
  if (error) rpcError(error.message)
  const validation = currentValidation(await loadState())
  return { ...(data as object), validation }
}

export async function resetDemo() {
  const { error } = await createAdminClient().rpc('reset_demo')
  if (error) throw new Error(error.message)
}

export type DemoScenario = 'teacher' | 'lab' | 'sequential'
export const DEMO_MESSAGES = {
  teacher: 'Patil sir is on leave after 11.',
  lab: 'Lab 2 PCs are down today.',
} as const

export async function runDemo(scenario: DemoScenario, actor: Actor) {
  await resetDemo()
  if (scenario === 'teacher' || scenario === 'lab') {
    return { steps: [{ message: DEMO_MESSAGES[scenario], ...(await analyzeDisruption(DEMO_MESSAGES[scenario], actor)) }] }
  }
  const steps = []
  for (const message of [DEMO_MESSAGES.teacher, DEMO_MESSAGES.lab]) {
    const analysis = await analyzeDisruption(message, actor)
    const detail = await loadDisruption(analysis.disruptionId)
    const best = detail?.plans.find((p) => p.rank === 1)
    if (!best) throw new HttpError(409, 'NO_PLAN', `No valid plan for "${message}".`)
    const applied = await applyPlan(best.id, actor)
    steps.push({ message, ...analysis, appliedPlanId: best.id, label: best.label, valid: applied.validation.valid })
  }
  return { steps, validation: currentValidation(await loadState()) }
}

export type ControlledTest = 'teacher_clash' | 'room_clash' | 'lab_compat'

/** Builds a hypothetical (never persisted) invalid assignment and runs full validation on it. */
export async function runControlledTest(test: ControlledTest) {
  const state = await loadState()
  const active = state.entries.filter((e) => e.status === 'active')
  const patil = state.teachers.find((t) => t.code === 'PATIL')!
  const room303 = state.rooms.find((r) => r.code === '303')!
  const room302 = state.rooms.find((r) => r.code === '302')!
  const hypo: TimetableEntry[] = active.map((e) => ({ ...e }))
  let description = ''

  const atHour = (classCode: string, hour: number) => {
    const cls = state.classes.find((c) => c.code === classCode)!
    return hypo.find((e) => e.class_id === cls.id && e.start_hour === hour)
  }
  const synth = (classCode: string, hour: number, teacherId: string, roomId: string, type: 'lecture' | 'lab' = 'lecture'): TimetableEntry => ({
    id: `test:${classCode}:${hour}`,
    session_code: `TEST-${classCode}-${hour}`,
    class_id: state.classes.find((c) => c.code === classCode)!.id,
    subject: type === 'lab' ? 'Test Lab' : 'Test Lecture',
    session_type: type,
    teacher_id: teacherId,
    room_id: roomId,
    start_hour: hour,
    end_hour: hour + 1,
    status: 'active',
    origin: 'recovery',
    parent_entry_id: null,
    recovery_plan_id: null,
    version: 1,
  })

  if (test === 'teacher_clash') {
    description = 'Attempt: assign Patil to both SY-A and SY-B during 11–12.'
    for (const [code, room] of [['SY-A', room303.id], ['SY-B', room302.id]] as const) {
      const e = atHour(code, 11)
      if (e) e.teacher_id = patil.id
      else hypo.push(synth(code, 11, patil.id, room))
    }
  } else if (test === 'room_clash') {
    description = 'Attempt: schedule SY-A in Room 302 during 12–1 while SY-B Maths already uses it.'
    const e = atHour('SY-A', 12)
    if (e) e.room_id = room302.id
    else hypo.push(synth('SY-A', 12, state.teachers.find((t) => t.code === 'DESHMUKH')!.id, room302.id))
  } else {
    description = 'Attempt: move the SY-A DBMS Lab into ordinary classroom Room 303.'
    const lab = hypo.find((e) => e.session_type === 'lab')
    if (lab) lab.room_id = room303.id
  }

  const validation = validateTimetable(hypo, {
    catalog: state,
    unavailability: state.availability.filter((a) => a.kind === 'unavailable'),
  })
  return { test, description, persisted: false, validation }
}
