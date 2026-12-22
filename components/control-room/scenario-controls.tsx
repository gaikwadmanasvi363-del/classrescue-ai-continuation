'use client'

import { useState } from 'react'
import { FlaskConical, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Overview } from '@/lib/overview-types'
import { act, } from './use-overview'
import { UndoButton } from './plan-review'

type Scenario = 'teacher' | 'lab' | 'sequential'

interface DemoResult {
  steps: { message: string; plans?: number; appliedPlanId?: string; label?: string; valid?: boolean }[]
  validation?: { valid: boolean }
}

export function ScenarioControls({ data, refresh, onRan }: { data: Overview; refresh: () => Promise<unknown>; onRan: () => void }) {
  const [running, setRunning] = useState<string | null>(null)
  const [result, setResult] = useState<DemoResult | null>(null)

  async function run(scenario: Scenario) {
    setRunning(scenario)
    setResult(null)
    const res = await act<DemoResult>('/api/demo/run', { scenario }, refresh, scenario === 'sequential' ? 'Sequential scenario complete: both disruptions applied.' : 'Scenario loaded. Review the recovery options.')
    setRunning(null)
    if (res) {
      setResult(res)
      onRan()
    }
  }

  async function reset() {
    setRunning('reset')
    setResult(null)
    await act('/api/demo/reset', undefined, refresh, 'Demo reset. Original timetable restored.')
    setRunning(null)
  }

  return (
    <section aria-label="Scenario controls" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
        <FlaskConical className="size-4 text-primary" /> Scenario runner
      </h2>
      <p className="text-xs text-muted-foreground">Each run resets to the original timetable, then drives the real analysis engine and database.</p>
      <div className="flex flex-col gap-2">
        <Button variant="outline" size="sm" className="justify-start" disabled={running !== null} onClick={() => run('teacher')}>
          {running === 'teacher' ? 'Running…' : 'Teacher leave — Patil after 11'}
        </Button>
        <Button variant="outline" size="sm" className="justify-start" disabled={running !== null} onClick={() => run('lab')}>
          {running === 'lab' ? 'Running…' : 'Lab failure — Lab 2 PCs down'}
        </Button>
        <Button size="sm" className="justify-start" disabled={running !== null} onClick={() => run('sequential')}>
          {running === 'sequential' ? 'Running both…' : 'Sequential: leave, then lab failure'}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <UndoButton data={data} refresh={refresh} />
        <Button variant="ghost" size="sm" disabled={running !== null} onClick={reset}>
          <RotateCcw className="size-4" /> {running === 'reset' ? 'Resetting…' : 'Reset demo'}
        </Button>
      </div>
      {result && (
        <ol className="flex flex-col gap-2 rounded-lg border border-border bg-background/60 p-3 text-xs" aria-live="polite">
          {result.steps.map((s, i) => (
            <li key={i} className="flex flex-col gap-0.5">
              <span className="font-mono text-muted-foreground">STEP {i + 1} · {s.message}</span>
              {s.label && <span className="text-foreground">{s.appliedPlanId ? 'Applied: ' : ''}{s.label}</span>}
            </li>
          ))}
          {result.validation && (
            <li className={result.validation.valid ? 'font-mono font-semibold text-success' : 'font-mono font-semibold text-destructive'}>
              FINAL TIMETABLE: {result.validation.valid ? 'ALL RULES PASS' : 'CONFLICTS FOUND'}
            </li>
          )}
        </ol>
      )}
    </section>
  )
}
