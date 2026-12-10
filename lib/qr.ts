import crypto from 'crypto'

// QR code data structure
export interface QRCodeData {
  subscriptionId: string
  userId: string
  planType: string
  issuedAt: number
  expiresAt: number
  nonce: string
}

// Generate a unique QR code string for subscription
export function generateQRCodeString(data: QRCodeData): string {
  // Create a compact, URL-safe string
  const payload = {
    sid: data.subscriptionId,
    uid: data.userId,
    plan: data.planType,
    iat: data.issuedAt,
    exp: data.expiresAt,
    nonce: data.nonce
  }
  
  // Encode as base64 URL-safe string
  const jsonString = JSON.stringify(payload)
  return Buffer.from(jsonString).toString('base64url')
}

// Parse QR code string back to data
export function parseQRCodeString(qrString: string): QRCodeData | null {
  try {
    const jsonString = Buffer.from(qrString, 'base64url').toString('utf-8')
    const payload = JSON.parse(jsonString)
    
    return {
      subscriptionId: payload.sid,
      userId: payload.uid,
      planType: payload.plan,
      issuedAt: payload.iat,
      expiresAt: payload.exp,
      nonce: payload.nonce
    }
  } catch {
    return null
  }
}

// Generate QR code for a new subscription
export function createSubscriptionQRCode(
  subscriptionId: string,
  userId: string,
  planType: string,
  durationDays: number = 30
): string {
  const now = Date.now()
  const nonce = crypto.randomBytes(8).toString('hex')
  
  return generateQRCodeString({
    subscriptionId,
    userId,
    planType,
    issuedAt: now,
    expiresAt: now + durationDays * 24 * 60 * 60 * 1000,
    nonce
  })
}

// Validate QR code (check expiration and format)
export function validateQRCode(qrString: string): { valid: boolean; data?: QRCodeData; error?: string } {
  const data = parseQRCodeString(qrString)
  
  if (!data) {
    return { valid: false, error: 'Invalid QR code format' }
  }
  
  const now = Date.now()
  
  if (now > data.expiresAt) {
    return { valid: false, error: 'QR code has expired' }
  }
  
  if (now < data.issuedAt) {
    return { valid: false, error: 'QR code not yet valid' }
  }
  
  return { valid: true, data }
}

// Generate QR code SVG (for frontend display)
export function generateQRCodeSVG(qrString: string, size: number = 200): string {
  // This is a placeholder - in production, use a proper QR code library
  // like 'qrcode' package to generate actual QR code SVG
  // For now, return a simple SVG with the data embedded
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" fill="white"/>
      <text x="${size/2}" y="${size/2 - 20}" text-anchor="middle" font-family="monospace" font-size="10" fill="#333">
        QR Code Data:
      </text>
      <text x="${size/2}" y="${size/2}" text-anchor="middle" font-family="monospace" font-size="8" fill="#666">
        ${qrString.substring(0, 50)}...
      </text>
      <text x="${size/2}" y="${size/2 + 20}" text-anchor="middle" font-family="monospace" font-size="8" fill="#999">
        Scan with MessMate app
      </text>
    </svg>
  `
}

// Subscription status types
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled' | 'expired' | 'pending'

// Check if subscription is currently active
export function isSubscriptionActive(
  status: SubscriptionStatus,
  expiresAt: number
): boolean {
  if (status !== 'active') return false
  return Date.now() < expiresAt
}

// Calculate days remaining in subscription
export function getDaysRemaining(expiresAt: number): number {
  const now = Date.now()
  if (now >= expiresAt) return 0
  return Math.ceil((expiresAt - now) / (24 * 60 * 60 * 1000))
}