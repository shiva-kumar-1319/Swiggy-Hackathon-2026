import type { PlanType } from './types/subscription'

export interface DevelopmentSubscription {
  id: string
  user_id: string
  plan_type: PlanType
  status: 'active' | 'picked_up' | 'delivered'
  qr_code: string
  start_date: string
  end_date: string
}

function isDevelopmentSubscription(value: unknown): value is DevelopmentSubscription {
  if (typeof value !== 'object' || value === null) return false

  const subscription = value as Record<string, unknown>
  return (
    typeof subscription.id === 'string' &&
    typeof subscription.user_id === 'string' &&
    ['basic', 'pro', 'gym'].includes(String(subscription.plan_type)) &&
    ['active', 'picked_up', 'delivered'].includes(String(subscription.status)) &&
    typeof subscription.qr_code === 'string' &&
    typeof subscription.start_date === 'string' &&
    typeof subscription.end_date === 'string'
  )
}

export function getDevelopmentSubscription(userId: string): DevelopmentSubscription | null {
  if (typeof window === 'undefined') return null

  const key = `messmate_dev_subscription:${userId}`
  const stored = localStorage.getItem(key)
  if (!stored) return null

  let subscription: unknown
  try {
    subscription = JSON.parse(stored)
  } catch {
    throw new Error('Saved development subscription is invalid. Clear this site’s local storage and try again.')
  }

  if (!isDevelopmentSubscription(subscription) || subscription.user_id !== userId) {
    throw new Error('Saved development subscription is invalid. Clear this site’s local storage and try again.')
  }

  return subscription
}

export function saveDevelopmentSubscription(subscription: DevelopmentSubscription): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(
      `messmate_dev_subscription:${subscription.user_id}`,
      JSON.stringify(subscription)
    )
  }
}
