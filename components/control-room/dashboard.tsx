'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut, PlaneTakeoff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { postJson } from '@/lib/client-api'
import { createClient } from '@/lib/supabase/client'
import { ConflictMonitor } from './conflict-monitor'
import { DisruptionConsole } from './disruption-console'
import { HistoryPanel } from './history-panel'
import { PlanReview } from './plan-review'
import { ScenarioControls } from './scenario-controls'
import { StatusStrip } from './status-strip'
import { StudentView } from './student-view'
import { TimetableBoard } from './timetable-board'
import { useOverview } from './use-overview'

const ROLE_LABEL = { admin: 'Admin', coordinator: 'Coordinator', student: 'Student' } as const

export function Dashboard() {
  const router = useRouter()
  const { data, error, isLoading, mutate } = useOverview()
  const [tab, setTab] = useState('operations')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    if (error?.code === 'UNAUTHENTICATED') router.replace('/login')
  }, [error, router])

  async function signOut() {
    await postJson('/api/demo/session', undefined, 'DELETE')
    await createClient().auth.signOut()
    router.replace('/login')
  }

  const refresh = () => mutate()

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-sidebar/90 px-4 py-3 backdrop-blur md:px-6">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><PlaneTakeoff className="size-5" aria-hidden="true" /></span>
          <div className="leading-tight">
            <h1 className="text-base font-semibold tracking-tight text-foreground">ClassRescue</h1>
            <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">Flight control room</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {data && (
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm text-foreground">{data.actor.name}</p>
              <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                {ROLE_LABEL[data.actor.role]}{data.actor.kind === 'demo' ? ' · demo' : ''}{data.actor.classCode ? ` · ${data.actor.classCode}` : ''}
              </p>
            </div>
          )}
          <Button variant="outline" size="sm" onClick={signOut}><LogOut className="size-4" /> Sign out</Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[96rem] flex-1 flex-col gap-6 px-4 py-6 md:px-6">
        {isLoading && (
          <div className="flex flex-col gap-4" role="status" aria-label="Loading control room">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}

        {error && error.code !== 'UNAUTHENTICATED' && (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4">
            <p className="text-sm text-foreground">{error.message}</p>
            <Button size="sm" variant="outline" onClick={() => mutate()}>Retry</Button>
          </div>
        )}

        {data && data.actor.role === 'student' && <StudentView data={data} />}

        {data && data.actor.role !== 'student' && (
          <>
            <StatusStrip data={data} />
            <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-5">
              <TabsList aria-label="Control room sections">
                <TabsTrigger value="operations" className="px-4">Operations</TabsTrigger>
                <TabsTrigger value="timetable" className="px-4">Timetable</TabsTrigger>
                <TabsTrigger value="log" className="px-4">Log &amp; notices</TabsTrigger>
              </TabsList>

              <TabsContent value="operations" className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
                <div className="flex min-w-0 flex-col gap-6">
                  <DisruptionConsole data={data} refresh={refresh} onAnalyzed={setSelectedId} />
                  <PlanReview
                    data={data}
                    disruption={data.disruptions.find((d) => d.id === selectedId) ?? data.disruptions.find((d) => d.status === 'analyzed') ?? data.disruptions[0] ?? null}
                    refresh={refresh}
                  />
                </div>
                <aside className="flex flex-col gap-6">
                  <ConflictMonitor validation={data.validation} staff />
                  <ScenarioControls data={data} refresh={refresh} onRan={() => setSelectedId(null)} />
                </aside>
              </TabsContent>

              <TabsContent value="timetable">
                <TimetableBoard data={data} />
              </TabsContent>

              <TabsContent value="log">
                <HistoryPanel
                  data={data}
                  onReview={(id) => {
                    setSelectedId(id)
                    setTab('operations')
                  }}
                />
              </TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  )
}
