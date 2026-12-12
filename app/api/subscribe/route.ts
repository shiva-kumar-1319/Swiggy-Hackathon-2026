import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createSubscriptionOrder, getPlan, type PlanType } from '@/lib/razorpay'
import { createSubscriptionQRCode } from '@/lib/qr'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * POST /api/subscribe
 * Create a Razorpay order for subscription
 * Body: { plan_type: 'basic' | 'pro' | 'gym', user_id: string }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { plan_type, user_id } = body

    // Validate required fields
    if (!plan_type || !user_id) {
      return NextResponse.json(
        { error: 'Missing required fields: plan_type and user_id' },
        { status: 400 }
      )
    }

    // Validate plan type
    const validPlans: PlanType[] = ['basic', 'pro', 'gym']
    if (!validPlans.includes(plan_type)) {
      return NextResponse.json(
        { error: 'Invalid plan type. Must be: basic, pro, or gym' },
        { status: 400 }
      )
    }

    let user: { id: string; name: string | null; email: string | null; phone: string | null }
    if (process.env.NODE_ENV === 'development') {
      const developmentUser = body.user
      if (
        !developmentUser ||
        developmentUser.name !== null && typeof developmentUser.name !== 'string' ||
        developmentUser.phone !== null && typeof developmentUser.phone !== 'string'
      ) {
        return NextResponse.json(
          { error: 'Development checkout requires the signed-in user profile' },
          { status: 400 }
        )
      }

      user = {
        id: user_id,
        name: developmentUser.name,
        email: typeof developmentUser.email === 'string' ? developmentUser.email : null,
        phone: developmentUser.phone
      }
    } else {
      const { data: databaseUser, error: userError } = await supabase
        .from('users')
        .select('id, name, email, phone')
        .eq('id', user_id)
        .single()

      if (userError || !databaseUser) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }

      const { data: existingSub } = await supabase
        .from('subscriptions')
        .select('id, status')
        .eq('user_id', user_id)
        .eq('status', 'active')
        .single()

      if (existingSub) {
        return NextResponse.json(
          { error: 'User already has an active subscription' },
          { status: 400 }
        )
      }

      user = databaseUser
    }

    if (
      process.env.NODE_ENV === 'development' &&
      (!process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_') ||
        !process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith('rzp_test_'))
    ) {
      return NextResponse.json(
        { error: 'Development checkout requires Razorpay test-mode keys' },
        { status: 503 }
      )
    }

    // Create Razorpay order
    const plan = getPlan(plan_type)
    const order = await createSubscriptionOrder(plan_type, user_id)

    // Return order details for frontend to open Razorpay checkout
    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      plan: {
        id: plan.id,
        name: plan.name,
        price: plan.price,
        mealsPerDay: plan.mealsPerDay
      },
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone
      },
      key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID
    })
  } catch (error) {
    console.error('Create subscription order error:', error)
    return NextResponse.json(
      { error: 'Failed to create subscription order' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/subscribe
 * Handle payment success - create subscription record after payment verification
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, plan_type, user_id }
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { 
      razorpay_order_id, 
      razorpay_payment_id, 
      razorpay_signature,
      plan_type,
      user_id 
    } = body

    // Validate required fields
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !plan_type || !user_id) {
      return NextResponse.json(
        { error: 'Missing required payment verification fields' },
        { status: 400 }
      )
    }

    const validPlans: PlanType[] = ['basic', 'pro', 'gym']
    if (!validPlans.includes(plan_type)) {
      return NextResponse.json(
        { error: 'Invalid plan type. Must be: basic, pro, or gym' },
        { status: 400 }
      )
    }

    // Verify payment signature
    const { verifyPaymentSignature } = await import('@/lib/razorpay')
    const isValidSignature = verifyPaymentSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    )

    if (!isValidSignature) {
      return NextResponse.json(
        { error: 'Invalid payment signature' },
        { status: 400 }
      )
    }

    // Get plan details
    const plan = getPlan(plan_type as PlanType)
    
    // Calculate subscription dates
    const startDate = new Date()
    const endDate = new Date()
    endDate.setMonth(endDate.getMonth() + 1) // 1 month subscription

    // Generate QR code for subscription
    const subscriptionId = crypto.randomUUID()
    const qrCode = createSubscriptionQRCode(
      subscriptionId,
      user_id,
      plan_type,
      30 // 30 days
    )

    if (process.env.NODE_ENV === 'development') {
      return NextResponse.json({
        success: true,
        subscription: {
          id: subscriptionId,
          plan_type,
          status: 'active',
          qr_code: qrCode,
          start_date: startDate.toISOString(),
          end_date: endDate.toISOString()
        },
        payment: {
          razorpay_order_id,
          razorpay_payment_id,
          amount: plan.price
        }
      })
    }

    // Create subscription record in database
    const { data: subscription, error: subError } = await supabase
      .from('subscriptions')
      .insert({
        id: subscriptionId,
        user_id,
        plan_type,
        status: 'active',
        qr_code: qrCode,
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString()
      })
      .select()
      .single()

    if (subError) {
      console.error('Subscription creation error:', subError)
      return NextResponse.json(
        { error: 'Failed to create subscription record' },
        { status: 500 }
      )
    }

    // Update user profile with subscription info
    await supabase
      .from('users')
      .update({ 
        // Could add subscription_id reference if needed
      })
      .eq('id', user_id)

    return NextResponse.json({
      success: true,
      subscription: {
        id: subscription.id,
        plan_type: subscription.plan_type,
        status: subscription.status,
        qr_code: subscription.qr_code,
        start_date: subscription.start_date,
        end_date: subscription.end_date
      },
      payment: {
        razorpay_order_id,
        razorpay_payment_id,
        amount: plan.price
      }
    })
  } catch (error) {
    console.error('Payment verification error:', error)
    return NextResponse.json(
      { error: 'Failed to verify payment and create subscription' },
      { status: 500 }
    )
  }
}