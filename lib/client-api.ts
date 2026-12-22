export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string; details?: unknown } }

export async function postJson<T>(url: string, body?: unknown, method: 'POST' | 'DELETE' = 'POST'): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return (await res.json()) as ApiResult<T>
  } catch {
    return { ok: false, error: { code: 'NETWORK', message: 'Could not reach the server. Check your connection and retry.' } }
  }
}
