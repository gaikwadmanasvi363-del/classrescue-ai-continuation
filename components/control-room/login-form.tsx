'use client'
import Link from "next/link";
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { postJson } from '@/lib/client-api'
import { createClient } from '@/lib/supabase/client'

type DemoRole = { role: 'admin' | 'coordinator' | 'student'; classCode?: 'SY-A' | 'SY-B'; title: string; blurb: string }

const DEMO_ROLES: DemoRole[] = [
  { role: 'coordinator', title: 'Coordinator', blurb: 'Analyse disruptions, approve or reject recovery plans.' },
  { role: 'admin', title: 'Admin', blurb: 'Everything a coordinator can do, plus reset and undo.' },
  { role: 'student', classCode: 'SY-B', title: 'Student · SY-B', blurb: 'Read-only timetable and published notices.' },
]

export function LoginForm({ demoEnabled }: { demoEnabled: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)

  async function enterDemo(r: DemoRole) {
    setBusy(r.title)
    setMessage(null)
    const res = await postJson('/api/demo/session', { role: r.role, classCode: r.classCode ?? null })
    if (!res.ok) {
      setBusy(null)
      return setMessage({ tone: 'error', text: res.error.message })
    }
    router.replace('/dashboard')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy('email')
    setMessage(null)
    const supabase = createClient()
    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      setBusy(null)
      if (error) {
        const unconfirmed = /confirm/i.test(error.message)
        return setMessage({ tone: 'error', text: unconfirmed ? 'Please confirm your email first, then sign in.' : 'Invalid email or password.' })
      }
      router.replace('/dashboard')
      return
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback` },
    })
    setBusy(null)
    if (error) return setMessage({ tone: 'error', text: error.message })
    setMessage({ tone: 'info', text: 'Check your inbox to confirm your email. New accounts start as students until an admin assigns a role.' })
  }

  return (
    <div className="flex flex-col gap-8">
      {demoEnabled && (
        <section aria-label="Demo access" className="flex flex-col gap-3">
          <h2 className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">Enter demo mode</h2>
          <ul className="flex flex-col gap-2">
            {DEMO_ROLES.map((r) => (
              <li key={r.title}>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => enterDemo(r)}
                  className="flex w-full flex-col items-start gap-0.5 rounded-lg border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                >
                  <span className="text-sm font-medium text-foreground">{busy === r.title ? 'Entering…' : r.title}</span>
                  <span className="text-xs text-muted-foreground">{r.blurb}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Account sign in" className="flex flex-col gap-3">
        <h2 className="font-mono text-xs tracking-[0.14em] text-muted-foreground uppercase">{mode === 'signin' ? 'Sign in with email' : 'Create an account'}</h2>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy !== null}>{busy === 'email' ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</Button>
        </form>
        <button type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setMessage(null) }} className="self-start text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {mode === 'signin' ? 'Need an account? Sign up' : 'Have an account? Sign in'}
        </button>
      </section>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-success'}>
          {message.text}
        </p>
      )}
    </div>
  )
}
