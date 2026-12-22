import type { Overview } from '@/lib/overview-types'
import { NoticeList } from './notice-list'
import { TimetableBoard } from './timetable-board'

export function StudentView({ data }: { data: Overview }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <TimetableBoard data={data} lockedClass={data.actor.classCode} />
      <section aria-label="Notices" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Notices for {data.actor.classCode ?? 'your class'}</h2>
        <NoticeList data={data} />
      </section>
    </div>
  )
}
