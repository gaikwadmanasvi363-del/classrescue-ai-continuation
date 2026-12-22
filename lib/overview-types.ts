import type { DisruptionRow, NoticeRow, PlanRow } from '@/lib/data'
import type { ScheduleState, ValidationResult } from '@/lib/engine/types'

export interface OverviewActor {
  role: 'admin' | 'coordinator' | 'student'
  name: string
  classCode: string | null
  kind: 'user' | 'demo'
}

export interface Overview {
  actor: OverviewActor
  state: ScheduleState
  validation: ValidationResult
  disruptions: DisruptionRow[]
  plans: PlanRow[]
  notices: NoticeRow[]
  demoMessages: { teacher: string; lab: string }
}
