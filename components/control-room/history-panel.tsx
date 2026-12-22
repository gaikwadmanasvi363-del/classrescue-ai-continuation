'use client'

import { Button } from '@/components/ui/button'
import { makeLookup, timeAgo } from '@/lib/format'
import type { Overview } from '@/lib/overview-types'
import { cn } from '@/lib/utils'
import { NoticeList } from './notice-list'

const STATUS: Record<string, string> = {
  analyzed: 'text-primary',
  no_solution: 'text-destructive',
  resolved: 'text-success',
  rejected: 'text-muted-foreground',
  reverted: 'text-muted-foreground',
}

export function HistoryPanel({ data, onReview }: { data: Overview; onReview: (id: string) => void }) {
  const lookup = makeLookup(data.state)
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section aria-label="Disruption log" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Disruption log</h2>
        {data.disruptions.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No disruptions recorded yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.disruptions.map((d) => {
              const applied = data.plans.find((p) => p.disruption_id === d.id && p.status === 'applied')
              return (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{d.raw_message}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {d.teacher_id ? lookup.teacherFull(d.teacher_id) : d.room_id ? lookup.room(d.room_id) : '—'} · {timeAgo(d.created_at)} ·{' '}
                      <span className={cn('uppercase', STATUS[d.status])}>{d.status.replace('_', ' ')}</span>
                      {applied ? ` · option ${applied.rank} applied` : ''}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => onReview(d.id)}>Review</Button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <section aria-label="Published notices" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Published notices</h2>
        <NoticeList data={data} />
      </section>
    </div>
  )
}
