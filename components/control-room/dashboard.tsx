
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  LogOut,
  PlaneTakeoff,
  Activity,
  LayoutDashboard,
  CalendarDays,
  History,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  Clock3,
  Menu,
  X,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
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

const ROLE_LABEL = {
  admin: 'Administrator',
  coordinator: 'Coordinator',
  student: 'Student',
} as const

export function Dashboard() {
  const router = useRouter()

  const { data, error, isLoading, mutate } = useOverview()

  const [tab, setTab] = useState('operations')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mobileMenu, setMobileMenu] = useState(false)

  useEffect(() => {
    if (error?.code === 'UNAUTHENTICATED') {
      router.replace('/login')
    }
  }, [error, router])

  async function signOut() {
    await postJson('/api/demo/session', undefined, 'DELETE')
    await createClient().auth.signOut()
    router.replace('/login')
  }

  const refresh = () => mutate()

  const navigation = [
    { id: 'operations', label: 'Overview', icon: LayoutDashboard },
    { id: 'timetable', label: 'Timetable', icon: CalendarDays },
    { id: 'log', label: 'Activity Log', icon: History },
  ]

  const glassCard =
    'rounded-2xl border border-white/15 bg-slate-950/65 p-4 shadow-xl backdrop-blur-xl md:p-6'

  return (
    <div
      className="relative min-h-screen bg-cover bg-center bg-fixed text-white"
      style={{
        backgroundImage: `
          linear-gradient(
            rgba(5, 12, 25, 0.72),
            rgba(5, 12, 25, 0.88)
          ),
          url('/college-building.jpg')
        `,
      }}
    >
      {/* HEADER */}

      <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/75 backdrop-blur-2xl">

        <div className="flex h-[76px] items-center justify-between px-4 md:px-8">

          <div className="flex items-center gap-3">

            <div className="flex size-11 items-center justify-center rounded-xl bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/30">
              <PlaneTakeoff size={23} />
            </div>

            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                ClassRescue<span className="text-cyan-400">.</span>
              </h1>

              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200/70">
                Intelligent Timetable Recovery
              </p>
            </div>

          </div>

          <div className="hidden items-center gap-4 md:flex">

            <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-2">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
              <span className="text-xs font-semibold text-emerald-300">
                System Online
              </span>
            </div>

            {data && (
              <div className="text-right">
                <p className="text-sm font-bold text-white">
                  {data.actor.name}
                </p>

                <p className="text-xs text-slate-400">
                  {ROLE_LABEL[data.actor.role]}
                  {data.actor.kind === 'demo' ? ' · Demo' : ''}
                </p>
              </div>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={signOut}
              className="border-white/15 bg-white/5 text-white hover:bg-red-500/20 hover:text-red-200"
            >
              <LogOut size={15} />
              Sign out
            </Button>
            <Link
  href="/timetable"
  className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-600"
>
  View Timetable
</Link>

          </div>

          <button
            className="rounded-lg border border-white/15 bg-white/5 p-2 md:hidden"
            onClick={() => setMobileMenu(!mobileMenu)}
            aria-label="Toggle navigation"
          >
            {mobileMenu ? <X /> : <Menu />}
          </button>

        </div>

        {/* NAVIGATION */}

        <div className="border-t border-white/10 px-4 md:px-8">

          <nav className="hidden items-center gap-7 md:flex">
            {navigation.map((item) => {
              const Icon = item.icon

              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center gap-2 border-b-2 px-2 py-4 text-sm font-semibold transition ${
                    tab === item.id
                      ? 'border-cyan-400 text-cyan-300'
                      : 'border-transparent text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon size={17} />
                  {item.label}
                </button>
              )
            })}
          </nav>

          {mobileMenu && (
            <nav className="flex flex-col gap-2 py-3 md:hidden">
              {navigation.map((item) => {
                const Icon = item.icon

                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id)
                      setMobileMenu(false)
                    }}
                    className={`flex items-center gap-3 rounded-lg p-3 text-left text-sm ${
                      tab === item.id
                        ? 'bg-cyan-400/15 text-cyan-300'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon size={18} />
                    {item.label}
                  </button>
                )
              })}

              <button
                onClick={signOut}
                className="flex items-center gap-3 rounded-lg p-3 text-left text-sm text-red-300 hover:bg-white/10"
              >
                <LogOut size={18} />
                Sign out
              </button>
              
            </nav>
          )}

        </div>
      </header>

      {/* MAIN CONTENT */}

      <main className="mx-auto flex w-full max-w-[1500px] flex-col gap-7 px-4 py-8 md:px-8 md:py-10">

        {/* WELCOME SECTION */}

        {data && data.actor.role !== 'student' && (
          <section className="relative overflow-hidden rounded-2xl border border-cyan-300/30 bg-slate-950/65 p-6 shadow-2xl backdrop-blur-xl md:p-9">

            <div className="pointer-events-none absolute -right-10 -top-20 size-72 rounded-full bg-cyan-400/15 blur-3xl" />

            <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">

              <div className="max-w-2xl">

                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-300">
                  <Sparkles size={14} />
                  AI Academic Operations
                </div>

                <h2 className="text-2xl font-extrabold leading-tight text-white md:text-4xl">
                  Welcome back, {data.actor.name.split(' ')[0]}!
                </h2>

                <p className="mt-3 max-w-xl text-sm leading-7 text-slate-300 md:text-base">
                  Manage timetable disruptions, detect scheduling
                  conflicts and generate intelligent recovery plans
                  from one place.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-cyan-200">
                    Smart Scheduling
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-cyan-200">
                    AI Recovery
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-cyan-200">
                    Conflict Detection
                  </span>
                </div>

              </div>

              <div className="relative z-10 flex flex-wrap gap-3">

                <Button
                  onClick={() => mutate()}
                  className="bg-cyan-400 font-bold text-slate-950 hover:bg-cyan-300"
                >
                  <RefreshCw size={16} />
                  Refresh Data
                </Button>

                <Button
                  variant="outline"
                  onClick={() => setTab('timetable')}
                  className="border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  View Timetable
                  <ArrowUpRight size={16} />
                </Button>

              </div>

            </div>

            <div className="pointer-events-none absolute bottom-0 right-8 hidden opacity-10 md:block">
              <Activity size={150} />
            </div>

          </section>
        )}

        {/* LOADING */}

        {isLoading && (
          <div className="flex flex-col gap-4" role="status">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        )}

        {/* ERROR */}

        {error && error.code !== 'UNAUTHENTICATED' && (
          <div
            role="alert"
            className="rounded-xl border border-red-400/30 bg-red-950/60 p-5 backdrop-blur-xl"
          >
            <p className="text-sm text-red-200">
              {error.message}
            </p>

            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => mutate()}
            >
              Retry
            </Button>
          </div>
        )}

        {/* STUDENT DASHBOARD */}

        {data && data.actor.role === 'student' && (
          <div className="[&_section]:border-white/15 [&_section]:bg-slate-950/65 [&_section]:backdrop-blur-xl">
            <StudentView data={data} />
          </div>
        )}

        {/* ADMIN / COORDINATOR DASHBOARD */}

        {data && data.actor.role !== 'student' && (
          <>

            <div className="flex flex-wrap items-center justify-between gap-3">

              <div>
                <h2 className="text-xl font-extrabold text-white md:text-2xl">
                  Operations Overview
                </h2>

                <p className="mt-1 text-sm text-slate-300">
                  Real-time academic scheduling insights
                </p>
              </div>

              <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-slate-950/50 px-4 py-2 text-xs text-slate-300 backdrop-blur-xl sm:flex">
                <Clock3 size={14} className="text-cyan-400" />
                Auto-refresh every 15 seconds
              </div>

            </div>

            {/* ANALYTICS */}

            <div className="[&_section]:border-white/15 [&_section]:bg-slate-950/65 [&_section]:backdrop-blur-xl [&_div.rounded-xl]:border-white/10">
              <StatusStrip data={data} />
            </div>

            {/* MAIN TABS */}

            <Tabs
              value={tab}
              onValueChange={(value) => setTab(String(value))}
              className="gap-6"
            >

              <TabsList className="h-auto flex-wrap gap-1 rounded-xl border border-white/15 bg-slate-950/75 p-1.5 backdrop-blur-xl">

                <TabsTrigger
                  value="operations"
                  className="gap-2 px-4 py-2.5 data-[state=active]:bg-cyan-400 data-[state=active]:text-slate-950"
                >
                  <LayoutDashboard size={15} />
                  Operations
                </TabsTrigger>

                <TabsTrigger
                  value="timetable"
                  className="gap-2 px-4 py-2.5 data-[state=active]:bg-cyan-400 data-[state=active]:text-slate-950"
                >
                  <CalendarDays size={15} />
                  Timetable
                </TabsTrigger>

                <TabsTrigger
                  value="log"
                  className="gap-2 px-4 py-2.5 data-[state=active]:bg-cyan-400 data-[state=active]:text-slate-950"
                >
                  <History size={15} />
                  History
                </TabsTrigger>

              </TabsList>

              {/* OPERATIONS */}

              <TabsContent value="operations">

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">

                  <div className="flex min-w-0 flex-col gap-6">

                    {/* AI DISRUPTION RECOVERY */}

                    <section className={glassCard}>

                      <div className="mb-5 flex items-center gap-3">

                        <div className="rounded-xl bg-cyan-400/15 p-2.5 text-cyan-300">
                          <Sparkles size={21} />
                        </div>

                        <div>
                          <h3 className="font-bold text-white">
                            AI Disruption Recovery
                          </h3>

                          <p className="text-xs text-slate-400">
                            Analyze and recover disrupted schedules
                          </p>
                        </div>

                      </div>

                      <DisruptionConsole
                        data={data}
                        refresh={refresh}
                        onAnalyzed={setSelectedId}
                      />

                    </section>

                    {/* RECOVERY PLAN REVIEW */}

                    <section className={glassCard}>

                      <div className="mb-5 flex items-center gap-3">

                        <div className="rounded-xl bg-emerald-400/15 p-2.5 text-emerald-300">
                          <ShieldCheck size={21} />
                        </div>

                        <div>
                          <h3 className="font-bold text-white">
                            Recovery Plan Review
                          </h3>

                          <p className="text-xs text-slate-400">
                            Review and approve generated solutions
                          </p>
                        </div>

                      </div>

                      <PlanReview
                        data={data}
                        disruption={
                          data.disruptions.find(
                            (d) => d.id === selectedId
                          ) ??
                          data.disruptions.find(
                            (d) => d.status === 'analyzed'
                          ) ??
                          data.disruptions[0] ??
                          null
                        }
                        refresh={refresh}
                      />

                    </section>

                  </div>

                  {/* RIGHT SIDEBAR */}

                  <aside className="flex flex-col gap-6">

                    {/* CONFLICT MONITOR */}

                    <section className={glassCard}>

                      <div className="mb-4 flex items-center gap-2">
                        <ShieldCheck
                          className="text-emerald-400"
                          size={20}
                        />

                        <h3 className="font-bold text-white">
                          Conflict Monitor
                        </h3>
                      </div>

                      <ConflictMonitor
                        validation={data.validation}
                        staff
                      />

                    </section>

                    {/* SCENARIO SIMULATOR */}

                    <section className={glassCard}>

                      <div className="mb-4 flex items-center gap-2">

                        <Activity
                          className="text-cyan-400"
                          size={20}
                        />

                        <h3 className="font-bold text-white">
                          Scenario Simulator
                        </h3>

                      </div>

                      <ScenarioControls
                        data={data}
                        refresh={refresh}
                        onRan={() => setSelectedId(null)}
                      />

                    </section>

                  </aside>

                </div>

              </TabsContent>

              {/* TIMETABLE */}

              <TabsContent value="timetable">

                <section className={glassCard}>

                  <div className="mb-5 flex items-center gap-3">

                    <div className="rounded-xl bg-cyan-400/15 p-2.5 text-cyan-300">
                      <CalendarDays size={21} />
                    </div>

                    <div>
                      <h3 className="text-lg font-bold text-white">
                        Academic Timetable
                      </h3>

                      <p className="text-xs text-slate-400">
                        View and manage academic schedules
                      </p>
                    </div>

                  </div>

                  <TimetableBoard data={data} />

                </section>

              </TabsContent>

              {/* HISTORY */}

              <TabsContent value="log">

                <section className={glassCard}>

                  <div className="mb-5 flex items-center gap-3">

                    <div className="rounded-xl bg-cyan-400/15 p-2.5 text-cyan-300">
                      <History size={21} />
                    </div>

                    <div>
                      <h3 className="font-bold text-white">
                        Activity & Recovery History
                      </h3>

                      <p className="text-xs text-slate-400">
                        Track previous scheduling activities
                      </p>
                    </div>

                  </div>

                  <HistoryPanel
                    data={data}
                    onReview={(id) => {
                      setSelectedId(id)
                      setTab('operations')
                    }}
                  />

                </section>

              </TabsContent>

            </Tabs>

          </>
        )}

      </main>

      {/* FOOTER */}

      <footer className="border-t border-white/10 bg-slate-950/65 px-4 py-6 text-center text-xs text-slate-400 backdrop-blur-xl">

        <p className="font-semibold text-cyan-300">
          CLASSRESCUE AI
        </p>

        <p className="mt-1">
          Intelligent Academic Scheduling Platform
        </p>

        <p className="mt-2 text-slate-500">
          Smart Scheduling · AI Recovery · Academic Management
        </p>

      </footer>

    </div>
  )
}
        {/* MAIN TABS */}

            <Tabs
              value={tab}
              onValueChange={(value) => setTab(String(value))}
              className="gap-6"
            >

              <TabsList className="h-auto flex-wrap gap-1 border border-white/10 bg-[#111c2b] p-1">

                <TabsTrigger value="operations" className="gap-2 px-4 py-2">
                  <LayoutDashboard size={15} />
                  Operations
                </TabsTrigger>

                <TabsTrigger value="timetable" className="gap-2 px-4 py-2">
                  <CalendarDays size={15} />
                  Timetable
                </TabsTrigger>

                <TabsTrigger value="log" className="gap-2 px-4 py-2">
                  <History size={15} />
                  History
                </TabsTrigger>

              </TabsList>

              {/* OPERATIONS */}

              <TabsContent value="operations">

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">

                  <div className="flex min-w-0 flex-col gap-6">

                    <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-6">

                      <div className="mb-5 flex items-center gap-3">

                        <div className="rounded-xl bg-cyan-400/10 p-2.5 text-cyan-300">
                          <Sparkles size={21} />
                        </div>

                        <div>
                          <h3 className="font-semibold">
                            AI Disruption Recovery
                          </h3>
                          <p className="text-xs text-slate-500">
                            Analyze and recover disrupted schedules
                          </p>
                        </div>

                      </div>

                      <DisruptionConsole
                        data={data}
                        refresh={refresh}
                        onAnalyzed={setSelectedId}
                      />

                    </section>

                    <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-6">

                      <div className="mb-5 flex items-center gap-3">

                        <div className="rounded-xl bg-emerald-400/10 p-2.5 text-emerald-300">
                          <ShieldCheck size={21} />
                        </div>

                        <div>
                          <h3 className="font-semibold">
                            Recovery Plan Review
                          </h3>
                          <p className="text-xs text-slate-500">
                            Review and approve generated solutions
                          </p>
                        </div>

                      </div>

                      <PlanReview
                        data={data}
                        disruption={
                          data.disruptions.find(
                            (d) => d.id === selectedId
                          ) ??
                          data.disruptions.find(
                            (d) => d.status === 'analyzed'
                          ) ??
                          data.disruptions[0] ??
                          null
                        }
                        refresh={refresh}
                      />

                    </section>

                  </div>

                  {/* RIGHT SIDEBAR */}

                  <aside className="flex flex-col gap-6">

                    <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-5">

                      <div className="mb-4 flex items-center gap-2">
                        <ShieldCheck className="text-emerald-400" size={20} />
                        <h3 className="font-semibold">
                          Conflict Monitor
                        </h3>
                      </div>

                      <ConflictMonitor
                        validation={data.validation}
                        staff
                      />

                    </section>

                    <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-5">

                      <div className="mb-4 flex items-center gap-2">
                        <Activity className="text-cyan-400" size={20} />
                        <h3 className="font-semibold">
                          Scenario Simulator
                        </h3>
                      </div>

                      <ScenarioControls
                        data={data}
                        refresh={refresh}
                        onRan={() => setSelectedId(null)}
                      />

                    </section>

                  </aside>

                </div>

              </TabsContent>

              {/* TIMETABLE */}

              <TabsContent value="timetable">

                <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-6">

                  <h3 className="mb-5 text-lg font-semibold">
                    Academic Timetable
                  </h3>

                  <TimetableBoard data={data} />

                </section>

              </TabsContent>

              {/* HISTORY */}

              <TabsContent value="log">

                <section className="rounded-2xl border border-white/10 bg-[#111c2b] p-4 md:p-6">

                  <div className="mb-5 flex items-center gap-3">

                    <History className="text-cyan-400" size={21} />

                    <div>
                      <h3 className="font-semibold">
                        Activity & Recovery History
                      </h3>
                      <p className="text-xs text-slate-500">
                        Track previous scheduling activities
                      </p>
                    </div>

                  </div>

                  <HistoryPanel
                    data={data}
                    onReview={(id) => {
                      setSelectedId(id)
                      setTab('operations')
                    }}
                  />

                </section>

              </TabsContent>

            </Tabs>

          </>
        )}

      </main>

      {/* FOOTER */}

      <footer className="border-t border-white/10 px-4 py-5 text-center text-xs text-slate-500">
        ClassRescue AI · Intelligent Academic Scheduling Platform
      </footer>

    </div>
  )
}
