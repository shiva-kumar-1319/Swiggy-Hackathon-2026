import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ApiError, apiErrorResponse, requireUser } from '@/lib/apiAuth'
import { createSubscriptionOrder, getPlan, type PlanType } from '@/lib/razorpay'
import { createSubscriptionQRCode } from '@/lib/qr'

const VALID_PLANS: PlanType[] = ['basic', 'pro', 'gym']
const SUBSCRIPTION_DAYS = 30

type CheckoutUser = {
  id: string
  name: string | null
  email: string | null
  phone: string | null
}

function isPlanType(value: unknown): value is PlanType {
  return typeof value === 'string' && VALID_PLANS.includes(value as PlanType)
}

function subscriptionEndDate(start: Date): Date {
  return new Date(start.getTime() + SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000)
}

/**
 * POST /api/subscribe
 * Create a Razorpay order for a subscription.
 * In production the user identity always comes from the verified Supabase
 * access token, never from the request body.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const planType = body?.plan_type

    if (!isPlanType(planType)) {
      return NextResponse.json(
        { error: 'Invalid plan type. Must be: basic, pro, or gym' },
        { status: 400 }
      )
    }

    const isDevelopment = process.env.NODE_ENV === 'development'
    let user: CheckoutUser
    let supabase: SupabaseClient | null = null

    if (isDevelopment) {
      const developmentUser = body?.user as Record<string, unknown> | undefined

      if (
        !developmentUser ||
        typeof developmentUser !== 'object' ||
        (developmentUser.name !== null &&
          developmentUser.name !== undefined &&
          typeof developmentUser.name !== 'string') ||
        (developmentUser.phone !== null &&
          developmentUser.phone !== undefined &&
          typeof developmentUser.phone !== 'string')
      ) {
        return NextResponse.json(
          { error: 'Development checkout requires the signed-in user profile' },
          { status: 400 }
        )
      }

      const userId = body?.user_id
      if (typeof userId !== 'string' || !userId.trim()) {
        return NextResponse.json(
          { error: 'Missing required fields: plan_type and user_id' },
          { status: 400 }
        )
      }

      user = {
        id: userId,
        name: typeof developmentUser.name === 'string' ? developmentUser.name : null,
        email: typeof developmentUser.email === 'string' ? developmentUser.email : null,
        phone: typeof developmentUser.phone === 'string' ? developmentUser.phone : null,
      }

      if (
        !process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_') ||
        !process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith('rzp_test_')
      ) {
        return NextResponse.json(
          { error: 'Development checkout requires Razorpay test-mode keys' },
          { status: 503 }
        )
      }
    } else {
      const auth = await requireUser(request)
      supabase = auth.supabase

      const claimedUserId = body?.user_id
      if (claimedUserId !== undefined && claimedUserId !== auth.user.id) {
        return NextResponse.json(
          { error: 'You can only purchase a subscription for your own account.' },
          { status: 403 }
        )
      }

      const { data: databaseUser, error: userError } = await supabase
        .from('users')
        .select('id, name, email, phone')
        .eq('id', auth.user.id)
        .single()

      if (userError || !databaseUser) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }

      const { data: existingSub, error: existingError } = await supabase
        .from('subscriptions')
        .select('id, status')
        .eq('user_id', auth.user.id)
        .eq('status', 'active')
        .maybeSingle()

      if (existingError) {
        throw new ApiError(500, 'Could not check your current subscription.')
      }

      if (existingSub) {
        return NextResponse.json(
          { error: 'User already has an active subscription' },
          { status: 400 }
        )
      }

      user = databaseUser as CheckoutUser
    }

    const plan = getPlan(planType)

    if (!process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) {
      return NextResponse.json(
        { error: 'Razorpay public key is not configured on the server.' },
        { status: 503 }
      )
    }

    const order = await createSubscriptionOrder(planType, user.id)

    if (supabase) {
      const { error: pendingError } = await supabase.from('subscriptions').insert({
        user_id: user.id,
        plan_type: planType,
        status: 'pending',
        razorpay_order_id: order.id,
        qr_code: null,
        start_date: null,
        end_date: null,
      })

      if (pendingError) {
        console.error('Pending subscription creation error:', pendingError)

        const schemaMissing =
          pendingError.code === 'PGRST204' || pendingError.code === '42703'

        return NextResponse.json(
          {
            error: schemaMissing
              ? 'Subscription schema is missing payment columns. Run lib/migrations/2026-12-12-production-hardening.sql in Supabase.'
              : 'Could not initialize the subscription.',
          },
          { status: schemaMissing ? 503 : 500 }
        )
      }
    }

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      plan: {
        id: plan.id,
        name: plan.name,
        price: plan.price,
        mealsPerDay: plan.mealsPerDay,
      },
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    })
  } catch (error) {
    if (error instanceof ApiError) {
      return apiErrorResponse(error)
    }
    console.error('Create subscription order error:', error)
    return NextResponse.json(
      { error: 'Failed to create subscription order' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/subscribe
 * Verify a completed payment and activate the matching subscription. Repeated
 * callbacks are idempotent and return the already-active subscription.
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const razorpayOrderId = body?.razorpay_order_id
    const razorpayPaymentId = body?.razorpay_payment_id
    const razorpaySignature = body?.razorpay_signature
    const planType = body?.plan_type
    const claimedUserId = body?.user_id

    if (
      typeof razorpayOrderId !== 'string' ||
      !razorpayOrderId ||
      typeof razorpayPaymentId !== 'string' ||
      !razorpayPaymentId ||
      typeof razorpaySignature !== 'string' ||
      !razorpaySignature ||
      typeof claimedUserId !== 'string' ||
      !claimedUserId
    ) {
      return NextResponse.json(
        { error: 'Missing required payment verification fields' },
        { status: 400 }
      )
    }

    if (!isPlanType(planType)) {
      return NextResponse.json(
        { error: 'Invalid plan type. Must be: basic, pro, or gym' },
        { status: 400 }
      )
    }

    const { verifyPaymentSignature } = await import('@/lib/razorpay')

    let isValidSignature: boolean
    try {
      isValidSignature = verifyPaymentSignature(
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature
      )
    } catch {
      return NextResponse.json(
        { error: 'Payment verification is not configured on the server.' },
        { status: 503 }
      )
    }

    if (!isValidSignature) {
      return NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 })
    }

    const isDevelopment = process.env.NODE_ENV === 'development'

    if (isDevelopment) {
      const now = new Date()
      const subscriptionId = crypto.randomUUID()
      const plan = getPlan(planType)
      const qrCode = createSubscriptionQRCode(subscriptionId, claimedUserId, planType, SUBSCRIPTION_DAYS)

      return NextResponse.json({
        success: true,
        subscription: {
          id: subscriptionId,
          plan_type: planType,
          status: 'active',
          qr_code: qrCode,
          start_date: now.toISOString(),
          end_date: subscriptionEndDate(now).toISOString(),
        },
        payment: {
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          amount: plan.price,
          simulated: true,
        },
      })
    }

    const { user, supabase } = await requireUser(request)

    if (claimedUserId !== user.id) {
      return NextResponse.json(
        { error: 'You can only activate a subscription for your own account.' },
        { status: 403 }
      )
    }

    const { data: pending, error: lookupError } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('razorpay_order_id', razorpayOrderId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (lookupError) {
      throw new ApiError(500, 'Could not load the subscription order.')
    }

    if (!pending) {
      return NextResponse.json(
        { error: 'No subscription order found for this payment. Start checkout again.' },
        { status: 404 }
      )
    }

    if (pending.status === 'active') {
      return NextResponse.json({
        success: true,
        subscription: pending,
        payment: {
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: pending.razorpay_payment_id || razorpayPaymentId,
          amount: getPlan(pending.plan_type as PlanType).price,
        },
      })
    }

    if (pending.status !== 'pending' && pending.status !== 'failed') {
      return NextResponse.json(
        { error: `This subscription cannot be activated from status ${pending.status}.` },
        { status: 409 }
      )
    }

    const subscriptionPlan = isPlanType(pending.plan_type) ? pending.plan_type : planType
    const plan = getPlan(subscriptionPlan)
    const startDate = new Date()
    const endDate = subscriptionEndDate(startDate)
    const qrCode = createSubscriptionQRCode(
      pending.id,
      user.id,
      subscriptionPlan,
      SUBSCRIPTION_DAYS
    )

    const { data: activated, error: updateError } = await supabase
      .from('subscriptions')
      .update({
        status: 'active',
        qr_code: qrCode,
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
        activated_at: startDate.toISOString(),
        failure_reason: null,
      })
      .eq('id', pending.id)
      .select()
      .single()

    if (updateError || !activated) {
      console.error('Subscription activation error:', updateError)

      const { data: current } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('id', pending.id)
        .maybeSingle()

      if (current?.status === 'active') {
        return NextResponse.json({
          success: true,
          subscription: current,
          payment: {
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: current.razorpay_payment_id || razorpayPaymentId,
            amount: plan.price,
          },
        })
      }

      return NextResponse.json(
        { error: 'Failed to activate subscription record' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      subscription: activated,
      payment: {
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        amount: plan.price,
      },
    })
  } catch (error) {
    if (error instanceof ApiError) {
      return apiErrorResponse(error)
    }
    console.error('Payment verification error:', error)
    return NextResponse.json(
      { error: 'Failed to verify payment and create subscription' },
      { status: 500 }
    )
  }
}
