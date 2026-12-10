import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type SubscriptionStatus = 'pending' | 'active' | 'picked_up' | 'delivered' | 'cancelled' | 'expired'

type UpdateSubscriptionData = {
  status: SubscriptionStatus
  picked_up_at?: string
  delivered_at?: string
  cancelled_at?: string
}

/**
 * PATCH /api/subscriptions/[id]
 * Update subscription status (e.g., mark as picked up)
 * Body: { status: SubscriptionStatus }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { status } = body

    // Validate status
    const validStatuses: string[] = ['pending', 'active', 'picked_up', 'delivered', 'cancelled', 'expired']
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be one of: pending, active, picked_up, delivered, cancelled, expired' },
        { status: 400 }
      )
    }

    // Check if subscription exists
    const { data: existingSub, error: fetchError } = await supabase
      .from('subscriptions')
      .select('id, status, user_id')
      .eq('id', id)
      .single()

    if (fetchError || !existingSub) {
      return NextResponse.json(
        { error: 'Subscription not found' },
        { status: 404 }
      )
    }

    // Validate status transition
    const validTransitions: Record<string, string[]> = {
      pending: ['active', 'cancelled'],
      active: ['picked_up', 'cancelled', 'expired'],
      picked_up: ['delivered'],
      delivered: [],
      cancelled: [],
      expired: []
    }

    const currentStatus = existingSub.status
    if (!validTransitions[currentStatus]?.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status transition from ${currentStatus} to ${status}` },
        { status: 400 }
      )
    }

    // Update subscription status
    const updateData: UpdateSubscriptionData = { status }

    // Add timestamp fields based on status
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

    if (updateError) {
      console.error('Subscription update error:', updateError)
      return NextResponse.json(
        { error: 'Failed to update subscription status' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      subscription: updatedSub
    })
  } catch (error) {
    console.error('PATCH /api/subscriptions/[id] error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/subscriptions/[id]
 * Fetch subscription details
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const { data: subscription, error } = await supabase
      .from('subscriptions')
      .select(`
        id,
        user_id,
        plan_type,
        status,
        qr_code,
        start_date,
        end_date,
        razorpay_order_id,
        razorpay_payment_id,
        created_at,
        picked_up_at,
        delivered_at,
        cancelled_at
      `)
      .eq('id', id)
      .single()

    if (error || !subscription) {
      return NextResponse.json(
        { error: 'Subscription not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ subscription })
  } catch (error) {
    console.error('GET /api/subscriptions/[id] error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}