import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ORDER_PICKUP_TOKEN_PREFIX,
  OrderQrConfigError,
  createOrderPickupToken,
  verifyOrderPickupToken,
} from '@/lib/orderQr'

const secret = 'order-qr-test-secret-with-enough-length'

describe('signed order pickup tokens', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('round-trips an order id and expiry', () => {
    vi.stubEnv('ORDER_QR_SECRET', secret)
    const now = Date.now()
    const token = createOrderPickupToken('MM-ABCD1234', now)

    expect(token.startsWith(`${ORDER_PICKUP_TOKEN_PREFIX}.`)).toBe(true)
    expect(verifyOrderPickupToken(token, now + 1000)).toEqual({
      orderId: 'MM-ABCD1234',
      expiresAt: now + 12 * 60 * 60 * 1000,
    })
  })

  it('rejects tampered payloads and signatures', () => {
    vi.stubEnv('ORDER_QR_SECRET', secret)
    const token = createOrderPickupToken('MM-1234ABCD')
    const [prefix, payload, signature] = token.split('.')

    const tamperedPayload = Buffer.from(
      JSON.stringify({ o: 'MM-OTHER', e: Date.now() + 60_000 })
    ).toString('base64url')
    const tamperedSignature = `${signature.slice(0, -1)}X`

    expect(verifyOrderPickupToken(`${prefix}.${tamperedPayload}.${signature}`)).toBeNull()
    expect(verifyOrderPickupToken(`${prefix}.${payload}.${tamperedSignature}`)).toBeNull()
    expect(verifyOrderPickupToken('not-a-token')).toBeNull()
  })

  it('rejects expired tokens', () => {
    vi.stubEnv('ORDER_QR_SECRET', secret)
    const issuedAt = Date.now() - 13 * 60 * 60 * 1000
    const token = createOrderPickupToken('MM-EXPIRED', issuedAt)

    expect(verifyOrderPickupToken(token, Date.now())).toBeNull()
  })

  it('refuses to sign in production without a configured secret', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('ORDER_QR_SECRET', '')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

    expect(() => createOrderPickupToken('MM-1234')).toThrow(OrderQrConfigError)
  })
})
