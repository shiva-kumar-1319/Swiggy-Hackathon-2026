/**
 * Subscription type definitions
 * Matches the Supabase subscriptions table schema
 */

export type SubscriptionStatus = 'pending' | 'active' | 'picked_up' | 'delivered' | 'cancelled' | 'expired'
export type PlanType = 'basic' | 'pro' | 'gym'

export interface Subscription {
  id: string
  user_id: string
  plan_type: PlanType
  status: SubscriptionStatus
  qr_code: string | null
  start_date: string
  end_date: string
  razorpay_order_id: string | null
  razorpay_payment_id: string | null
  created_at: string
}

export interface SubscriptionWithUser extends Subscription {
  users: {
    id: string
    name: string
    phone: string
    hostel_block: string
  }
}