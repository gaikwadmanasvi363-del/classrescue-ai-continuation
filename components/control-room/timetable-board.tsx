'use client'

import { useMemo, useState } from 'react'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DAY_END, DAY_START, meridiemHour } from '@/lib/engine/time'
import type { TimetableEntry } from '@/lib/engine/types'
import { makeLookup } from '@/lib/format'
import type { Overview } from '@/lib/overview-types'
import { cn } from '@/lib/utils'

type View = 'class' | 'teacher' | 'room'

const HOURS = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i)

const STRIPES = {
  backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in oklch, var(--destructive) 40%, transparent) 5px 6px)',
}

export function TimetableBoard({ data, lockedClass }: { data: Overview; lockedClass?: string | null }) {
  const [view, setView] = useState<View>('class')
  const lookup = useMemo(() => makeLookup(data.state), [data.state])
  const active = useMemo(() => data.state.entries.filter((e) => e.status === 'active'), [data.state.entries])

  const rows = useMemo(() => {
    if (view === 'class') {
      const classes = lockedClass ? data.state.classes.filter((c) => c.code === lockedClass) : data.state.classes
      return classes.map((c) => ({ id: c.id, label: c.code, sub: '', match: (e: TimetableEntry) => e.class_id === c.id, kind: 'class' as const }))
    }
    if (view === 'teacher') {
      return data.state.teachers.map((t) => ({ id: t.id, label: t.name, sub: t.honorific, match: (e: TimetableEntry) => e.teacher_id === t.id, kind: 'teacher' as const }))
    }
    return data.state.rooms.map((r) => ({ id: r.id, label: r.name, sub: r.room_type === 'laboratory' ? 'Lab' : 'Classroom', match: (e: TimetableEntry) => e.room_id === r.id, kind: 'room' as const }))
  }, [view, data.state, lockedClass])

  const gridCols = { gridTemplateColumns: `repeat(${HOURS.length}, minmax(0, 1fr))` }

  return (
    <section aria-label="Timetable board" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList aria-label="Timetable view">
            <TabsTrigger value="class" className="px-3">By class</TabsTrigger>
            {!lockedClass && <TabsTrigger value="teacher" className="px-3">By teacher</TabsTrigger>}
            {!lockedClass && <TabsTrigger value="room" className="px-3">By room</TabsTrigger>}
          </TabsList>
        </Tabs>
        <ul className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground" aria-label="Legend">
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-border bg-secondary" />Original</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-primary bg-primary/20" />Revised by recovery</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm border border-destructive/60" style={STRIPES} />Unavailable</li>
          <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-muted/60" />Outside shift</li>
        </ul>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div className="min-w-[860px]">
          <div className="flex border-b border-border bg-sidebar/60">
            <div className="w-32 shrink-0 px-3 py-2 font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
              {view === 'class' ? 'Class' : view === 'teacher' ? 'Faculty' : 'Room'}
            </div>
            <div className="grid flex-1" style={gridCols}>
              {HOURS.map((h) => (
                <div key={h} className="border-l border-border px-2 py-2 font-mono text-[11px] text-muted-foreground">{meridiemHour(h)}</div>
              ))}
            </div>
          </div>

          {rows.map((row) => {
            const entries = active.filter(row.match)
            const resourceAvail = data.state.availability.filter((a) => (row.kind === 'teacher' ? a.teacher_id === row.id : row.kind === 'room' ? a.room_id === row.id : false))
            const free = resourceAvail.filter((a) => a.kind === 'free')
            const blocked = resourceAvail.filter((a) => a.kind === 'unavailable')
            return (
              <div key={row.id} className="flex border-b border-border last:border-b-0">
                <div className="flex w-32 shrink-0 flex-col justify-center px-3 py-2">
                  <span className="text-sm font-medium text-foreground">{row.label}</span>
                  {row.sub && <span className="text-xs text-muted-foreground">{row.sub}</span>}
                </div>
                <div className="relative grid min-h-[4.5rem] flex-1 py-1" style={gridCols}>
                  {HOURS.map((h) => {
                    const outside = free.length > 0 && !free.some((f) => f.start_hour <= h && f.end_hour >= h + 1)
                    return <div key={h} aria-hidden="true" className={cn('border-l border-border', outside && 'bg-muted/60')} style={{ gridColumn: h - DAY_START + 1, gridRow: 1 }} />
                  })}
                  {blocked.map((b, i) => (
                    <div
                      key={`b${i}`}
                      role="img"
                      aria-label={`Unavailable ${meridiemHour(b.start_hour)} to ${meridiemHour(b.end_hour)}`}
                      className="m-0.5 rounded-md border border-destructive/50"
                      style={{ ...STRIPES, gridColumn: `${Math.max(b.start_hour, DAY_START) - DAY_START + 1} / span ${Math.min(b.end_hour, DAY_END) - Math.max(b.start_hour, DAY_START)}`, gridRow: 1 }}
                    />
                  ))}
                  {entries.map((e) => {
                    const revised = e.origin === 'recovery'
                    const secondary =
                      view === 'class' ? `${lookup.teacher(e.teacher_id)} · ${lookup.room(e.room_id)}` : view === 'teacher' ? `${lookup.classCode(e.class_id)} · ${lookup.room(e.room_id)}` : `${lookup.classCode(e.class_id)} · ${lookup.teacher(e.teacher_id)}`
                    return (
                      <div
                        key={e.id}
                        title={`${e.subject} — ${lookup.classCode(e.class_id)}, ${lookup.teacherFull(e.teacher_id)}, ${lookup.room(e.room_id)}, ${meridiemHour(e.start_hour)}–${meridiemHour(e.end_hour)}`}
                        className={cn(
                          'z-10 m-0.5 flex min-w-0 flex-col justify-between rounded-md border px-2 py-1.5 text-xs',
                          revised ? 'border-primary bg-primary/15' : 'border-border bg-secondary',
                        )}
                        style={{ gridColumn: `${e.start_hour - DAY_START + 1} / span ${e.end_hour - e.start_hour}`, gridRow: 1 }}
                      >
                        <span className="flex items-center justify-between gap-1">
                          <span className="truncate font-medium text-foreground">{e.subject}</span>
                          {revised && <span className="shrink-0 rounded-sm bg-primary px-1 font-mono text-[10px] font-semibold text-primary-foreground">v{e.version}</span>}
                        </span>
                        <span className="truncate font-mono text-[11px] text-muted-foreground">{secondary}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
