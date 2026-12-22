import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type {
  AvailabilityRecord,
  ChangeExplanation,
  NoticeDraft,
  ScheduleState,
  ScoreFactor,
  TimetableEntry,
  ValidationResult,
} from '@/lib/engine/types'
import { validateTimetable } from '@/lib/engine/validator'

export interface DisruptionRow {
  id: string
  raw_message: string
  resource_type: 'teacher' | 'room' | null
  teacher_id: string | null
  room_id: string | null
  category: string | null
  start_hour: number | null
  end_hour: number | null
  status: 'analyzed' | 'no_solution' | 'resolved' | 'rejected' | 'reverted'
  affected_entry_ids: string[]
  analysis: {
    categoryLabel?: string
    resourceLabel?: string
    timeLabel?: string
    evidence?: string[]
    unaffectedReasons?: { sessionCode: string; reason: string }[]
    failureReason?: string | null
  }
  is_demo: boolean
  created_at: string
  resolved_at: string | null
}

export interface ChangeRow {
  id: string
  plan_id: string
  source_entry_id: string
  session_code: string
  original_teacher_id: string
  original_room_id: string
  original_start_hour: number
  original_end_hour: number
  new_teacher_id: string
  new_room_id: string
  new_start_hour: number
  new_end_hour: number
  change_kinds: string[]
  reason: string
  new_entry_id: string | null
  created_at: string
}

export interface PlanRow {
  id: string
  disruption_id: string
  rank: number
  label: string
  score: number
  score_breakdown: ScoreFactor[]
  explanation: ChangeExplanation[]
  validation: ValidationResult
  notice_drafts: NoticeDraft[]
  status: 'proposed' | 'applied' | 'rejected' | 'discarded' | 'reverted'
  applied_at: string | null
  reverted_at: string | null
  created_at: string
  changes: ChangeRow[]
}

export interface NoticeRow {
  id: string
  plan_id: string
  class_id: string
  body: string
  status: 'published' | 'withdrawn'
  created_at: string
}

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`)
  return (res.data ?? []) as T
}

export async function loadState(): Promise<ScheduleState> {
  const db = createAdminClient()
  const [teachers, rooms, classes, entries, availability] = await Promise.all([
    db.from('teachers').select('id, code, name, honorific').order('name'),
    db.from('rooms').select('id, code, name, room_type').order('code'),
    db.from('classes').select('id, code, name').order('code'),
    db.from('timetable_entries').select('*').order('start_hour').order('created_at'),
    db.from('resource_availability').select('id, resource_type, teacher_id, room_id, start_hour, end_hour, kind, source, disruption_id').order('start_hour'),
  ])
  return {
    teachers: must(teachers, 'teachers'),
    rooms: must(rooms, 'rooms'),
    classes: must(classes, 'classes'),
    entries: must(entries, 'timetable') as TimetableEntry[],
    availability: must(availability, 'availability') as AvailabilityRecord[],
  }
}

export function currentValidation(state: ScheduleState) {
  const active = state.entries.filter((e) => e.status === 'active')
  const codes = [...new Set(state.entries.filter((e) => e.origin === 'original').map((e) => e.session_code))]
  return validateTimetable(active, {
    catalog: state,
    unavailability: state.availability.filter((a) => a.kind === 'unavailable'),
    expectedSessionCodes: codes,
  })
}

export async function loadDisruptions(limit = 50): Promise<DisruptionRow[]> {
  const db = createAdminClient()
  return must(await db.from('disruptions').select('*').order('created_at', { ascending: false }).limit(limit), 'disruptions') as DisruptionRow[]
}

export async function loadPlans(filter: { disruptionId?: string; statuses?: PlanRow['status'][] } = {}): Promise<PlanRow[]> {
  const db = createAdminClient()
  let q = db.from('recovery_plans').select('*, changes:recovery_changes(*)')
  if (filter.disruptionId) q = q.eq('disruption_id', filter.disruptionId)
  if (filter.statuses) q = q.in('status', filter.statuses)
  const rows = must(await q.order('created_at', { ascending: false }).order('rank'), 'plans') as PlanRow[]
  return rows.map((r) => ({ ...r, score: Number(r.score) }))
}

export async function loadDisruption(id: string) {
  const db = createAdminClient()
  const { data, error } = await db.from('disruptions').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  const plans = (await loadPlans({ disruptionId: id })).sort((a, b) => a.rank - b.rank)
  return { disruption: data as DisruptionRow, plans }
}

export async function loadNotices(classId?: string | null): Promise<NoticeRow[]> {
  const db = createAdminClient()
  let q = db.from('notices').select('*').order('created_at', { ascending: false }).limit(100)
  if (classId) q = q.eq('class_id', classId)
  return must(await q, 'notices') as NoticeRow[]
}

export async function loadOverview() {
  const [state, disruptions, plans, notices] = await Promise.all([loadState(), loadDisruptions(100), loadPlans(), loadNotices()])
  return { state, disruptions, plans, notices }
}
