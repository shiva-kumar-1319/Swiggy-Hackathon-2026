import { connection, NextResponse } from 'next/server'
import { FastApiConfigError, fastApiFetch, getFastApiBaseUrl } from '@/lib/fastapi'

/**
 * GET /api/ai/health
 * Proxies the FastAPI health check and reports configuration problems instead
 * of silently falling back to localhost in production.
 */
export async function GET() {
  await connection()
  try {
    const { url, configured } = getFastApiBaseUrl()
    const health = await fastApiFetch<{
      status?: string
      service?: string
      version?: string
    }>('/health', { method: 'GET' }, 4000)

    return NextResponse.json({
      ok: true,
      configured,
      url,
      health,
    })
  } catch (error) {
    if (error instanceof FastApiConfigError) {
      return NextResponse.json(
        { ok: false, configured: false, error: error.message },
        { status: 503 }
      )
    }

    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: 'The FastAPI service did not respond to its health check.',
      },
      { status: 502 }
    )
  }
}
