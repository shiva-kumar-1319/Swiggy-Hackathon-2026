import crypto from 'crypto'

export const ORDER_PICKUP_TOKEN_PREFIX = 'MMO1'
export const ORDER_PICKUP_TOKEN_TTL_MS = 12 * 60 * 60 * 1000

const DEV_FALLBACK_SECRET = crypto.randomBytes(32)
let warnedAboutDevSecret = false

export class OrderQrConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OrderQrConfigError'
  }
}

function getSecret(): Buffer {
  const candidates = [
    process.env.ORDER_QR_SECRET,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  ]

  if (process.env.NODE_ENV !== 'production') {
    candidates.push(process.env.RAZORPAY_KEY_SECRET)
  }

  const configured = candidates.find((value) => Boolean(value && value.trim()))

  if (configured) {
    if (process.env.NODE_ENV === 'production' && configured.trim().length < 16) {
      throw new OrderQrConfigError(
        'ORDER_QR_SECRET must be at least 16 characters in production.'
      )
    }
    return Buffer.from(configured.trim(), 'utf8')
  }

  if (process.env.NODE_ENV === 'production') {
    throw new OrderQrConfigError(
      'ORDER_QR_SECRET (or SUPABASE_SERVICE_ROLE_KEY) must be configured in production to sign pickup QR codes.'
    )
  }

  if (!warnedAboutDevSecret) {
    warnedAboutDevSecret = true
    console.warn(
      '[orders] No ORDER_QR_SECRET configured. Using an ephemeral development secret; pickup QR codes will stop working after a server restart.'
    )
  }

  return DEV_FALLBACK_SECRET
}

function sign(payload: string): string {
  return crypto
    .createHmac('sha256', getSecret())
    .update(`${ORDER_PICKUP_TOKEN_PREFIX}.${payload}`)
    .digest('base64url')
}

export function createOrderPickupToken(orderId: string, now: number = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ o: orderId, e: now + ORDER_PICKUP_TOKEN_TTL_MS })
  ).toString('base64url')

  return `${ORDER_PICKUP_TOKEN_PREFIX}.${payload}.${sign(payload)}`
}

export type VerifiedPickupToken = {
  orderId: string
  expiresAt: number
}

export function verifyOrderPickupToken(
  token: string,
  now: number = Date.now()
): VerifiedPickupToken | null {
  if (typeof token !== 'string') return null

  const parts = token.trim().split('.')
  if (parts.length !== 3 || parts[0] !== ORDER_PICKUP_TOKEN_PREFIX) return null

  const [, payload, signature] = parts
  const expected = sign(payload)
  const providedBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      o?: unknown
      e?: unknown
    }

    if (
      typeof decoded.o !== 'string' ||
      decoded.o.length === 0 ||
      decoded.o.length > 64 ||
      typeof decoded.e !== 'number' ||
      !Number.isFinite(decoded.e) ||
      decoded.e <= now
    ) {
      return null
    }

    return { orderId: decoded.o, expiresAt: decoded.e }
  } catch {
    return null
  }
}
