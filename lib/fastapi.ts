const LOCAL_FASTAPI_URL = 'http://localhost:8000'

export class FastApiConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FastApiConfigError'
  }
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]'
  )
}

/**
 * Resolves the FastAPI base URL. Production refuses to guess: a missing or
 * localhost URL is a deployment error instead of a silent fallback.
 */
export function getFastApiBaseUrl(): { url: string; configured: boolean } {
  const raw = process.env.FASTAPI_URL?.trim()
  const isProduction = process.env.NODE_ENV === 'production'

  if (!raw) {
    if (isProduction) {
      throw new FastApiConfigError(
        'FASTAPI_URL is not configured. Set it to the deployed FastAPI base URL (for example https://messmate-api.onrender.com).'
      )
    }

    console.warn(
      '[fastapi] FASTAPI_URL is not set. Using http://localhost:8000 for local development.'
    )
    return { url: LOCAL_FASTAPI_URL, configured: false }
  }

  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new FastApiConfigError('FASTAPI_URL is not a valid URL.')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new FastApiConfigError('FASTAPI_URL must use http or https.')
  }

  if (isProduction && isLoopbackHost(parsed.hostname)) {
    throw new FastApiConfigError(
      'FASTAPI_URL points to localhost in production. Configure the deployed FastAPI URL instead.'
    )
  }

  return { url: raw.replace(/\/+$/, ''), configured: true }
}

export async function fastApiFetch<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<T> {
  const { url } = getFastApiBaseUrl()
  const response = await fetch(`${url}${path}`, {
    ...init,
    cache: 'no-store',
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  })

  if (!response.ok) {
    throw new Error(`FastAPI request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}
