import { describe, it, expect, vi } from 'vitest'
import { 
  SUBSCRIPTION_PLANS, 
  getPlan, 
  getAllPlans, 
  createSubscriptionOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '@/lib/razorpay'
import { 
  createSubscriptionQRCode, 
  parseQRCodeString, 
  validateQRCode, 
  generateQRCodeSVG,
  generateQRCodeString,
  isSubscriptionActive,
  getDaysRemaining,
  type QRCodeData,
} from '@/lib/qr'

// Mock environment variables
vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_exampleonly')
vi.stubEnv('RAZORPAY_KEY_SECRET', 'unit_test_only_not_a_real_key')
vi.stubEnv('NEXT_PUBLIC_RAZORPAY_KEY_ID', 'rzp_test_exampleonly')
vi.stubEnv('NODE_ENV', 'development')

// Mock Razorpay at top level
vi.mock('razorpay', () => {
  // Create a mock that returns different amounts based on the plan in notes
  interface RazorpayOrderOptions {
    notes?: Record<string, string>
    receipt?: string
    amount?: number
    currency?: string
  }
  
  const mockRazorpayOrdersCreate = vi.fn().mockImplementation((options: RazorpayOrderOptions) => {
    const planId = options?.notes?.plan_id || 'basic'
    const amounts: Record<string, number> = {
      basic: 199900,
      pro: 249900,
      gym: 299900
    }
    const amount = amounts[planId] || 199900
    
    return Promise.resolve({
      id: `order_${planId}_test123`,
      entity: 'order',
      amount,
      amount_paid: 0,
      amount_due: amount,
      currency: 'INR',
      receipt: options?.receipt || `receipt_${planId}_test`,
      status: 'created',
      attempts: 0,
      notes: options?.notes || { plan_id: planId, user_id: 'user_123' },
      created_at: Date.now()
    })
  })

  // Create a proper constructor function that can be called with `new`
  function MockRazorpay(
    this: { config: { key_id: string; key_secret: string }; orders: { create: typeof mockRazorpayOrdersCreate } },
    config: { key_id: string; key_secret: string }
  ) {
    this.config = config
    this.orders = {
      create: mockRazorpayOrdersCreate
    }
  }

  return { default: MockRazorpay }
})

// Use real crypto module for signature verification tests
// (vi.mock for built-in modules with default imports can be tricky)

// Mock Supabase
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis()
    })),
    auth: {
      getSession: vi.fn(),
      signOut: vi.fn()
    }
  }))
}))

describe('Subscription Plans', () => {
  describe('SUBSCRIPTION_PLANS configuration', () => {
    it('should have three plans: basic, pro, gym', () => {
      expect(Object.keys(SUBSCRIPTION_PLANS)).toEqual(['basic', 'pro', 'gym'])
    })

    it('should have correct basic plan configuration', () => {
      const basic = SUBSCRIPTION_PLANS.basic
      expect(basic.id).toBe('basic')
      expect(basic.name).toBe('Basic')
      expect(basic.price).toBe(1999)
      expect(basic.mealsPerDay).toBe(2)
      expect(basic.features).toContain('2 meals per day (Lunch + Dinner)')
    })

    it('should have correct pro plan configuration', () => {
      const pro = SUBSCRIPTION_PLANS.pro
      expect(pro.id).toBe('pro')
      expect(pro.name).toBe('Pro')
      expect(pro.price).toBe(2499)
      expect(pro.mealsPerDay).toBe(3)
      expect(pro.popular).toBe(true)
    })

    it('should have correct gym plan configuration', () => {
      const gym = SUBSCRIPTION_PLANS.gym
      expect(gym.id).toBe('gym')
      expect(gym.name).toBe('Gym')
      expect(gym.price).toBe(2999)
      expect(gym.mealsPerDay).toBe(3)
      expect(gym.features).toContain('3 high-protein meals per day')
    })
  })

  describe('getPlan', () => {
    it('should return correct plan for valid plan type', () => {
      const plan = getPlan('basic')
      expect(plan.id).toBe('basic')
      expect(plan.price).toBe(1999)
    })

    it('should return correct plan for pro', () => {
      const plan = getPlan('pro')
      expect(plan.id).toBe('pro')
      expect(plan.price).toBe(2499)
    })

    it('should return correct plan for gym', () => {
      const plan = getPlan('gym')
      expect(plan.id).toBe('gym')
      expect(plan.price).toBe(2999)
    })
  })

  describe('getAllPlans', () => {
    it('should return all plans as array', () => {
      const plans = getAllPlans()
      expect(plans).toHaveLength(3)
      expect(plans.map(p => p.id)).toEqual(['basic', 'pro', 'gym'])
    })
  })
})

describe('Razorpay Utilities', () => {
  describe('createSubscriptionOrder', () => {
    it('should create order with correct amount in paise', async () => {
      const order = await createSubscriptionOrder('basic', 'user_123')
      
      expect(order.id).toBe('order_basic_test123')
      expect(order.amount).toBe(199900)
      expect(order.currency).toBe('INR')
      expect(order.notes.plan_id).toBe('basic')
      expect(order.notes.user_id).toBe('user_123')
    })

    it('should create order with pro plan amount', async () => {
      const order = await createSubscriptionOrder('pro', 'user_456')
      
      expect(order.amount).toBe(249900)
    })

    it('should create order with gym plan amount', async () => {
      const order = await createSubscriptionOrder('gym', 'user_789')
      
      expect(order.amount).toBe(299900)
    })
  })

  describe('verifyPaymentSignature', () => {
    it('should return true for valid signature', async () => {
      // Compute the expected signature using real crypto
      const crypto = await import('crypto')
      const keySecret = process.env.RAZORPAY_KEY_SECRET || 'unit_test_only_not_a_real_key'
      const expectedSignature = crypto.createHmac('sha256', keySecret)
        .update('order_123|pay_456')
        .digest('hex')
      
      const result = verifyPaymentSignature('order_123', 'pay_456', expectedSignature)
      expect(result).toBe(true)
    })

    it('should return false for invalid signature', () => {
      const result = verifyPaymentSignature('order_123', 'pay_456', 'invalid_signature')
      expect(result).toBe(false)
    })
  })

  describe('verifyWebhookSignature', () => {
    it('verifies webhook signatures in every environment', async () => {
      const crypto = await import('crypto')
      const secret = 'webhook_test_secret'
      vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', secret)

      const expected = crypto
        .createHmac('sha256', secret)
        .update('payload')
        .digest('hex')

      expect(verifyWebhookSignature('payload', expected)).toBe(true)
      expect(verifyWebhookSignature('payload', 'bad-signature')).toBe(false)
    })

    it('refuses to skip verification when no webhook secret is configured', () => {
      vi.stubEnv('NODE_ENV', 'development')
      vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', '')

      expect(() => verifyWebhookSignature('payload', 'any_signature')).toThrow(
        'RAZORPAY_WEBHOOK_SECRET'
      )

      vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', 'unit_test_only_not_a_real_key')
    })
  })
})

describe('QR Code Generation', () => {
  describe('createSubscriptionQRCode', () => {
    it('should generate a valid QR code string', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro', 30)
      
      expect(typeof qrString).toBe('string')
      expect(qrString.length).toBeGreaterThan(0)
    })

    it('should generate parsable QR code with correct data', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro', 30)
      const parsed = parseQRCodeString(qrString)
      
      expect(parsed).not.toBeNull()
      expect(parsed!.subscriptionId).toBe('sub_123')
      expect(parsed!.userId).toBe('user_456')
      expect(parsed!.planType).toBe('pro')
      expect(parsed!.issuedAt).toBeDefined()
      expect(parsed!.expiresAt).toBeGreaterThan(parsed!.issuedAt)
      expect(parsed!.nonce).toBeDefined()
    })

    it('should set correct expiration (30 days default)', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro')
      const parsed = parseQRCodeString(qrString)!
      
      const expectedExpiry = parsed.issuedAt + 30 * 24 * 60 * 60 * 1000
      expect(parsed.expiresAt).toBe(expectedExpiry)
    })
  })

  describe('parseQRCodeString', () => {
    it('should parse valid QR code string', () => {
      const data: QRCodeData = {
        subscriptionId: 'sub_123',
        userId: 'user_456',
        planType: 'pro',
        issuedAt: Date.now(),
        expiresAt: Date.now() + 86400000,
        nonce: 'abcdef12'
      }
      const qrString = generateQRCodeString(data)
      const parsed = parseQRCodeString(qrString)
      
      expect(parsed).not.toBeNull()
      expect(parsed!.subscriptionId).toBe('sub_123')
      expect(parsed!.userId).toBe('user_456')
      expect(parsed!.planType).toBe('pro')
    })

    it('should return null for invalid base64', () => {
      const parsed = parseQRCodeString('invalid!!')
      expect(parsed).toBeNull()
    })

    it('should return null for invalid JSON', () => {
      const invalidBase64 = Buffer.from('not json').toString('base64url')
      const parsed = parseQRCodeString(invalidBase64)
      expect(parsed).toBeNull()
    })
  })

  describe('validateQRCode', () => {
    it('should return valid for non-expired QR code', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro', 30)
      const result = validateQRCode(qrString)
      
      expect(result.valid).toBe(true)
      expect(result.data).toBeDefined()
      expect(result.error).toBeUndefined()
    })

    it('should return invalid for expired QR code', () => {
      const data: QRCodeData = {
        subscriptionId: 'sub_123',
        userId: 'user_456',
        planType: 'pro',
        issuedAt: Date.now() - 86400000,
        expiresAt: Date.now() - 1000,
        nonce: 'abcdef12'
      }
      const qrString = generateQRCodeString(data)
      const result = validateQRCode(qrString)
      
      expect(result.valid).toBe(false)
      expect(result.error).toBe('QR code has expired')
    })

    it('should return invalid for future-dated QR code', () => {
      const data: QRCodeData = {
        subscriptionId: 'sub_123',
        userId: 'user_456',
        planType: 'pro',
        issuedAt: Date.now() + 86400000,
        expiresAt: Date.now() + 2 * 86400000,
        nonce: 'abcdef12'
      }
      const qrString = generateQRCodeString(data)
      const result = validateQRCode(qrString)
      
      expect(result.valid).toBe(false)
      expect(result.error).toBe('QR code not yet valid')
    })

    it('should return invalid for malformed QR code', () => {
      const result = validateQRCode('invalid!!')
      expect(result.valid).toBe(false)
      expect(result.error).toBe('Invalid QR code format')
    })
  })

  describe('generateQRCodeSVG', () => {
    it('should generate SVG string', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro')
      const svg = generateQRCodeSVG(qrString, 200)
      
      expect(svg).toContain('<svg')
      expect(svg).toContain('width="200"')
      expect(svg).toContain('height="200"')
      expect(svg).toContain('QR Code')
    })

    it('should accept custom size', () => {
      const qrString = createSubscriptionQRCode('sub_123', 'user_456', 'pro')
      const svg = generateQRCodeSVG(qrString, 300)
      
      expect(svg).toContain('width="300"')
      expect(svg).toContain('height="300"')
    })
  })
})

describe('Subscription Status Utilities', () => {
  describe('isSubscriptionActive', () => {
    it('should return true for active non-expired subscription', () => {
      const result = isSubscriptionActive('active', Date.now() + 86400000)
      expect(result).toBe(true)
    })

    it('should return false for expired active subscription', () => {
      const result = isSubscriptionActive('active', Date.now() - 1000)
      expect(result).toBe(false)
    })

    it('should return false for paused subscription', () => {
      const result = isSubscriptionActive('paused', Date.now() + 86400000)
      expect(result).toBe(false)
    })

    it('should return false for cancelled subscription', () => {
      const result = isSubscriptionActive('cancelled', Date.now() + 86400000)
      expect(result).toBe(false)
    })

    it('should return false for expired subscription', () => {
      const result = isSubscriptionActive('expired', Date.now() + 86400000)
      expect(result).toBe(false)
    })

    it('should return false for pending subscription', () => {
      const result = isSubscriptionActive('pending', Date.now() + 86400000)
      expect(result).toBe(false)
    })
  })

  describe('getDaysRemaining', () => {
    it('should return correct days remaining', () => {
      const expiresAt = Date.now() + 5 * 24 * 60 * 60 * 1000
      const days = getDaysRemaining(expiresAt)
      expect(days).toBe(5)
    })

    it('should return 0 for expired subscription', () => {
      const expiresAt = Date.now() - 1000
      const days = getDaysRemaining(expiresAt)
      expect(days).toBe(0)
    })

    it('should return 1 for less than a day remaining', () => {
      const expiresAt = Date.now() + 12 * 60 * 60 * 1000
      const days = getDaysRemaining(expiresAt)
      expect(days).toBe(1)
    })
  })
})

describe('Subscription Plans - Edge Cases', () => {
  it('should have all required fields for each plan', () => {
    const plans = getAllPlans()
    for (const plan of plans) {
      expect(plan.id).toBeDefined()
      expect(plan.name).toBeDefined()
      expect(plan.price).toBeGreaterThan(0)
      expect(plan.mealsPerDay).toBeGreaterThan(0)
      expect(plan.description).toBeDefined()
      expect(Array.isArray(plan.features)).toBe(true)
      expect(plan.features.length).toBeGreaterThan(0)
    }
  })

  it('should have increasing prices from basic to gym', () => {
    const basic = getPlan('basic')
    const pro = getPlan('pro')
    const gym = getPlan('gym')
    
    expect(basic.price).toBeLessThan(pro.price)
    expect(pro.price).toBeLessThan(gym.price)
  })

  it('should have increasing meals per day from basic to pro', () => {
    const basic = getPlan('basic')
    const pro = getPlan('pro')
    const gym = getPlan('gym')
    
    expect(basic.mealsPerDay).toBeLessThanOrEqual(pro.mealsPerDay)
    expect(pro.mealsPerDay).toBeLessThanOrEqual(gym.mealsPerDay)
  })
})