import { formatMeridiemRange } from '@/lib/engine/time'
import type { ScheduleState } from '@/lib/engine/types'

export function makeLookup(state: ScheduleState) {
  const teachers = new Map(state.teachers.map((t) => [t.id, t]))
  const rooms = new Map(state.rooms.map((r) => [r.id, r]))
  const classes = new Map(state.classes.map((c) => [c.id, c]))
  return {
    teacher: (id: string) => teachers.get(id)?.name ?? 'Unknown',
    teacherFull: (id: string) => {
      const t = teachers.get(id)
      return t ? `${t.name} ${t.honorific}` : 'Unknown'
    },
    room: (id: string) => rooms.get(id)?.name ?? 'Unknown',
    classCode: (id: string) => classes.get(id)?.code ?? 'Unknown',
  }
}

export type Lookup = ReturnType<typeof makeLookup>

export const range = (start: number, end: number) => formatMeridiemRange(start, end)

export function timeAgo(iso: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}
