export type RoomType = 'classroom' | 'laboratory'
export type SessionType = 'lecture' | 'lab'
export type ResourceType = 'teacher' | 'room'

export interface Teacher {
  id: string
  code: string
  name: string
  honorific: string
}

export interface Room {
  id: string
  code: string
  name: string
  room_type: RoomType
}

export interface ClassGroup {
  id: string
  code: string
  name: string
}

export interface TimetableEntry {
  id: string
  session_code: string
  class_id: string
  subject: string
  session_type: SessionType
  teacher_id: string
  room_id: string
  start_hour: number
  end_hour: number
  status: 'active' | 'superseded' | 'reverted'
  origin: 'original' | 'recovery'
  parent_entry_id: string | null
  recovery_plan_id: string | null
  version: number
  created_at?: string
  updated_at?: string
}

export interface AvailabilityRecord {
  id?: string
  resource_type: ResourceType
  teacher_id: string | null
  room_id: string | null
  start_hour: number
  end_hour: number
  kind: 'free' | 'unavailable'
  source: 'seed' | 'disruption' | 'pending'
  disruption_id?: string | null
}

export interface Catalog {
  teachers: Teacher[]
  rooms: Room[]
  classes: ClassGroup[]
}

export interface ScheduleState extends Catalog {
  entries: TimetableEntry[]
  availability: AvailabilityRecord[]
}

export type DisruptionCategory =
  | 'teacher_absence'
  | 'lab_equipment_failure'
  | 'room_unavailable'

export interface ParsedDisruption {
  ok: true
  resourceType: ResourceType
  teacherId: string | null
  roomId: string | null
  resourceLabel: string
  category: DisruptionCategory
  categoryLabel: string
  startHour: number
  endHour: number
  timeLabel: string
  evidence: string[]
}

export interface ParseFailure {
  ok: false
  reason: 'unknown_resource' | 'multiple_resources' | 'ambiguous_time' | 'unknown_category' | 'empty'
  message: string
  suggestions: string[]
}

export type ParseResult = ParsedDisruption | ParseFailure

export interface CandidateVerdict {
  id: string
  label: string
  accepted: boolean
  reason: string
}

export interface SessionChange {
  sourceEntryId: string
  sessionCode: string
  classId: string
  subject: string
  sessionType: SessionType
  original: { teacherId: string; roomId: string; startHour: number; endHour: number }
  proposed: { teacherId: string; roomId: string; startHour: number; endHour: number }
  changeKinds: ('teacher' | 'room' | 'time')[]
  reason: string
}

export interface ChangeExplanation {
  sessionCode: string
  affectedBecause: string
  teacherDecision: string
  roomDecision: string
  timeDecision: string
  teachersConsidered: CandidateVerdict[]
  roomsConsidered: CandidateVerdict[]
}

export interface ScoreFactor {
  factor: string
  detail: string
  points: number
}

export interface ValidationCheck {
  id: 'teacher' | 'class' | 'room' | 'lab' | 'availability' | 'preservation'
  label: string
  passed: boolean
  detail: string
}

export interface Conflict {
  type: 'teacher' | 'class' | 'room' | 'lab' | 'availability' | 'preservation'
  title: string
  resource: string
  period: string
  sessions: string[]
  explanation: string
}

export interface ValidationResult {
  valid: boolean
  checks: ValidationCheck[]
  conflicts: Conflict[]
}

export interface NoticeDraft {
  class_id: string
  class_code: string
  body: string
}

export interface RecoveryPlan {
  rank: number
  label: string
  score: number
  scoreBreakdown: ScoreFactor[]
  changes: SessionChange[]
  explanation: ChangeExplanation[]
  validation: ValidationResult
  noticeDrafts: NoticeDraft[]
  proposedEntries: TimetableEntry[]
}

export interface AnalysisResult {
  affected: TimetableEntry[]
  unaffectedReasons: { sessionCode: string; reason: string }[]
  plans: RecoveryPlan[]
  failureReason: string | null
}
