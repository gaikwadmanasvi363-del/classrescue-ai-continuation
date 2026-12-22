'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, FileText, Undo2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { ChangeRow, DisruptionRow, PlanRow } from '@/lib/data'
import type { CandidateVerdict } from '@/lib/engine/types'
import { makeLookup, range, type Lookup } from '@/lib/format'
import type { Overview } from '@/lib/overview-types'
import { cn } from '@/lib/utils'
import { act } from './use-overview'
import { CheckList } from './conflict-monitor'

const STATUS_STYLE: Record<DisruptionRow['status'], { label: string; className: string }> = {
  analyzed: { label: 'AWAITING DECISION', className: 'border-primary/50 text-primary' },
  no_solution: { label: 'NO VALID PLAN', className: 'border-destructive/50 text-destructive' },
  resolved: { label: 'RESOLVED', className: 'border-success/50 text-success' },
  rejected: { label: 'REJECTED', className: 'border-border text-muted-foreground' },
  reverted: { label: 'REVERTED', className: 'border-border text-muted-foreground' },
}

function Diff({ label, from, to }: { label: string; from: string; to: string }) {
  const changed = from !== to
  return (
    <div className="flex flex-col gap-0.5">
      <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{label}</span>
      {changed ? (
        <span className="flex flex-wrap items-center gap-1 text-sm">
          <span className="text-muted-foreground line-through decoration-destructive/60">{from}</span>
          <ArrowRight className="size-3 text-primary" aria-label="changed to" />
          <span className="font-medium text-primary">{to}</span>
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">{to} · unchanged</span>
      )}
    </div>
  )
}

function Verdicts({ title, items }: { title: string; items: CandidateVerdict[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <p className="mb-1 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{title}</p>
      <ul className="flex flex-col gap-1">
        {items.map((v) => (
          <li key={v.id} className="flex items-start gap-1.5 text-xs">
            {v.accepted ? <Check className="mt-0.5 size-3 shrink-0 text-success" aria-label="Accepted" /> : <X className="mt-0.5 size-3 shrink-0 text-destructive" aria-label="Rejected" />}
            <span className="text-muted-foreground">
              <span className="font-medium text-foreground">{v.label}</span> — {v.reason}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ChangeBlock({ change, plan, lookup }: { change: ChangeRow; plan: PlanRow; lookup: Lookup }) {
  const explanation = plan.explanation.find((e) => e.sessionCode === change.session_code)
  const entryClass = lookupClassForChange(plan, change)
  return (
    <li className="rounded-lg border border-border bg-background/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">
          {entryClass && <span className="mr-2 rounded-sm bg-secondary px-1.5 py-0.5 font-mono text-xs">{entryClass}</span>}
          {change.session_code}
        </p>
        <div className="flex gap-1">
          {change.change_kinds.map((k) => (
            <Badge key={k} variant="outline" className="font-mono text-[10px] uppercase">{k}</Badge>
          ))}
        </div>
      </div>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        <Diff label="Faculty" from={lookup.teacherFull(change.original_teacher_id)} to={lookup.teacherFull(change.new_teacher_id)} />
        <Diff label="Room" from={lookup.room(change.original_room_id)} to={lookup.room(change.new_room_id)} />
        <Diff label="Period" from={range(change.original_start_hour, change.original_end_hour)} to={range(change.new_start_hour, change.new_end_hour)} />
      </div>
      {explanation && (
        <details className="group mt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <ChevronDown className="size-3 transition-transform group-open:rotate-180" />
            Why this assignment
          </summary>
          <div className="mt-2 flex flex-col gap-3 border-l border-border pl-3 text-xs text-muted-foreground">
            <p>{explanation.affectedBecause}</p>
            <p><span className="text-foreground">Faculty:</span> {explanation.teacherDecision}</p>
            <p><span className="text-foreground">Room:</span> {explanation.roomDecision}</p>
            <p><span className="text-foreground">Period:</span> {explanation.timeDecision}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <Verdicts title="Faculty considered" items={explanation.teachersConsidered} />
              <Verdicts title="Rooms considered" items={explanation.roomsConsidered} />
            </div>
          </div>
        </details>
      )}
    </li>
  )
}

function lookupClassForChange(plan: PlanRow, change: ChangeRow) {
  const draft = plan.notice_drafts.find((n) => n.body.includes(change.session_code))
  return draft?.class_code ?? change.session_code.split('-').slice(0, 1)[0]?.replace('SY', 'SY-')
}

function PlanCard({ plan, disruption, lookup, canDecide, refresh }: { plan: PlanRow; disruption: DisruptionRow; lookup: Lookup; canDecide: boolean; refresh: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const applied = plan.status === 'applied'
  const open = disruption.status === 'analyzed' && plan.status === 'proposed'
  const best = plan.rank === 1

  async function approve() {
    setPending(true)
    await act(`/api/plans/${plan.id}/apply`, undefined, refresh, 'Recovery approved. Timetable updated and notices published.')
    setPending(false)
    setConfirming(false)
  }

  return (
    <article
      aria-label={`Recovery option ${plan.rank}`}
      className={cn('flex flex-col gap-4 rounded-xl border bg-card p-4', applied ? 'border-success/60' : best && open ? 'border-primary/60' : 'border-border', plan.status === 'discarded' && 'opacity-60')}
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Option {plan.rank}</span>
            {best && <Badge>Recommended</Badge>}
            {applied && <Badge variant="secondary" className="text-success">Applied</Badge>}
            {plan.status === 'discarded' && <Badge variant="outline">Not chosen</Badge>}
            {plan.status === 'reverted' && <Badge variant="outline">Reverted</Badge>}
            {plan.status === 'rejected' && <Badge variant="outline">Rejected</Badge>}
          </div>
          <p className="text-pretty text-sm text-foreground">{plan.label}</p>
        </div>
        <div className="flex w-28 shrink-0 flex-col items-end gap-1">
          <span className="font-mono text-3xl leading-none font-semibold text-foreground">{Math.round(plan.score)}<span className="text-sm text-muted-foreground">/100</span></span>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(plan.score)} aria-valuemin={0} aria-valuemax={100} aria-label="Recovery score">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, plan.score))}%` }} />
          </div>
        </div>
      </header>

      <ul className="flex flex-col gap-2">
        {plan.changes.map((c) => (
          <ChangeBlock key={c.id} change={c} plan={plan} lookup={lookup} />
        ))}
      </ul>

      <div className="grid gap-4 md:grid-cols-2">
        <details className="group rounded-lg border border-border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Score breakdown
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <ul className="mt-3 flex flex-col gap-2">
            {plan.score_breakdown.map((f, i) => (
              <li key={i} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-muted-foreground"><span className="text-foreground">{f.factor}</span> — {f.detail}</span>
                <span className={cn('shrink-0 font-mono', f.points < 0 ? 'text-destructive' : 'text-foreground')}>{f.points > 0 ? `+${f.points}` : f.points}</span>
              </li>
            ))}
          </ul>
        </details>
        <details className="group rounded-lg border border-border p-3" open={open && best}>
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            Validation: {plan.validation.valid ? 'all rules pass' : 'failed'}
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3">
            <CheckList validation={plan.validation} compact />
          </div>
        </details>
      </div>

      {plan.notice_drafts.length > 0 && (
        <details className="group rounded-lg border border-border p-3">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <span className="flex items-center gap-1.5"><FileText className="size-3.5" /> Student notice draft ({plan.notice_drafts.length})</span>
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {plan.notice_drafts.map((n) => (
              <div key={n.class_id} className="rounded-md bg-background/60 p-3">
                <p className="mb-1 font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">{n.class_code}</p>
                <p className="text-sm whitespace-pre-line text-foreground">{n.body}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {open && canDecide && (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {confirming ? (
            <>
              <span className="mr-auto text-xs text-muted-foreground">This updates the live timetable and publishes notices.</span>
              <Button variant="outline" size="sm" disabled={pending} onClick={() => setConfirming(false)}>Cancel</Button>
              <Button size="sm" disabled={pending || !plan.validation.valid} onClick={approve}>{pending ? 'Applying…' : 'Confirm approval'}</Button>
            </>
          ) : (
            <Button size="sm" disabled={!plan.validation.valid} onClick={() => setConfirming(true)}>
              <Check className="size-4" /> Approve option {plan.rank}
            </Button>
          )}
        </footer>
      )}
    </article>
  )
}

export function PlanReview({ data, disruption, refresh }: { data: Overview; disruption: DisruptionRow | null; refresh: () => Promise<unknown> }) {
  const lookup = useMemo(() => makeLookup(data.state), [data.state])
  const [rejecting, setRejecting] = useState(false)
  const canDecide = data.actor.role !== 'student'

  if (!disruption) {
    return (
      <section aria-label="Recovery plans" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
        <p className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Standing by</p>
        <p className="max-w-md text-pretty text-sm text-muted-foreground">No disruption selected. Report one above or run a demo scenario, and ranked recovery options will appear here for your approval.</p>
      </section>
    )
  }

  const plans = data.plans.filter((p) => p.disruption_id === disruption.id).sort((a, b) => a.rank - b.rank)
  const status = STATUS_STYLE[disruption.status]
  const affected = disruption.affected_entry_ids.length
  const unaffected = disruption.analysis.unaffectedReasons ?? []

  async function reject() {
    setRejecting(true)
    await act(`/api/disruptions/${disruption!.id}/reject`, undefined, refresh, 'Disruption rejected. The timetable was not changed.')
    setRejecting(false)
  }

  return (
    <section aria-label="Recovery plans" className="flex flex-col gap-4">
      <header className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Disruption analysis</p>
            <p className="mt-1 text-pretty text-lg font-medium text-foreground">{disruption.raw_message}</p>
          </div>
          <span className={cn('rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider', status.className)}>{status.label}</span>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <div><dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Category</dt><dd className="text-foreground">{disruption.analysis.categoryLabel ?? '—'}</dd></div>
          <div><dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Resource</dt><dd className="text-foreground">{disruption.analysis.resourceLabel ?? '—'}</dd></div>
          <div><dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Window</dt><dd className="text-foreground">{disruption.analysis.timeLabel ?? (disruption.start_hour != null && disruption.end_hour != null ? range(disruption.start_hour, disruption.end_hour) : '—')}</dd></div>
          <div><dt className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">Sessions hit</dt><dd className="font-mono text-foreground">{affected}</dd></div>
        </dl>
        {unaffected.length > 0 && (
          <details className="group text-xs text-muted-foreground">
            <summary className="flex cursor-pointer list-none items-center gap-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <ChevronDown className="size-3 transition-transform group-open:rotate-180" /> Sessions checked and left alone ({unaffected.length})
            </summary>
            <ul className="mt-2 flex flex-col gap-1 border-l border-border pl-3">
              {unaffected.map((u) => (
                <li key={u.sessionCode}><span className="text-foreground">{u.sessionCode}</span> — {u.reason}</li>
              ))}
            </ul>
          </details>
        )}
        {disruption.status === 'no_solution' && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground">
            {disruption.analysis.failureReason ?? 'No conflict-free reassignment exists for the affected sessions.'}
          </p>
        )}
        {canDecide && (disruption.status === 'analyzed' || disruption.status === 'no_solution') && (
          <div className="flex justify-end">
            <Button variant="outline" size="sm" disabled={rejecting} onClick={reject}>
              <X className="size-4" /> {rejecting ? 'Rejecting…' : 'Reject disruption'}
            </Button>
          </div>
        )}
      </header>

      {plans.map((p) => (
        <PlanCard key={p.id} plan={p} disruption={disruption} lookup={lookup} canDecide={canDecide} refresh={refresh} />
      ))}
    </section>
  )
}

export function UndoButton({ data, refresh }: { data: Overview; refresh: () => Promise<unknown> }) {
  const [pending, setPending] = useState(false)
  const latest = data.plans.filter((p) => p.status === 'applied').sort((a, b) => (b.applied_at ?? '').localeCompare(a.applied_at ?? ''))[0]
  if (!latest) return null
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true)
        await act('/api/recovery/undo', undefined, refresh, 'Latest recovery undone. Original timetable restored.')
        setPending(false)
      }}
    >
      <Undo2 className="size-4" /> {pending ? 'Undoing…' : 'Undo latest recovery'}
    </Button>
  )
}
