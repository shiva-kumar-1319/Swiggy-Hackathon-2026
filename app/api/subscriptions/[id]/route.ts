import { NextRequest, NextResponse } from 'next/server'
import {
  ApiError,
  apiErrorResponse,
  getServiceRoleClient,
  requirePartnerKey,
} from '@/lib/apiAuth'

type SubscriptionStatus =
  | 'pending'
  | 'active'
  | 'picked_up'
  | 'delivered'
  | 'cancelled'
  | 'expired'

type UpdateSubscriptionData = {
  status: SubscriptionStatus
  picked_up_at?: string
  delivered_at?: string
  cancelled_at?: string
}

const VALID_STATUSES: SubscriptionStatus[] = [
  'pending',
  'active',
  'picked_up',
  'delivered',
  'cancelled',
  'expired',
]

/**
 * PATCH /api/subscriptions/[id]
 * Delivery-partner-only status update. Requires the partner access key in
 * production and always uses the service-role client, never the anon key.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requirePartnerKey(request)
    const { id } = await params
    const body = (await request.json().catch(() => null)) as { status?: unknown } | null
    const status = body?.status

    if (typeof status !== 'string' || !VALID_STATUSES.includes(status as SubscriptionStatus)) {
      return NextResponse.json(
        {
          error:
            'Invalid status. Must be one of: pending, active, picked_up, delivered, cancelled, expired',
        },
        { status: 400 }
      )
    }

    const supabase = getServiceRoleClient()

    const { data: existingSub, error: fetchError } = await supabase
      .from('subscriptions')
      .select('id, status, user_id')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) {
      throw new ApiError(500, 'Could not load the subscription.')
    }

    if (!existingSub) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 })
    }

    const validTransitions: Record<string, string[]> = {
      pending: ['active', 'cancelled'],
      active: ['picked_up', 'cancelled', 'expired'],
      picked_up: ['delivered'],
      delivered: [],
      cancelled: [],
      expired: [],
    }

    if (!validTransitions[existingSub.status]?.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status transition from ${existingSub.status} to ${status}` },
        { status: 400 }
      )
    }

    const updateData: UpdateSubscriptionData = { status: status as SubscriptionStatus }

    if (status === 'picked_up') {
      updateData.picked_up_at = new Date().toISOString()
    } else if (status === 'delivered') {
      updateData.delivered_at = new Date().toISOString()
    } else if (status === 'cancelled') {
      updateData.cancelled_at = new Date().toISOString()
    }

    const { data: updatedSub, error: updateError } = await supabase
      .from('subscriptions')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (updateError || !updatedSub) {
      console.error('Subscription update error:', updateError)
      throw new ApiError(500, 'Failed to update subscription status.')
    }

    return NextResponse.json({
      success: true,
      subscription: updatedSub,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}

/**
 * GET /api/subscriptions/[id]
 * Delivery-partner-only lookup used by the QR scanner.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    requirePartnerKey(request)
    const { id } = await params
    const supabase = getServiceRoleClient()

    const { data: subscription, error } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (error) {
      throw new ApiError(500, 'Could not load the subscription.')
    }

    if (!subscription) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 })
    }

    return NextResponse.json({ subscription })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
