import type { Catalog, ParseResult, Room, Teacher } from './types'
import { DAY_END, DAY_START, formatRange } from './time'

const EXAMPLES = [
  'Patil sir is on leave after 11.',
  "Patil sir won't be available post 11.",
  'Lab 2 PCs are down today.',
  'Room 301 is unavailable from 10 to 11.',
]

const TEACHER_ABSENCE = /\b(leave|absent|sick|ill|unavailable|not available|won'?t be available|will not be available|not coming|off|out|away|busy|emergency|can'?t (?:come|make it|take))\b/
const EQUIPMENT_FAILURE = /\b(pcs?|computers?|systems?|machines?|equipment|projector|network|internet|power)\b.*\b(down|not working|broken|crashed|failed|failure|dead|offline|out of order)\b|\b(down|not working|broken|out of order|offline)\b/
const ROOM_BLOCKED = /\b(unavailable|not available|closed|blocked|occupied|booked|locked|under maintenance|maintenance|flooded|cleaning|renovation|reserved|down|not working|broken)\b/

/**
 * Converts a spoken college hour to 24h. Without an explicit am/pm, 1–7 are read
 * as afternoon because no lectures run between 1 AM and 7 AM.
 */
function toHour(raw: string, meridiem?: string): number | null {
  const n = Number.parseInt(raw, 10)
  if (Number.isNaN(n) || n < 1 || n > 12) return null
  const m = meridiem?.toLowerCase().replace(/\./g, '')
  if (m === 'pm') return n === 12 ? 12 : n + 12
  if (m === 'am') return n === 12 ? 0 : n
  return n <= 7 ? n + 12 : n
}

const H = String.raw`(\d{1,2})(?::00)?\s*(a\.?m\.?|p\.?m\.?)?`

interface TimeParse {
  start: number
  end: number
  evidence: string
}

function parseTime(text: string): TimeParse | null | 'invalid' {
  const range = new RegExp(String.raw`\b(?:from|between)?\s*${H}\s*(?:to|till|until|-|–|and)\s*${H}`, 'i').exec(text)
  if (range) {
    const start = toHour(range[1], range[2] ?? range[4])
    const end = toHour(range[3], range[4])
    if (start === null || end === null || end <= start) return 'invalid'
    return { start, end, evidence: `time range "${range[0].trim()}"` }
  }
  const after = new RegExp(String.raw`\b(after|post|from|since|starting(?: at)?|onwards? from|beyond)\s+${H}\s*(?:onwards?)?`, 'i').exec(text)
  if (after) {
    const start = toHour(after[2], after[3])
    if (start === null) return 'invalid'
    return { start, end: DAY_END, evidence: `"${after[0].trim()}" → from ${formatRange(start, DAY_END)}` }
  }
  const before = new RegExp(String.raw`\b(before|until|till|up to|upto)\s+${H}`, 'i').exec(text)
  if (before) {
    const end = toHour(before[2], before[3])
    if (end === null || end <= DAY_START) return 'invalid'
    return { start: DAY_START, end, evidence: `"${before[0].trim()}" → until ${end}` }
  }
  const at = new RegExp(String.raw`\b(?:at|for the)\s+${H}\s*(?:lecture|period|slot|class)?`, 'i').exec(text)
  if (at) {
    const start = toHour(at[1], at[2])
    if (start === null) return 'invalid'
    return { start, end: start + 1, evidence: `"${at[0].trim()}" → single period` }
  }
  if (/\b(today|whole day|all day|full day|entire day|for the day|rest of the day)\b/i.test(text)) {
    return { start: DAY_START, end: DAY_END, evidence: '"today" → whole working day' }
  }
  return null
}

function findTeachers(text: string, teachers: Teacher[]) {
  return teachers.filter((t) => new RegExp(String.raw`\b${t.name.toLowerCase()}\b`).test(text))
}

function findRooms(text: string, rooms: Room[]) {
  const hits = new Set<Room>()
  for (const room of rooms) {
    if (room.room_type === 'laboratory') {
      const num = room.code.replace(/\D/g, '')
      if (new RegExp(String.raw`\b(?:lab|laboratory)\s*-?\s*${num}\b`).test(text)) hits.add(room)
    } else if (new RegExp(String.raw`\b(?:room|classroom|class room|hall|r)?\s*-?\s*${room.code}\b`).test(text)) {
      hits.add(room)
    }
  }
  return [...hits]
}

/**
 * Deterministic natural-language disruption parser. It extracts resource,
 * category and period and asks for clarification instead of guessing.
 */
export function parseDisruption(message: string, catalog: Catalog): ParseResult {
  const text = message.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()
  if (text.length < 3) {
    return { ok: false, reason: 'empty', message: 'Please describe the disruption.', suggestions: EXAMPLES }
  }

  const teachers = findTeachers(text, catalog.teachers)
  const rooms = findRooms(text, catalog.rooms)
  const total = teachers.length + rooms.length

  if (total === 0) {
    return {
      ok: false,
      reason: 'unknown_resource',
      message:
        'No known teacher, room or laboratory was found in the message. Known resources: ' +
        [...catalog.teachers.map((t) => t.name), ...catalog.rooms.map((r) => r.name)].join(', ') +
        '.',
      suggestions: EXAMPLES,
    }
  }
  if (total > 1) {
    return {
      ok: false,
      reason: 'multiple_resources',
      message: `The message mentions more than one resource (${[...teachers.map((t) => t.name), ...rooms.map((r) => r.name)].join(', ')}). Report one disruption at a time so each recovery can be validated separately.`,
      suggestions: EXAMPLES,
    }
  }

  const time = parseTime(text)
  if (time === 'invalid') {
    return { ok: false, reason: 'ambiguous_time', message: 'The time period could not be read. Use a form such as "from 10 to 11" or "after 11".', suggestions: EXAMPLES }
  }
  if (time === null) {
    return {
      ok: false,
      reason: 'ambiguous_time',
      message: 'When does this disruption apply? Add a period such as "after 11", "from 10 to 11" or "today".',
      suggestions: EXAMPLES,
    }
  }

  const evidence: string[] = []
  if (teachers.length === 1) {
    const t = teachers[0]
    if (!TEACHER_ABSENCE.test(text)) {
      return { ok: false, reason: 'unknown_category', message: `What happened to ${t.name}? Mention leave, absence or unavailability.`, suggestions: EXAMPLES }
    }
    evidence.push(`resource "${t.name}" matched teacher ${t.code}`, 'absence keyword detected', time.evidence)
    return {
      ok: true,
      resourceType: 'teacher',
      teacherId: t.id,
      roomId: null,
      resourceLabel: `${t.name} ${t.honorific}`,
      category: 'teacher_absence',
      categoryLabel: 'Teacher absence',
      startHour: Math.max(time.start, DAY_START),
      endHour: Math.min(time.end, DAY_END),
      timeLabel: formatRange(time.start, time.end),
      evidence,
    }
  }

  const room = rooms[0]
  const isLab = room.room_type === 'laboratory'
  const equipment = isLab && EQUIPMENT_FAILURE.test(text)
  if (!equipment && !ROOM_BLOCKED.test(text)) {
    return { ok: false, reason: 'unknown_category', message: `What is wrong with ${room.name}? Mention that it is unavailable, closed or that equipment is down.`, suggestions: EXAMPLES }
  }
  evidence.push(`resource matched ${isLab ? 'laboratory' : 'room'} ${room.name}`, equipment ? 'equipment failure keyword detected' : 'unavailability keyword detected', time.evidence)
  return {
    ok: true,
    resourceType: 'room',
    teacherId: null,
    roomId: room.id,
    resourceLabel: room.name,
    category: equipment ? 'lab_equipment_failure' : 'room_unavailable',
    categoryLabel: equipment ? 'Laboratory equipment failure' : 'Room unavailable',
    startHour: Math.max(time.start, DAY_START),
    endHour: Math.min(time.end, DAY_END),
    timeLabel: time.start === DAY_START && time.end === DAY_END ? 'whole day' : formatRange(time.start, time.end),
    evidence,
  }
}

export const EXAMPLE_PROMPTS = EXAMPLES
