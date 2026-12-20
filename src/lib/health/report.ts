import type { SupabaseClient } from '@supabase/supabase-js'

export const DATABASE_PROBE_TIMEOUT_MS = 2_000
export const DATABASE_PROBE_CACHE_MS = 5_000

export type DatabaseStatus = 'ok' | 'unreachable'

export interface HealthReport {
  status: 'ok' | 'degraded'
  version: string
  checks: { database: DatabaseStatus }
}

export async function probeDatabase(
  getClient: () => SupabaseClient,
  timeoutMs: number = DATABASE_PROBE_TIMEOUT_MS,
): Promise<DatabaseStatus> {
  try {
   const { env } = await import('cloudflare:workers')
const cf = env as unknown as Record<string, string>

console.log('DB_ENV_CHECK', {
  urlPresent: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
  keyPresent: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  cloudflareKeyPresent: Boolean(cf.SUPABASE_SERVICE_ROLE_KEY),
  encryptionPresent: Boolean(cf.ENCRYPTION_KEY),
  metaSecretPresent: Boolean(cf.META_APP_SECRET)
})

    const { error, status } = await getClient()
      .from('accounts')
      .select('id', { head: true })
      .limit(1)
      .abortSignal(AbortSignal.timeout(timeoutMs))

    if (error) {
      console.error('DB_QUERY_ERROR', {
        code: error.code,
        status
      })
    }

    return error ? 'unreachable' : 'ok'
  } catch (error) {
    console.error('DB_EXCEPTION', {
      type: error instanceof Error ? error.name : 'Unknown'
    })
    return 'unreachable'
  }
}

export function cacheProbe(
  probe: () => Promise<DatabaseStatus>,
  ttlMs: number,
  now: () => number = Date.now,
): () => Promise<DatabaseStatus> {
  let cached: { status: DatabaseStatus; expiresAt: number } | null = null
  let inFlight: Promise<DatabaseStatus> | null = null

  return () => {
    if (cached && cached.expiresAt > now()) return Promise.resolve(cached.status)
    inFlight ??= probe()
      .then((status) => {
        cached = { status, expiresAt: now() + ttlMs }
        return status
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  }
}

export function buildHealthReport(version: string, database: DatabaseStatus): HealthReport {
  return {
    status: database === 'ok' ? 'ok' : 'degraded',
    version,
    checks: { database },
  }
}
