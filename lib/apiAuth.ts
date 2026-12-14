import crypto from 'crypto'
import { createClient, type SupabaseClient, type User as SupabaseAuthUser } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new ApiError(503, 'Supabase is not configured on the server.')
  }

  return { url, anonKey }
}

export function createUserScopedClient(accessToken: string): SupabaseClient {
  const { url, anonKey } = getSupabaseConfig()

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  })
}

/**
 * Service-role client used only for pickup redemption and payment webhooks.
 * Never import this from a client component.
 */
export function getServiceRoleClient(): SupabaseClient {
  const { url } = getSupabaseConfig()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!serviceKey) {
    throw new ApiError(
      503,
      'SUPABASE_SERVICE_ROLE_KEY is not configured on the server. Add it to the deployment environment before using pickup or payment webhooks.'
    )
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

export type AuthenticatedRequest = {
  user: SupabaseAuthUser
  accessToken: string
  supabase: SupabaseClient
}

export async function requireUser(request: Request): Promise<AuthenticatedRequest> {
  const header = request.headers.get('authorization') ?? ''
  const accessToken = header.replace(/^Bearer\s+/i, '').trim()

  if (!accessToken) {
    throw new ApiError(401, 'Sign in to continue.')
  }

  const { url, anonKey } = getSupabaseConfig()
  const authClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  const { data, error } = await authClient.auth.getUser(accessToken)

  if (error || !data.user) {
    throw new ApiError(401, 'Your session has expired. Log in again.')
  }

  return {
    user: data.user,
    accessToken,
    supabase: createUserScopedClient(accessToken),
  }
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }

  console.error('[api]', error)
  return NextResponse.json(
    { error: 'Unexpected server error. Please try again.' },
    { status: 500 }
  )
}

/**
 * Delivery-partner routes use a shared secret in production. Development keeps
 * the demo flow frictionless, while deployments must explicitly configure the
 * key instead of silently exposing subscription and payment data.
 */
export function requirePartnerKey(request: Request): void {
  if (process.env.NODE_ENV !== 'production') return

  const expected = process.env.PARTNER_API_KEY
  if (!expected) {
    throw new ApiError(
      503,
      'PARTNER_API_KEY is not configured on the server. Add it to enable delivery-partner actions.'
    )
  }

  const provided = request.headers.get('x-partner-key') ?? ''
  const expectedBuffer = Buffer.from(expected, 'utf8')
  const providedBuffer = Buffer.from(provided, 'utf8')

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    throw new ApiError(401, 'Invalid partner access key.')
  }
}
