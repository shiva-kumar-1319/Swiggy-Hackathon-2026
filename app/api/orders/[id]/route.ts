import { connection, NextRequest, NextResponse } from 'next/server'
import { apiErrorResponse, requireUser } from '@/lib/apiAuth'
import { OrderQrConfigError, createOrderPickupToken } from '@/lib/orderQr'
import { OrderServiceError, getOrderForUser } from '@/lib/orders'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection()
  try {
    const { id } = await params
    const { user, supabase } = await requireUser(request)
    const order = await getOrderForUser(supabase, user.id, id)

    if (!order) {
      throw new OrderServiceError(404, 'Order not found.')
    }

    return NextResponse.json({
      order: {
        ...order,
        pickupToken: order.status === 'picked_up' ? null : createOrderPickupToken(order.id),
      },
    })
  } catch (error) {
    if (error instanceof OrderServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof OrderQrConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 })
    }
    return apiErrorResponse(error)
  }
}
