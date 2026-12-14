import { NextRequest, NextResponse } from 'next/server'
import { apiErrorResponse, getServiceRoleClient } from '@/lib/apiAuth'
import { OrderServiceError, redeemPickupToken } from '@/lib/orders'

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as { token?: unknown } | null
    const token = typeof body?.token === 'string' ? body.token.trim() : ''

    if (!token || token.length > 4096) {
      throw new OrderServiceError(400, 'A pickup QR code is required.')
    }

    const supabase = getServiceRoleClient()
    const { order, alreadyPickedUp } = await redeemPickupToken(supabase, token)

    return NextResponse.json({
      success: true,
      alreadyPickedUp,
      order,
    })
  } catch (error) {
    if (error instanceof OrderServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    return apiErrorResponse(error)
  }
}
