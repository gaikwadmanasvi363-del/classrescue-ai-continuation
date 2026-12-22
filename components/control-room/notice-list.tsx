import { makeLookup, timeAgo } from '@/lib/format'
import type { Overview } from '@/lib/overview-types'
import { cn } from '@/lib/utils'

export function NoticeList({ data }: { data: Overview }) {
  const lookup = makeLookup(data.state)
  if (data.notices.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No notices yet. Approved recoveries publish notices here.</p>
  return (
    <ul className="flex flex-col gap-3">
      {data.notices.map((n) => (
        <li key={n.id} className={cn('rounded-lg border border-border bg-background/60 p-3', n.status === 'withdrawn' && 'opacity-50')}>
          <div className="mb-1 flex items-center justify-between gap-2 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
            <span>{lookup.classCode(n.class_id)}{n.status === 'withdrawn' ? ' · withdrawn' : ''}</span>
            <span>{timeAgo(n.created_at)}</span>
          </div>
          <p className="text-sm whitespace-pre-line text-foreground">{n.body}</p>
        </li>
      ))}
    </ul>
  )
}
