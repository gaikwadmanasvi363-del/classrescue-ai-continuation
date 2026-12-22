import { cn } from '@/lib/utils'
import type { Overview } from '@/lib/overview-types'

function Readout({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: 'ok' | 'alert' | 'idle' }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-border px-4 py-3 md:border-l first:md:border-l-0">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'size-2 rounded-full',
            tone === 'ok' && 'bg-success',
            tone === 'alert' && 'bg-destructive animate-pulse-ring',
            (!tone || tone === 'idle') && 'bg-muted-foreground/50',
          )}
        />
        <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">{label}</span>
      </div>
      <span className="font-mono text-2xl leading-none font-semibold tracking-tight text-foreground">{value}</span>
      <span className="truncate text-xs text-muted-foreground">{hint}</span>
    </div>
  )
}

export function StatusStrip({ data }: { data: Overview }) {
  const active = data.state.entries.filter((e) => e.status === 'active').length
  const expected = new Set(data.state.entries.filter((e) => e.origin === 'original').map((e) => e.session_code)).size
  const open = data.disruptions.filter((d) => d.status === 'analyzed').length
  const applied = data.plans.filter((p) => p.status === 'applied').length
  const nominal = data.validation.valid
  const conflictCount = data.validation.conflicts.length

  return (
    <section aria-label="Operations status" className="grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-card md:grid-cols-4 md:divide-y-0">
      <Readout
        label="Timetable"
        value={nominal ? 'NOMINAL' : `${conflictCount} CONFLICT${conflictCount === 1 ? '' : 'S'}`}
        hint={nominal ? 'All six hard rules pass' : 'Open the conflict monitor'}
        tone={nominal ? 'ok' : 'alert'}
      />
      <Readout label="Sessions live" value={`${active}/${expected}`} hint="Active assignments vs. academic sessions" tone={active === expected ? 'ok' : 'alert'} />
      <Readout label="Open disruptions" value={String(open)} hint={open ? 'Awaiting coordinator decision' : 'Nothing pending'} tone={open ? 'alert' : 'idle'} />
      <Readout label="Recoveries applied" value={String(applied)} hint="Approved and published" tone={applied ? 'ok' : 'idle'} />
    </section>
  )
}
