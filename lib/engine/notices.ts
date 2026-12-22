import type { Catalog, NoticeDraft, SessionChange } from './types'
import { formatMeridiemRange, meridiemHour } from './time'

export function buildNotice(change: SessionChange, catalog: Catalog): NoticeDraft {
  const cls = catalog.classes.find((c) => c.id === change.classId)
  const teacher = catalog.teachers.find((t) => t.id === change.proposed.teacherId)
  const room = catalog.rooms.find((r) => r.id === change.proposed.roomId)
  const sessionName = change.sessionType === 'lecture' ? `${change.subject} lecture` : change.subject
  const from = `${meridiemHour(change.original.startHour)} to ${meridiemHour(change.original.endHour)}`
  const teacherLabel = teacher ? `${teacher.name} ${teacher.honorific}` : 'a replacement teacher'
  const roomLabel = room?.name ?? 'a new room'
  const kinds = new Set(change.changeKinds)

  let action: string
  if (kinds.has('time')) {
    action = `has been rescheduled to ${formatMeridiemRange(change.proposed.startHour, change.proposed.endHour)} in ${roomLabel}`
    if (kinds.has('teacher')) action += ` and will be conducted by ${teacherLabel}`
  } else if (kinds.has('teacher')) {
    action = `will now be conducted by ${teacherLabel} in ${roomLabel}`
  } else {
    action = `will now be held in ${roomLabel}`
  }

  return {
    class_id: change.classId,
    class_code: cls?.code ?? '',
    body: `NOTICE: ${cls?.code ?? 'Students'} students, your ${sessionName} scheduled from ${from} ${action}.`,
  }
}
