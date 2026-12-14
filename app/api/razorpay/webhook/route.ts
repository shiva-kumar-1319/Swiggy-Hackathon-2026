import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceRoleClient } from '@/lib/apiAuth'
import { verifyWebhookSignature, type RazorpayWebhookPayload } from '@/lib/razorpay'
import { createSubscriptionQRCode } from '@/lib/qr'

const SUBSCRIPTION_DAYS = 30

function subscriptionEndDate(start: Date): Date {
  return new Date(start.getTime() + SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000)
}

/**
 * POST /api/razorpay/webhook
 * Razorpay webhooks are always signature-verified. Processing is idempotent:
 * repeated captured events for an already-active subscription are no-ops.
 */
export async function POST(request: NextRequest) {
  let serviceClient: SupabaseClient

  try {
    serviceClient = getServiceRoleClient()
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Payment webhook database access is not configured.',
      },
      { status: 503 }
    )
  }

  try {
    const rawBody = await request.text()
    const signature = request.headers.get('x-razorpay-signature')

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature header' }, { status: 400 })
    }

    let validSignature: boolean
    try {
      validSignature = verifyWebhookSignature(rawBody, signature)
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : 'Payment webhook verification is not configured.',
        },
        { status: 503 }
      )
    }

    if (!validSignature) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    const payload = JSON.parse(rawBody) as RazorpayWebhookPayload

    if (!payload || typeof payload !== 'object' || typeof payload.event !== 'string') {
      return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 })
    }

    switch (payload.event) {
      case 'payment.captured':
      case 'order.paid':
        await handlePaymentCaptured(serviceClient, payload.payload)
        break
      case 'payment.failed':
        await handlePaymentFailed(serviceClient, payload.payload)
        break
      case 'subscription.charged':
      case 'subscription.completed':
        break
      default:
        break
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook processing error:', error)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}

async function handlePaymentCaptured(
  supabase: SupabaseClient,
  payload: RazorpayWebhookPayload['payload']
) {
  const payment = payload.payment?.entity
  if (!payment?.order_id) return

  const { data: subscription, error: lookupError } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle()

  if (lookupError) {
    throw lookupError
  }

  if (!subscription) {
    console.warn(`[razorpay] No subscription row for captured order ${payment.order_id}`)
    return
  }

  if (subscription.status === 'active') {
    return
  }

  const startDate = new Date()
  const endDate = subscriptionEndDate(startDate)
  const qrCode = createSubscriptionQRCode(
    subscription.id,
    subscription.user_id,
    subscription.plan_type,
    SUBSCRIPTION_DAYS
  )

  const { data: updated, error: updateError } = await supabase
    .from('subscriptions')
    .update({
      status: 'active',
      qr_code: subscription.qr_code || qrCode,
      start_date: subscription.start_date || startDate.toISOString(),
      end_date: subscription.end_date || endDate.toISOString(),
      razorpay_payment_id: payment.id,
      activated_at: new Date().toISOString(),
      failure_reason: null,
    })
    .eq('id', subscription.id)
    .neq('status', 'active')
    .select('id')
    .maybeSingle()

  if (updateError) {
    throw updateError
  }

  if (!updated) {
    const { data: current } = await supabase
      .from('subscriptions')
      .select('status')
      .eq('id', subscription.id)
      .maybeSingle()

    if (current?.status !== 'active') {
      throw new Error(`Could not activate subscription ${subscription.id}`)
    }
  }
}

async function handlePaymentFailed(
  supabase: SupabaseClient,
  payload: RazorpayWebhookPayload['payload']
) {
  const payment = payload.payment?.entity
  if (!payment?.order_id) return

  const { data: subscription, error: lookupError } = await supabase
    .from('subscriptions')
    .select('id, status')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle()

  if (lookupError) {
    throw lookupError
  }

  if (!subscription || subscription.status === 'active') return

  const reason =
    payment.error_description || payment.error_code || 'Payment failed'

  const { error: updateError } = await supabase
    .from('subscriptions')
    .update({ status: 'failed', failure_reason: reason })
    .eq('id', subscription.id)
    .neq('status', 'active')

  if (updateError) {
    throw updateError
  }
}
