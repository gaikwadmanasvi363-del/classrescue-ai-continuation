import type { Metadata } from 'next'
import { PlaneTakeoff } from 'lucide-react'
import { LoginForm } from '@/components/control-room/login-form'
import { demoModeEnabled } from '@/lib/auth'

export const metadata: Metadata = { title: 'Sign in' }

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-md flex-col gap-8">
        <div className="flex flex-col gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground"><PlaneTakeoff className="size-6" aria-hidden="true" /></span>
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground">ClassRescue flight control</h1>
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
            Report a teacher absence or lab failure and get validated, explainable recovery options. Nothing changes until a coordinator approves.
          </p>
        </div>
        <LoginForm demoEnabled={demoModeEnabled()} />
      </div>
    </main>
  )
}
