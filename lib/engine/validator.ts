import type { AvailabilityRecord, Catalog, Conflict, TimetableEntry, ValidationCheck, ValidationResult } from './types'
import { formatRange, overlaps } from './time'

export interface ValidationContext {
  catalog: Catalog
  /** Unavailable windows that every active session must avoid. */
  unavailability: AvailabilityRecord[]
  /** Session codes that must each appear exactly once (session preservation). */
  expectedSessionCodes?: string[]
}

function describe(e: TimetableEntry, catalog: Catalog) {
  const cls = catalog.classes.find((c) => c.id === e.class_id)?.code ?? '?'
  const teacher = catalog.teachers.find((t) => t.id === e.teacher_id)?.name ?? '?'
  const room = catalog.rooms.find((r) => r.id === e.room_id)?.name ?? '?'
  return `${formatRange(e.start_hour, e.end_hour)} ${cls} ${e.subject} (${teacher}, ${room})`
}

function pairClashes(
  entries: TimetableEntry[],
  key: (e: TimetableEntry) => string,
  type: 'teacher' | 'class' | 'room',
  resourceName: (id: string) => string,
  catalog: Catalog,
): Conflict[] {
  const conflicts: Conflict[] = []
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i]
      const b = entries[j]
      if (key(a) !== key(b) || !overlaps(a.start_hour, a.end_hour, b.start_hour, b.end_hour)) continue
      const start = Math.max(a.start_hour, b.start_hour)
      const end = Math.min(a.end_hour, b.end_hour)
      const name = resourceName(key(a))
      const noun = type === 'teacher' ? 'Teacher' : type === 'class' ? 'Class' : 'Room'
      conflicts.push({
        type,
        title: `${noun} clash: ${name}`,
        resource: name,
        period: formatRange(start, end),
        sessions: [describe(a, catalog), describe(b, catalog)],
        explanation:
          type === 'teacher'
            ? `${name} would have to teach ${a.session_code} and ${b.session_code} at the same time during ${formatRange(start, end)}.`
            : type === 'class'
              ? `${name} would have to attend ${a.session_code} and ${b.session_code} simultaneously during ${formatRange(start, end)}.`
              : `${name} would host ${a.session_code} and ${b.session_code} simultaneously during ${formatRange(start, end)}.`,
      })
    }
  }
  return conflicts
}

/**
 * Validates a complete timetable against every hard constraint (A–F).
 * Only active entries are considered.
 */
export function validateTimetable(all: TimetableEntry[], ctx: ValidationContext): ValidationResult {
  const { catalog } = ctx
  const entries = all.filter((e) => e.status === 'active')
  const teacherName = (id: string) => catalog.teachers.find((t) => t.id === id)?.name ?? id
  const roomName = (id: string) => catalog.rooms.find((r) => r.id === id)?.name ?? id
  const className = (id: string) => catalog.classes.find((c) => c.id === id)?.code ?? id

  const teacher = pairClashes(entries, (e) => e.teacher_id, 'teacher', teacherName, catalog)
  const cls = pairClashes(entries, (e) => e.class_id, 'class', className, catalog)
  const room = pairClashes(entries, (e) => e.room_id, 'room', roomName, catalog)

  const lab: Conflict[] = []
  for (const e of entries) {
    const r = catalog.rooms.find((x) => x.id === e.room_id)
    if (!r) continue
    const needs = e.session_type === 'lab' ? 'laboratory' : 'classroom'
    if (r.room_type !== needs) {
      lab.push({
        type: 'lab',
        title: `Room compatibility: ${e.subject} in ${r.name}`,
        resource: r.name,
        period: formatRange(e.start_hour, e.end_hour),
        sessions: [describe(e, catalog)],
        explanation: `${e.subject} is a ${e.session_type} session and requires a ${needs}, but ${r.name} is a ${r.room_type}.`,
      })
    }
  }

  const availability: Conflict[] = []
  for (const e of entries) {
    for (const u of ctx.unavailability) {
      if (u.kind !== 'unavailable' || !overlaps(e.start_hour, e.end_hour, u.start_hour, u.end_hour)) continue
      const hitTeacher = u.resource_type === 'teacher' && u.teacher_id === e.teacher_id
      const hitRoom = u.resource_type === 'room' && u.room_id === e.room_id
      if (!hitTeacher && !hitRoom) continue
      const name = hitTeacher ? teacherName(e.teacher_id) : roomName(e.room_id)
      availability.push({
        type: 'availability',
        title: `Unavailable resource: ${name}`,
        resource: name,
        period: formatRange(Math.max(e.start_hour, u.start_hour), Math.min(e.end_hour, u.end_hour)),
        sessions: [describe(e, catalog)],
        explanation: `${name} is marked unavailable for ${formatRange(u.start_hour, u.end_hour)}${u.source === 'pending' ? ' by the disruption being analysed' : ' by an approved disruption'}, but ${e.session_code} still uses it.`,
      })
    }
  }

  const preservation: Conflict[] = []
  if (ctx.expectedSessionCodes) {
    const counts = new Map<string, number>()
    for (const e of entries) counts.set(e.session_code, (counts.get(e.session_code) ?? 0) + 1)
    for (const code of ctx.expectedSessionCodes) {
      const n = counts.get(code) ?? 0
      if (n !== 1) {
        preservation.push({
          type: 'preservation',
          title: n === 0 ? `Session deleted: ${code}` : `Session duplicated: ${code}`,
          resource: code,
          period: '—',
          sessions: entries.filter((e) => e.session_code === code).map((e) => describe(e, catalog)),
          explanation: n === 0 ? `${code} has no active assignment.` : `${code} has ${n} active assignments; exactly one is allowed.`,
        })
      }
    }
    for (const code of counts.keys()) {
      if (!ctx.expectedSessionCodes.includes(code)) {
        preservation.push({ type: 'preservation', title: `Unexpected session: ${code}`, resource: code, period: '—', sessions: [], explanation: `${code} is not part of the academic timetable.` })
      }
    }
  }

  const checks: ValidationCheck[] = [
    { id: 'teacher', label: 'Teacher conflict', passed: teacher.length === 0, detail: teacher.length ? `${teacher.length} teacher clash(es)` : `No teacher teaches two sessions at once across ${entries.length} sessions` },
    { id: 'class', label: 'Class conflict', passed: cls.length === 0, detail: cls.length ? `${cls.length} class clash(es)` : 'No class attends two sessions at once' },
    { id: 'room', label: 'Room conflict', passed: room.length === 0, detail: room.length ? `${room.length} room clash(es)` : 'No room hosts two sessions at once' },
    { id: 'lab', label: 'Room compatibility', passed: lab.length === 0, detail: lab.length ? `${lab.length} incompatible room assignment(s)` : 'Every lab session is in a laboratory and every lecture in a classroom' },
    { id: 'availability', label: 'Resource availability', passed: availability.length === 0, detail: availability.length ? `${availability.length} session(s) use unavailable resources` : 'No session uses a resource during its unavailable window' },
    {
      id: 'preservation',
      label: 'Session preservation',
      passed: preservation.length === 0,
      detail: ctx.expectedSessionCodes
        ? preservation.length
          ? `${preservation.length} preservation issue(s)`
          : `All ${ctx.expectedSessionCodes.length} academic sessions have exactly one active assignment`
        : 'Not evaluated',
    },
  ]

  const conflicts = [...teacher, ...cls, ...room, ...lab, ...availability, ...preservation]
  return { valid: conflicts.length === 0, checks, conflicts }
}
