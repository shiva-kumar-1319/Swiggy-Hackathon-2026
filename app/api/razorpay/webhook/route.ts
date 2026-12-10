import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyWebhookSignature, type RazorpayWebhookPayload, type WebhookEvent } from '@/lib/razorpay'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * POST /api/razorpay/webhook
 * Handle Razorpay webhook events
 * 
 * Events handled:
 * - payment.captured: Payment successful, activate subscription
 * - payment.failed: Payment failed, notify user
 * - order.paid: Order paid, create subscription if not exists
 */
export async function POST(request: NextRequest) {
  try {
    // Get raw body for signature verification
    const rawBody = await request.text()
    const signature = request.headers.get('x-razorpay-signature')

    if (!signature) {
      console.error('Webhook missing signature header')
      return NextResponse.json(
        { error: 'Missing signature header' },
        { status: 400 }
      )
    }

    // Verify webhook signature
    if (!verifyWebhookSignature(rawBody, signature)) {
      console.error('Invalid webhook signature')
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      )
    }

    // Parse webhook payload
    const payload: RazorpayWebhookPayload = JSON.parse(rawBody)
    const { event, payload: eventPayload } = payload

    console.log(`Processing Razorpay webhook: ${event}`)

    // Handle different event types
    switch (event) {
      case 'payment.captured':
        await handlePaymentCaptured(eventPayload)
        break
      
      case 'payment.failed':
        await handlePaymentFailed(eventPayload)
        break
      
      case 'order.paid':
        await handleOrderPaid(eventPayload)
        break
      
      case 'subscription.charged':
        await handleSubscriptionCharged(eventPayload)
        break
      
      case 'subscription.completed':
        await handleSubscriptionCompleted(eventPayload)
        break
      
      default:
        console.log(`Unhandled webhook event: ${event}`)
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook processing error:', error)
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    )
  }
}

/**
 * Handle payment.captured event
 * Activate subscription and generate QR code
 */
async function handlePaymentCaptured(payload: RazorpayWebhookPayload['payload']) {
  const payment = payload.payment.entity
  const orderId = payment.order_id
  const paymentId = payment.id
  const amount = payment.amount / 100 // Convert from paise to INR

  console.log(`Payment captured: ${paymentId} for order ${orderId}, amount: ₹${amount}`)

  try {
    // Find subscription by order_id in notes or by user_id + plan
    // First, try to get subscription from database using order_id
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('razorpay_order_id', orderId)
      .single()

    if (subscription) {
      // Update existing subscription
      const { error } = await supabase
        .from('subscriptions')
        .update({
          status: 'active',
          razorpay_payment_id: paymentId,
          razorpay_signature: payment.signature || '',
          activated_at: new Date().toISOString()
        })
        .eq('id', subscription.id)

      if (error) {
        console.error('Failed to update subscription:', error)
      } else {
        console.log(`Subscription ${subscription.id} activated`)
      }
    } else {
      // Subscription might not exist yet (webhook before frontend callback)
      // Create a pending subscription record
      console.log(`No subscription found for order ${orderId}, will be created by frontend callback`)
    }
  } catch (error) {
    console.error('Error handling payment.captured:', error)
  }
}

/**
 * Handle payment.failed event
 * Notify user and mark subscription as failed
 */
async function handlePaymentFailed(payload: RazorpayWebhookPayload['payload']) {
  const payment = payload.payment.entity
  const orderId = payment.order_id
  const errorCode = payment.error_code
  const errorDescription = payment.error_description

  console.log(`Payment failed: ${payment.id} for order ${orderId}, error: ${errorCode} - ${errorDescription}`)

  try {
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('razorpay_order_id', orderId)
      .single()

    if (subscription) {
      await supabase
        .from('subscriptions')
        .update({
          status: 'failed',
          failure_reason: errorDescription || errorCode || 'Payment failed'
        })
        .eq('id', subscription.id)

      // TODO: Send notification to user (email/push)
      console.log(`Subscription ${subscription.id} marked as failed`)
    }
  } catch (error) {
    console.error('Error handling payment.failed:', error)
  }
}

/**
 * Handle order.paid event
 * Similar to payment.captured but for order-level
 */
async function handleOrderPaid(payload: RazorpayWebhookPayload['payload']) {
  const order = payload.payment.entity
  const orderId = order.id

  console.log(`Order paid: ${orderId}`)

  // This is handled similarly to payment.captured
  await handlePaymentCaptured(payload)
}

/**
 * Handle subscription.charged event
 * For recurring subscriptions (future feature)
 */
async function handleSubscriptionCharged(payload: RazorpayWebhookPayload['payload']) {
  const subscription = payload.subscription?.entity

  if (subscription) {
    console.log(`Subscription charged: ${subscription.id}, status: ${subscription.status}`)
    // Handle recurring payment for subscription renewal
  }
}

/**
 * Handle subscription.completed event
 * Subscription period ended
 */
async function handleSubscriptionCompleted(payload: RazorpayWebhookPayload['payload']) {
  const subscription = payload.subscription?.entity

  if (subscription) {
    console.log(`Subscription completed: ${subscription.id}`)
    // Mark subscription as expired in our database
    // await supabase.from('subscriptions').update({ status: 'expired' }).eq('razorpay_subscription_id', subscription.id)
  }
}