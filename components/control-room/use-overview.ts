'use client'

import useSWR from 'swr'
import { toast } from 'sonner'
import { postJson } from '@/lib/client-api'
import type { Overview } from '@/lib/overview-types'

export class OverviewError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message)
  }
}

async function fetchOverview(url: string): Promise<Overview> {
  const res = await fetch(url, { cache: 'no-store' })
  const json = await res.json().catch(() => null)
  if (!json?.ok) throw new OverviewError(json?.error?.message ?? 'Could not load the control room.', json?.error?.code ?? 'UNKNOWN')
  return json.data as Overview
}

export function useOverview() {
  return useSWR<Overview, OverviewError>('/api/overview', fetchOverview, {
    refreshInterval: 15000,
    revalidateOnFocus: true,
  })
}

/** Calls a mutating endpoint, reports the outcome with a toast, and refreshes the overview. */
export async function act<T>(
  url: string,
  body: unknown,
  refresh: () => Promise<unknown>,
  success: string | ((data: T) => string),
  method: 'POST' | 'DELETE' = 'POST',
) {
  const res = await postJson<T>(url, body, method)
  if (!res.ok) {
    toast.error(res.error.message)
    await refresh()
    return null
  }
  toast.success(typeof success === 'function' ? success(res.data) : success)
  await refresh()
  return res.data
}
