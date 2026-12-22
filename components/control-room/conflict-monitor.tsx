'use client'

import { useState } from 'react'
import { CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { postJson } from '@/lib/client-api'
import type { ValidationResult } from '@/lib/engine/types'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type TestId = 'teacher_clash' | 'room_clash' | 'lab_compat'
interface TestOutcome {
  test: TestId
  description: string
  persisted: boolean
  validation: ValidationResult
}

const TESTS: { id: TestId; label: string }[] = [
  { id: 'teacher_clash', label: 'Teacher double-booking' },
  { id: 'room_clash', label: 'Room double-booking' },
  { id: 'lab_compat', label: 'Lab in a classroom' },
]

export function CheckList({ validation, compact }: { validation: ValidationResult; compact?: boolean }) {
  return (
    <ul className={cn('flex flex-col', compact ? 'gap-1.5' : 'gap-2')}>
      {validation.checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2 text-sm">
          {c.passed ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Passed" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Failed" />}
          <span className="min-w-0">
            <span className="font-medium text-foreground">{c.label}</span>
            {!compact && <span className="block text-xs text-muted-foreground">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function ConflictList({ validation }: { validation: ValidationResult }) {
  if (validation.conflicts.length === 0) return null
  return (
    <ul className="flex flex-col gap-2">
      {validation.conflicts.map((c, i) => (
        <li key={i} className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <p className="font-medium text-destructive">{c.title}</p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{c.resource} · {c.period}</p>
          <p className="mt-1 text-xs text-foreground/90">{c.explanation}</p>
        </li>
      ))}
    </ul>
  )
}

export function ConflictMonitor({ validation, staff }: { validation: ValidationResult; staff: boolean }) {
  const [outcome, setOutcome] = useState<TestOutcome | null>(null)
  const [running, setRunning] = useState<TestId | null>(null)

  async function runTest(id: TestId) {
    setRunning(id)
    const res = await postJson<TestOutcome>('/api/validation/test', { test: id })
    setRunning(null)
    if (!res.ok) return toast.error(res.error.message)
    setOutcome(res.data)
  }

  return (
    <section aria-label="Conflict monitor" className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
          {validation.valid ? <ShieldCheck className="size-4 text-success" /> : <ShieldAlert className="size-4 text-destructive" />}
          Conflict monitor
        </h2>
        <span className={cn('font-mono text-xs font-semibold', validation.valid ? 'text-success' : 'text-destructive')}>{validation.valid ? 'ALL CLEAR' : 'ACTION NEEDED'}</span>
      </header>

      <CheckList validation={validation} />
      <ConflictList validation={validation} />

      {staff && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="text-xs text-muted-foreground">Prove the validator rejects bad timetables. These tests are hypothetical and never saved.</p>
          <div className="flex flex-wrap gap-2">
            {TESTS.map((t) => (
              <Button key={t.id} size="sm" variant="outline" disabled={running !== null} onClick={() => runTest(t.id)}>
                {running === t.id ? 'Testing…' : t.label}
              </Button>
            ))}
          </div>
          {outcome && (
            <div className="rounded-lg border border-border bg-background/60 p-3" aria-live="polite">
              <p className="text-sm text-foreground">{outcome.description}</p>
              <p className={cn('mt-1 font-mono text-xs font-semibold', outcome.validation.valid ? 'text-destructive' : 'text-success')}>
                {outcome.validation.valid ? 'NOT REJECTED — validator gap' : `REJECTED (${outcome.validation.conflicts.length} conflict${outcome.validation.conflicts.length === 1 ? '' : 's'}) · nothing saved`}
              </p>
              {outcome.validation.conflicts.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
                  {outcome.validation.conflicts.slice(0, 3).map((c, i) => (
                    <li key={i}>
                      <span className="font-medium text-foreground">{c.title}:</span> {c.explanation}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
