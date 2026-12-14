import Razorpay from 'razorpay'
import crypto from 'crypto'

// Subscription plan types
export type PlanType = 'basic' | 'pro' | 'gym'

// Subscription plan configuration
export interface SubscriptionPlan {
  id: PlanType
  name: string
  price: number // in INR
  mealsPerDay: number
  description: string
  features: string[]
  popular?: boolean
}

// Razorpay order response
export interface RazorpayOrderResponse {
  id: string
  entity: string
  amount: number
  amount_paid: number
  amount_due: number
  currency: string
  receipt: string
  status: string
  attempts: number
  notes: Record<string, string>
  created_at: number
}

// Razorpay payment response (from frontend)
export interface RazorpayPaymentResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

// Webhook event types
export type WebhookEvent = 
  | 'payment.captured'
  | 'payment.failed'
  | 'order.paid'
  | 'subscription.charged'
  | 'subscription.completed'

// Webhook payload
export interface RazorpayWebhookPayload {
  event: WebhookEvent
  payload: {
    payment: {
      entity: {
        id: string
        order_id: string
        amount: number
        currency: string
        status: string
        method: string
        captured: boolean
        created_at: number
        signature?: string
        error_code?: string
        error_description?: string
      }
    }
    subscription?: {
      entity: {
        id: string
        status: string
      }
    }
  }
}

// Initialize Razorpay client (server-side only)
let razorpayInstance: Razorpay | null = null

export function getRazorpayInstance(): Razorpay {
  if (!razorpayInstance) {
    const keyId = process.env.RAZORPAY_KEY_ID
    const keySecret = process.env.RAZORPAY_KEY_SECRET
    
    if (!keyId || !keySecret) {
      throw new Error('Razorpay credentials not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET')
    }
    
    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret
    })
  }
  return razorpayInstance
}

// Subscription plans configuration
export const SUBSCRIPTION_PLANS: Record<PlanType, SubscriptionPlan> = {
  basic: {
    id: 'basic',
    name: 'Basic',
    price: 1999,
    mealsPerDay: 2,
    description: 'Perfect for light eaters',
    features: [
      '2 meals per day (Lunch + Dinner)',
      'Access to all vegetarian meals',
      'Standard delivery slots',
      'Meal rating & feedback',
      'Pause subscription anytime'
    ]
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    price: 2499,
    mealsPerDay: 3,
    description: 'Most popular - full day meals',
    features: [
      '3 meals per day (Breakfast + Lunch + Dinner)',
      'Access to veg & non-veg meals',
      'Priority delivery slots',
      'Nutrition tracking',
      'Pause subscription anytime',
      'Weekly meal planning'
    ],
    popular: true
  },
  gym: {
    id: 'gym',
    name: 'Gym',
    price: 2999,
    mealsPerDay: 3,
    description: 'High-protein focus for fitness',
    features: [
      '3 high-protein meals per day',
      'Custom macro tracking (Protein/Carbs/Fat)',
      'Gym-focused meal curation',
      'Priority delivery slots',
      'Nutritionist consultation (monthly)',
      'Supplement recommendations',
      'Body composition tracking'
    ]
  }
}

// Get plan by ID
export function getPlan(planId: PlanType): SubscriptionPlan {
  return SUBSCRIPTION_PLANS[planId]
}

// Get all plans as array
export function getAllPlans(): SubscriptionPlan[] {
  return Object.values(SUBSCRIPTION_PLANS)
}

/**
 * Create a Razorpay order for subscription
 * Amount should be in paise (INR * 100)
 */
export async function createSubscriptionOrder(
  planId: PlanType,
  userId: string,
  receipt?: string
): Promise<RazorpayOrderResponse> {
  const razorpay = getRazorpayInstance()
  const plan = getPlan(planId)
  
  const orderOptions = {
    amount: plan.price * 100, // Convert to paise
    currency: 'INR',
    receipt: receipt || `sub_${planId}_${userId}_${Date.now()}`,
    notes: {
      plan_id: planId,
      user_id: userId,
      plan_name: plan.name,
      meals_per_day: plan.mealsPerDay.toString()
    }
  }
  
  const order = await razorpay.orders.create(orderOptions)
  return order as RazorpayOrderResponse
}

/**
 * Verify Razorpay payment signature
 * Returns true if signature is valid
 */
export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET

  if (!keySecret) {
    throw new Error('Razorpay key secret not configured')
  }

  const generatedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')

  return timingSafeEqualHex(generatedSignature, signature)
}

function timingSafeEqualHex(expected: string, provided: string): boolean {
  const expectedBuffer = Buffer.from(expected, 'utf8')
  const providedBuffer = Buffer.from(provided, 'utf8')

  if (expectedBuffer.length !== providedBuffer.length) return false
  return crypto.timingSafeEqual(expectedBuffer, providedBuffer)
}

/**
 * Verify webhook signature. Webhooks are always verified, in every environment.
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET

  if (!webhookSecret) {
    throw new Error(
      'RAZORPAY_WEBHOOK_SECRET is not configured. Add it to the deployment environment before accepting webhooks.'
    )
  }

  const generatedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex')

  return timingSafeEqualHex(generatedSignature, signature)
}

// Client-side configuration (for frontend). Never falls back to a hardcoded key.
export const RAZORPAY_CLIENT_CONFIG = {
  key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
  currency: 'INR',
  name: 'MessMate',
  description: 'Hostel Mess Replacement Subscription',
  image: '/logo.png', // Add your logo
  theme: {
    color: '#FC8019'
  }
}

interface RazorpayError {
  code: string
  description: string
  field?: string
  reason?: string
}

// Generate options for Razorpay checkout (frontend)
export function getCheckoutOptions(
  orderId: string,
  amount: number,
  planName: string,
  userName: string,
  userEmail: string,
  userPhone: string,
  onSuccess: (response: RazorpayPaymentResponse) => void,
  onError: (error: RazorpayError) => void
) {
  return {
    ...RAZORPAY_CLIENT_CONFIG,
    key: RAZORPAY_CLIENT_CONFIG.key_id,
    order_id: orderId,
    amount: amount,
    prefill: {
      name: userName,
      email: userEmail,
      contact: userPhone
    },
    notes: {
      plan_name: planName
    },
    handler: onSuccess,
    modal: {
      ondismiss: () => onError({ code: 'PAYMENT_CANCELLED', description: 'Payment cancelled by user' })
    }
  }
}