import { buildNotice } from './notices'
import { covers, DAY_END, DAY_START, formatRange, overlaps } from './time'
import type {
  AnalysisResult,
  AvailabilityRecord,
  CandidateVerdict,
  ChangeExplanation,
  ParsedDisruption,
  RecoveryPlan,
  ScheduleState,
  ScoreFactor,
  SessionChange,
  TimetableEntry,
} from './types'
import { validateTimetable } from './validator'

/**
 * Documented recovery quality model (0–100). Hard constraints are checked first;
 * only fully valid timetables are scored.
 */
export const SCORING_MODEL = [
  { factor: 'Baseline', points: '+100', rule: 'Every valid recovery starts at 100.' },
  { factor: 'Teacher reassignment', points: '−12 / session', rule: 'A different faculty member takes the session.' },
  { factor: 'Room change', points: '−8 / session', rule: 'The session leaves its original room.' },
  { factor: 'Time change', points: '−15 / session', rule: 'The session leaves its original period.' },
  { factor: 'Time distance', points: '−3 / hour', rule: 'Each hour the session is shifted from the original time.' },
  { factor: 'Affected sessions', points: '−2 / session', rule: 'Each session the disruption forces the engine to touch.' },
  { factor: 'Replacement load', points: '−4 / session', rule: 'Each other session the replacement teacher already teaches today (less slack).' },
  { factor: 'Total disruption', points: '−3 / class', rule: 'Each additional class beyond the first whose schedule changes.' },
] as const

interface Slot {
  start: number
  end: number
}

interface Verdict {
  ok: boolean
  reason: string
}

interface Option {
  slot: Slot
  teacherId: string
  roomId: string
  localScore: number
}

interface SessionAnalysis {
  entry: TimetableEntry
  affectedBecause: string
  options: Option[]
  verdictsBySlot: Map<string, { teachers: Map<string, Verdict>; rooms: Map<string, Verdict> }>
  originalSlotBlocker: string | null
}

const slotKey = (s: Slot) => `${s.start}-${s.end}`

function pendingUnavailability(d: ParsedDisruption): AvailabilityRecord {
  return {
    resource_type: d.resourceType,
    teacher_id: d.teacherId,
    room_id: d.roomId,
    start_hour: d.startHour,
    end_hour: d.endHour,
    kind: 'unavailable',
    source: 'pending',
  }
}

export function findAffectedSessions(d: ParsedDisruption, timetable: TimetableEntry[]) {
  return timetable.filter(
    (e) =>
      e.status === 'active' &&
      overlaps(e.start_hour, e.end_hour, d.startHour, d.endHour) &&
      ((d.resourceType === 'teacher' && e.teacher_id === d.teacherId) || (d.resourceType === 'room' && e.room_id === d.roomId)),
  )
}

interface ResourceCtx {
  state: ScheduleState
  active: TimetableEntry[]
  unavailability: AvailabilityRecord[]
  excludeIds: Set<string>
}

function describeBusy(e: TimetableEntry, state: ScheduleState) {
  const cls = state.classes.find((c) => c.id === e.class_id)?.code
  return `${cls} ${e.subject} at ${formatRange(e.start_hour, e.end_hour)}`
}

function teacherVerdict(teacherId: string, slot: Slot, session: TimetableEntry, ctx: ResourceCtx): Verdict {
  const blocked = ctx.unavailability.find(
    (u) => u.kind === 'unavailable' && u.resource_type === 'teacher' && u.teacher_id === teacherId && overlaps(slot.start, slot.end, u.start_hour, u.end_hour),
  )
  if (blocked) return { ok: false, reason: `unavailable ${formatRange(blocked.start_hour, blocked.end_hour)} (${blocked.source === 'pending' ? 'this disruption' : 'approved disruption'})` }
  const busy = ctx.active.find((e) => !ctx.excludeIds.has(e.id) && e.teacher_id === teacherId && overlaps(slot.start, slot.end, e.start_hour, e.end_hour))
  if (busy) return { ok: false, reason: `already teaching ${describeBusy(busy, ctx.state)}` }
  if (teacherId === session.teacher_id && slot.start === session.start_hour && slot.end === session.end_hour) {
    return { ok: true, reason: 'assigned faculty for this period' }
  }
  const free = ctx.state.availability.filter((a) => a.kind === 'free' && a.resource_type === 'teacher' && a.teacher_id === teacherId)
  const fit = free.find((a) => covers(a.start_hour, a.end_hour, slot.start, slot.end))
  if (fit) return { ok: true, reason: `declared free ${formatRange(fit.start_hour, fit.end_hour)}` }
  return {
    ok: false,
    reason: free.length
      ? `declared free only ${free.map((a) => formatRange(a.start_hour, a.end_hour)).join(', ')}, not ${formatRange(slot.start, slot.end)}`
      : 'no declared free period',
  }
}

function roomVerdict(roomId: string, slot: Slot, session: TimetableEntry, ctx: ResourceCtx): Verdict {
  const room = ctx.state.rooms.find((r) => r.id === roomId)!
  const needs = session.session_type === 'lab' ? 'laboratory' : 'classroom'
  if (room.room_type !== needs) return { ok: false, reason: `${room.room_type} — ${session.subject} requires a ${needs}` }
  const blocked = ctx.unavailability.find(
    (u) => u.kind === 'unavailable' && u.resource_type === 'room' && u.room_id === roomId && overlaps(slot.start, slot.end, u.start_hour, u.end_hour),
  )
  if (blocked) return { ok: false, reason: `unavailable ${formatRange(blocked.start_hour, blocked.end_hour)} (${blocked.source === 'pending' ? 'this disruption' : 'approved disruption'})` }
  const busy = ctx.active.find((e) => !ctx.excludeIds.has(e.id) && e.room_id === roomId && overlaps(slot.start, slot.end, e.start_hour, e.end_hour))
  if (busy) return { ok: false, reason: `occupied by ${describeBusy(busy, ctx.state)}` }
  if (roomId === session.room_id && slot.start === session.start_hour && slot.end === session.end_hour) {
    return { ok: true, reason: 'original room for this period' }
  }
  const free = ctx.state.availability.filter((a) => a.kind === 'free' && a.resource_type === 'room' && a.room_id === roomId)
  const fit = free.find((a) => covers(a.start_hour, a.end_hour, slot.start, slot.end))
  if (fit) return { ok: true, reason: `${needs}, declared free ${formatRange(fit.start_hour, fit.end_hour)}` }
  return {
    ok: false,
    reason: free.length
      ? `declared free only ${free.map((a) => formatRange(a.start_hour, a.end_hour)).join(', ')}, not ${formatRange(slot.start, slot.end)}`
      : 'no declared free period',
  }
}

/** Returns every valid (teacher, room) pair for a session at a given slot, with verdicts for explanation. */
export function findAvailableResources(session: TimetableEntry, slot: Slot, ctx: ResourceCtx) {
  const teachers = new Map(ctx.state.teachers.map((t) => [t.id, teacherVerdict(t.id, slot, session, ctx)]))
  const rooms = new Map(ctx.state.rooms.map((r) => [r.id, roomVerdict(r.id, slot, session, ctx)]))
  return { teachers, rooms }
}

function teacherLoad(teacherId: string, entries: TimetableEntry[], excludeSession: string) {
  return entries.filter((e) => e.status === 'active' && e.teacher_id === teacherId && e.session_code !== excludeSession).length
}

function analyseSession(entry: TimetableEntry, d: ParsedDisruption, ctx: ResourceCtx): SessionAnalysis {
  const dur = entry.end_hour - entry.start_hour
  const original: Slot = { start: entry.start_hour, end: entry.end_hour }
  const slots: Slot[] = [original]
  for (let s = DAY_START; s + dur <= DAY_END; s++) if (s !== entry.start_hour) slots.push({ start: s, end: s + dur })

  const options: Option[] = []
  const verdictsBySlot: SessionAnalysis['verdictsBySlot'] = new Map()
  let originalSlotBlocker: string | null = null

  for (const slot of slots) {
    const classBusy = ctx.active.find((e) => !ctx.excludeIds.has(e.id) && e.class_id === entry.class_id && overlaps(slot.start, slot.end, e.start_hour, e.end_hour))
    if (classBusy) continue
    const { teachers, rooms } = findAvailableResources(entry, slot, ctx)
    verdictsBySlot.set(slotKey(slot), { teachers, rooms })
    const okTeachers = [...teachers].filter(([, v]) => v.ok).map(([id]) => id)
    const okRooms = [...rooms].filter(([, v]) => v.ok).map(([id]) => id)

    if (slot === original && (!okTeachers.length || !okRooms.length)) {
      const parts: string[] = []
      if (!okTeachers.length) parts.push('no teacher is available')
      if (!okRooms.length) {
        const needs = entry.session_type === 'lab' ? 'laboratory' : 'classroom'
        parts.push(`no compatible ${needs} is available (${[...rooms].filter(([id]) => ctx.state.rooms.find((r) => r.id === id)?.room_type === needs).map(([id, v]) => `${ctx.state.rooms.find((r) => r.id === id)?.name}: ${v.reason}`).join('; ')})`)
      }
      originalSlotBlocker = `At the original period ${formatRange(slot.start, slot.end)}, ${parts.join(' and ')}.`
    }

    for (const t of okTeachers) {
      for (const r of okRooms) {
        let local = 0
        if (t !== entry.teacher_id) local += 12 + 4 * teacherLoad(t, ctx.active, entry.session_code)
        if (r !== entry.room_id) local += 8
        if (slot.start !== entry.start_hour) local += 15 + 3 * Math.abs(slot.start - entry.start_hour)
        options.push({ slot, teacherId: t, roomId: r, localScore: local })
      }
    }
  }

  options.sort((a, b) => a.localScore - b.localScore)
  const teacherName = ctx.state.teachers.find((t) => t.id === entry.teacher_id)?.name
  const roomName = ctx.state.rooms.find((r) => r.id === entry.room_id)?.name
  const affectedBecause =
    d.resourceType === 'teacher'
      ? `${entry.session_code} (${formatRange(entry.start_hour, entry.end_hour)}) is taught by ${teacherName}, who is unavailable ${d.timeLabel}.`
      : `${entry.session_code} (${formatRange(entry.start_hour, entry.end_hour)}) is held in ${roomName}, which is unavailable (${d.categoryLabel.toLowerCase()}, ${d.timeLabel}).`

  return { entry, affectedBecause, options: options.slice(0, 6), verdictsBySlot, originalSlotBlocker }
}

function buildExplanation(sa: SessionAnalysis, chosen: Option, state: ScheduleState): ChangeExplanation {
  const v = sa.verdictsBySlot.get(slotKey(chosen.slot))!
  const name = (id: string) => state.teachers.find((t) => t.id === id)?.name ?? id
  const rname = (id: string) => state.rooms.find((r) => r.id === id)?.name ?? id
  const e = sa.entry

  const teachersConsidered: CandidateVerdict[] = [...v.teachers].map(([id, vd]) => ({
    id,
    label: name(id),
    accepted: id === chosen.teacherId,
    reason: id === chosen.teacherId ? `Selected — ${vd.reason}` : vd.ok ? `Valid but ranked lower — ${vd.reason}${id !== e.teacher_id ? `, already teaches ${teacherLoad(id, state.entries, e.session_code)} other session(s) today` : ''}` : `Rejected — ${vd.reason}`,
  }))
  const roomsConsidered: CandidateVerdict[] = [...v.rooms].map(([id, vd]) => ({
    id,
    label: rname(id),
    accepted: id === chosen.roomId,
    reason: id === chosen.roomId ? `Selected — ${vd.reason}` : vd.ok ? `Valid but ranked lower — ${vd.reason}` : `Rejected — ${vd.reason}`,
  }))

  const tv = v.teachers.get(chosen.teacherId)!
  const rv = v.rooms.get(chosen.roomId)!
  const load = teacherLoad(chosen.teacherId, state.entries, e.session_code)
  const teacherDecision =
    chosen.teacherId === e.teacher_id
      ? `${name(chosen.teacherId)} is preserved as faculty: ${tv.reason} and has no clash at ${formatRange(chosen.slot.start, chosen.slot.end)}.`
      : `${name(chosen.teacherId)} selected: ${tv.reason}, no clash at ${formatRange(chosen.slot.start, chosen.slot.end)}, ${load === 0 ? 'no other teaching load today' : `${load} other session(s) today`}.`
  const roomDecision =
    chosen.roomId === e.room_id
      ? `${rname(chosen.roomId)} is preserved: ${rv.reason}.`
      : `${rname(chosen.roomId)} selected: ${rv.reason}, no other session booked in it at ${formatRange(chosen.slot.start, chosen.slot.end)}.`
  const timeDecision =
    chosen.slot.start === e.start_hour
      ? `Original period ${formatRange(e.start_hour, e.end_hour)} is preserved.`
      : `Moved from ${formatRange(e.start_hour, e.end_hour)} to ${formatRange(chosen.slot.start, chosen.slot.end)}. ${sa.originalSlotBlocker ?? 'Keeping the original period scored lower.'} ${state.classes.find((c) => c.id === e.class_id)?.code} is free at the new period.`

  return { sessionCode: e.session_code, affectedBecause: sa.affectedBecause, teacherDecision, roomDecision, timeDecision, teachersConsidered, roomsConsidered }
}

function cartesian<T>(lists: T[][]): T[][] {
  return lists.reduce<T[][]>((acc, list) => acc.flatMap((combo) => list.map((x) => [...combo, x])), [[]])
}

/**
 * Generates up to three fully validated recovery plans against the latest
 * approved timetable. Returns no plans (and a reason) when nothing is valid.
 */
export function generateRecoveryPlan(d: ParsedDisruption, state: ScheduleState): AnalysisResult {
  const active = state.entries.filter((e) => e.status === 'active')
  const pending = pendingUnavailability(d)
  const unavailability = [...state.availability.filter((a) => a.kind === 'unavailable'), pending]
  const expectedSessionCodes = [...new Set(active.map((e) => e.session_code))]
  const affected = findAffectedSessions(d, active)

  const relatedIds = new Set(active.filter((e) => e.teacher_id === d.teacherId || e.room_id === d.roomId).map((e) => e.id))
  const unaffectedReasons = active
    .filter((e) => relatedIds.has(e.id) && !affected.some((a) => a.id === e.id))
    .map((e) => ({ sessionCode: e.session_code, reason: `${formatRange(e.start_hour, e.end_hour)} does not overlap the disruption window (${d.timeLabel}); kept unchanged.` }))

  if (affected.length === 0) {
    const validation = validateTimetable(active, { catalog: state, unavailability, expectedSessionCodes })
    return {
      affected,
      unaffectedReasons,
      failureReason: validation.valid ? null : 'The current timetable already has conflicts. Resolve them in the Conflict Monitor first.',
      plans: validation.valid
        ? [
            {
              rank: 1,
              label: 'Record unavailability — no session changes needed',
              score: 100,
              scoreBreakdown: [{ factor: 'Baseline', detail: 'No active session uses this resource in the window', points: 100 }],
              changes: [],
              explanation: [],
              validation,
              noticeDrafts: [],
              proposedEntries: active,
            },
          ]
        : [],
    }
  }

  const ctx: ResourceCtx = { state, active, unavailability, excludeIds: new Set(affected.map((a) => a.id)) }
  const analyses = affected.map((e) => analyseSession(e, d, ctx))

  const blocked = analyses.filter((a) => a.options.length === 0)
  if (blocked.length) {
    return {
      affected,
      unaffectedReasons,
      plans: [],
      failureReason: blocked
        .map((a) => `${a.entry.session_code}: ${a.originalSlotBlocker ?? 'no period has both a free teacher and a compatible free room'} No alternative period passes every constraint either.`)
        .join(' '),
    }
  }

  const plans: RecoveryPlan[] = []
  for (const combo of cartesian(analyses.map((a) => a.options))) {
    const changes: SessionChange[] = combo.map((opt, i) => {
      const e = analyses[i].entry
      const kinds: SessionChange['changeKinds'] = []
      if (opt.teacherId !== e.teacher_id) kinds.push('teacher')
      if (opt.roomId !== e.room_id) kinds.push('room')
      if (opt.slot.start !== e.start_hour) kinds.push('time')
      return {
        sourceEntryId: e.id,
        sessionCode: e.session_code,
        classId: e.class_id,
        subject: e.subject,
        sessionType: e.session_type,
        original: { teacherId: e.teacher_id, roomId: e.room_id, startHour: e.start_hour, endHour: e.end_hour },
        proposed: { teacherId: opt.teacherId, roomId: opt.roomId, startHour: opt.slot.start, endHour: opt.slot.end },
        changeKinds: kinds,
        reason: analyses[i].affectedBecause,
      }
    })

    const proposedEntries: TimetableEntry[] = active.map((e) => {
      const c = changes.find((x) => x.sourceEntryId === e.id)
      if (!c) return e
      return {
        ...e,
        id: `proposed:${e.id}`,
        teacher_id: c.proposed.teacherId,
        room_id: c.proposed.roomId,
        start_hour: c.proposed.startHour,
        end_hour: c.proposed.endHour,
        origin: 'recovery',
        parent_entry_id: e.id,
        version: e.version + 1,
      }
    })

    const validation = validateTimetable(proposedEntries, { catalog: state, unavailability, expectedSessionCodes })
    if (!validation.valid) continue

    const breakdown: ScoreFactor[] = [{ factor: 'Baseline', detail: 'Valid timetable', points: 100 }]
    for (const c of changes) {
      if (c.changeKinds.includes('teacher')) {
        breakdown.push({ factor: 'Teacher reassignment', detail: `${c.sessionCode} → ${state.teachers.find((t) => t.id === c.proposed.teacherId)?.name}`, points: -12 })
        const load = teacherLoad(c.proposed.teacherId, proposedEntries, c.sessionCode)
        if (load) breakdown.push({ factor: 'Replacement load', detail: `${state.teachers.find((t) => t.id === c.proposed.teacherId)?.name} teaches ${load} other session(s) today`, points: -4 * load })
      }
      if (c.changeKinds.includes('room')) breakdown.push({ factor: 'Room change', detail: `${c.sessionCode} → ${state.rooms.find((r) => r.id === c.proposed.roomId)?.name}`, points: -8 })
      if (c.changeKinds.includes('time')) {
        const shift = Math.abs(c.proposed.startHour - c.original.startHour)
        breakdown.push({ factor: 'Time change', detail: `${c.sessionCode} moved to ${formatRange(c.proposed.startHour, c.proposed.endHour)}`, points: -15 })
        breakdown.push({ factor: 'Time distance', detail: `${shift} hour(s) from original`, points: -3 * shift })
      }
    }
    breakdown.push({ factor: 'Affected sessions', detail: `${changes.length} session(s) touched`, points: -2 * changes.length })
    const classes = new Set(changes.map((c) => c.classId)).size
    if (classes > 1) breakdown.push({ factor: 'Total disruption', detail: `${classes} classes affected`, points: -3 * (classes - 1) })
    const score = Math.max(0, Math.min(100, breakdown.reduce((s, f) => s + f.points, 0)))

    const label = changes
      .map((c) => {
        const t = state.teachers.find((x) => x.id === c.proposed.teacherId)!
        const r = state.rooms.find((x) => x.id === c.proposed.roomId)!
        return `${c.sessionCode.split('-').slice(1).join(' ')}: ${t.name} · ${r.name} · ${formatRange(c.proposed.startHour, c.proposed.endHour)}`
      })
      .join(' | ')

    plans.push({
      rank: 0,
      label,
      score,
      scoreBreakdown: breakdown,
      changes,
      explanation: combo.map((opt, i) => buildExplanation(analyses[i], opt, state)),
      validation,
      noticeDrafts: changes.map((c) => buildNotice(c, state)),
      proposedEntries,
    })
  }

  plans.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
  const top = plans.slice(0, 3).map((p, i) => ({ ...p, rank: i + 1 }))

  return {
    affected,
    unaffectedReasons,
    plans: top,
    failureReason: top.length ? null : 'Every candidate combination violated at least one hard constraint when the full timetable was validated. The timetable was not modified.',
  }
}

export function unavailabilityFor(d: { resource_type: string | null; teacher_id: string | null; room_id: string | null; start_hour: number | null; end_hour: number | null }) {
  if (!d.resource_type || d.start_hour === null || d.end_hour === null) return []
  return [{ resource_type: d.resource_type, teacher_id: d.teacher_id ?? '', room_id: d.room_id ?? '', start_hour: d.start_hour, end_hour: d.end_hour }]
}
