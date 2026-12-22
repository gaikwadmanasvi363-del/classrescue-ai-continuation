'use client'

import { useState } from 'react'
import { Radio, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { postJson } from '@/lib/client-api'
import type { Conflict } from '@/lib/engine/types'
import type { Overview } from '@/lib/overview-types'

interface Issue {
  message: string
  suggestions: string[]
  conflicts: Conflict[]
}

const EXAMPLES = ['Patil sir is on leave after 11.', 'Lab 2 PCs are down today.', 'Room 301 is unavailable from 10 to 11.']

export function DisruptionConsole({ data, refresh, onAnalyzed }: { data: Overview; refresh: () => Promise<unknown>; onAnalyzed: (id: string) => void }) {
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [issue, setIssue] = useState<Issue | null>(null)

  async function submit(text: string) {
    const trimmed = text.trim()
    if (!trimmed || pending) return
    setPending(true)
    setIssue(null)
    const res = await postJson<{ disruptionId: string; plans: number; failureReason: string | null }>('/api/disruptions/analyze', { message: trimmed })
    setPending(false)
    if (!res.ok) {
      const details = (res.error.details ?? {}) as { suggestions?: string[]; conflicts?: Conflict[] }
      setIssue({ message: res.error.message, suggestions: details.suggestions ?? [], conflicts: details.conflicts ?? [] })
      return
    }
    setMessage('')
    onAnalyzed(res.data.disruptionId)
    await refresh()
    if (res.data.plans === 0) toast.warning('No valid recovery plan exists for this disruption.')
    else toast.success(`${res.data.plans} validated recovery plan${res.data.plans === 1 ? '' : 's'} ready for review.`)
  }

  const presets = [data.demoMessages.teacher, data.demoMessages.lab, EXAMPLES[2]]

  return (
    <section aria-label="Report a disruption" className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <header className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">
          <Radio className="size-4 text-primary" /> Incoming disruption
        </h2>
        <span className="text-xs text-muted-foreground">Plain language, one resource at a time</span>
      </header>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit(message)
        }}
      >
        <label htmlFor="disruption-message" className="sr-only">Disruption message</label>
        <Textarea
          id="disruption-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              submit(message)
            }
          }}
          rows={2}
          maxLength={500}
          placeholder="e.g. Patil sir is on leave after 11."
          className="resize-none font-mono text-sm"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Example messages">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setMessage(p)}
                className="rounded-full border border-border bg-secondary px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {p}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={pending || message.trim().length < 3}>
            <Send className="size-4" />
            {pending ? 'Analysing…' : 'Analyse disruption'}
          </Button>
        </div>
      </form>

      {issue && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          <p className="text-foreground">{issue.message}</p>
          {issue.conflicts.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
              {issue.conflicts.map((c, i) => (
                <li key={i}>{c.title}: {c.explanation}</li>
              ))}
            </ul>
          )}
          {issue.suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {issue.suggestions.map((s) => (
                <button key={s} type="button" onClick={() => setMessage(s)} className="rounded-full border border-border bg-background px-3 py-1 text-xs text-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
