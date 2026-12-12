import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createSubscriptionOrder, verifyPaymentSignature } from '@/lib/razorpay'
import { POST, PUT } from '@/app/api/subscribe/route'

const mocks = vi.hoisted(() => ({
  from: vi.fn(() => {
    throw new Error('Development checkout must not access Supabase')
  }),
  createSubscriptionOrder: vi.fn(),
  verifyPaymentSignature: vi.fn()
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ from: mocks.from }))
}))

vi.mock('@/lib/razorpay', () => ({
  createSubscriptionOrder: mocks.createSubscriptionOrder,
  getPlan: (planId: 'basic' | 'pro' | 'gym') => ({
    id: planId,
    name: planId === 'gym' ? 'Gym' : planId === 'pro' ? 'Pro' : 'Basic',
    price: planId === 'gym' ? 2999 : planId === 'pro' ? 2499 : 1999,
    mealsPerDay: planId === 'basic' ? 2 : 3
  }),
  verifyPaymentSignature: mocks.verifyPaymentSignature
}))

function request(method: 'POST' | 'PUT', body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/subscribe', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

describe('Development subscription checkout routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_server')
    vi.stubEnv('NEXT_PUBLIC_RAZORPAY_KEY_ID', 'rzp_test_public')
    mocks.createSubscriptionOrder.mockResolvedValue({
      id: 'order_test',
      amount: 249900,
      currency: 'INR'
    })
    mocks.verifyPaymentSignature.mockReturnValue(true)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('creates a Razorpay test order from the local development profile', async () => {
    const response = await POST(request('POST', {
      plan_type: 'pro',
      user_id: 'local-user-id',
      user: { name: 'Test Student', phone: '+919876543210' }
    }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.user).toEqual({
      id: 'local-user-id',
      name: 'Test Student',
      email: null,
      phone: '+919876543210'
    })
    expect(body.order_id).toBe('order_test')
    expect(createSubscriptionOrder).toHaveBeenCalledWith('pro', 'local-user-id')
    expect(mocks.from).not.toHaveBeenCalled()
  })

  it('refuses development checkout when either payment key is not test-mode', async () => {
    vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_live_server')

    const response = await POST(request('POST', {
      plan_type: 'pro',
      user_id: 'local-user-id',
      user: { name: 'Test Student', phone: '+919876543210' }
    }))
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body.error).toContain('test-mode keys')
    expect(createSubscriptionOrder).not.toHaveBeenCalled()
  })

  it('returns a verified demo subscription without writing to Supabase', async () => {
    const response = await PUT(request('PUT', {
      razorpay_order_id: 'order_test',
      razorpay_payment_id: 'payment_test',
      razorpay_signature: 'valid-test-signature',
      plan_type: 'gym',
      user_id: 'local-user-id'
    }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.subscription.plan_type).toBe('gym')
    expect(body.subscription.status).toBe('active')
    expect(body.subscription.qr_code).toBeTruthy()
    expect(verifyPaymentSignature).toHaveBeenCalledWith(
      'order_test',
      'payment_test',
      'valid-test-signature'
    )
    expect(mocks.from).not.toHaveBeenCalled()
  })
})
