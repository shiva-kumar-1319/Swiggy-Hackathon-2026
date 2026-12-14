import { connection, NextRequest, NextResponse } from 'next/server'
import { apiErrorResponse, requireUser } from '@/lib/apiAuth'
import { OrderQrConfigError, createOrderPickupToken } from '@/lib/orderQr'
import {
  OrderServiceError,
  createOrderWithIdempotency,
  findMealSnapshot,
  listOrdersForUser,
  parseOrderRequest,
  validateProfileForOrdering,
} from '@/lib/orders'
import type { User } from '@/lib/supabase'

function handleError(error: unknown): NextResponse {
  if (error instanceof OrderServiceError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  if (error instanceof OrderQrConfigError) {
    return NextResponse.json({ error: error.message }, { status: 503 })
  }
  return apiErrorResponse(error)
}

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { user, supabase } = await requireUser(request)
    const orders = await listOrdersForUser(supabase, user.id)
    return NextResponse.json({ orders })
  } catch (error) {
    return handleError(error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, supabase } = await requireUser(request)

    const body = await request.json().catch(() => null)
    const input = parseOrderRequest(body, request.headers.get('idempotency-key'))

    const { data: profileRow, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (profileError) {
      throw new OrderServiceError(500, 'Could not load your profile.')
    }

    const profile = validateProfileForOrdering(profileRow as User | null)
    const meal = await findMealSnapshot(supabase, input.mealId)

    if (!meal) {
      throw new OrderServiceError(400, 'That meal is no longer available.')
    }

    const { order, replayed } = await createOrderWithIdempotency(
      supabase,
      profile,
      meal,
      input
    )

    return NextResponse.json(
      {
        order: {
          ...order,
          pickupToken: order.status === 'picked_up' ? null : createOrderPickupToken(order.id),
        },
        replayed,
      },
      { status: replayed ? 200 : 201 }
    )
  } catch (error) {
    return handleError(error)
  }
}
