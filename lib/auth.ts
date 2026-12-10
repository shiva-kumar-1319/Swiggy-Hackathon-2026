import { supabase } from './supabase'
import type { User } from './supabase'

// Session type for auth
export type Session = {
  user: { id: string; phone: string }
  access_token: string
  expires_at: number
}

// Mock OTP store for development mode (replaces Twilio)
// In production, replace with actual Twilio/Supabase SMS provider
const mockOTPStore = new Map<string, { code: string; expiresAt: number }>()

// Export for testing purposes
export function __clearMockOTPStore(): void {
  mockOTPStore.clear()
}

export function __getMockOTPStore(): Map<string, { code: string; expiresAt: number }> {
  return mockOTPStore
}

// Development mode flag - set to false in production
function isDevMode(): boolean {
  return process.env.NODE_ENV === 'development'
}

/**
 * Send OTP to phone number
 * Uses mock store in development, Supabase Auth in production
 */
export async function sendOTP(phone: string): Promise<{ success: boolean; error?: string }> {
  // Normalize phone number to E.164 format
  const normalizedPhone = normalizePhone(phone)
  
  if (!normalizedPhone) {
    return { success: false, error: 'Invalid phone number format' }
  }

  if (isDevMode()) {
    // Generate 6-digit OTP for development
    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = Date.now() + 5 * 60 * 1000 // 5 minutes expiry
    
    mockOTPStore.set(normalizedPhone, { code: otp, expiresAt })
    
    // Log OTP to console for easy testing in dev
    console.log(`[DEV MODE] OTP for ${normalizedPhone}: ${otp}`)
    
    return { success: true }
  }

  // Production: Use Supabase Auth phone OTP
  const { error } = await supabase.auth.signInWithOtp({
    phone: normalizedPhone,
    options: {
      channel: 'sms'
    }
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

/**
 * Verify OTP and create/retrieve user session
 */
export async function verifyOTP(phone: string, otp: string): Promise<{ success: boolean; user?: User; session?: Session; error?: string }> {
  const normalizedPhone = normalizePhone(phone)
  
  if (!normalizedPhone) {
    return { success: false, error: 'Invalid phone number format' }
  }

  if (isDevMode()) {
    // Verify against mock store
    const stored = mockOTPStore.get(normalizedPhone)
    
    if (!stored) {
      return { success: false, error: 'OTP not sent or expired' }
    }
    
    if (Date.now() > stored.expiresAt) {
      mockOTPStore.delete(normalizedPhone)
      return { success: false, error: 'OTP expired. Please request a new one.' }
    }
    
    if (stored.code !== otp) {
      return { success: false, error: 'Invalid OTP' }
    }
    
    // OTP verified - clean up and create/get user
    mockOTPStore.delete(normalizedPhone)
    
    // Get or create user in database
    const { data: existingUser, error: fetchError } = await supabase
      .from('users')
      .select('*')
      .eq('phone', normalizedPhone)
      .single()
    
    if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 = no rows returned
      return { success: false, error: fetchError.message }
    }
    
    let user = existingUser
    
    if (!user) {
      // Create new user profile
      const { data: newUser, error: createError } = await supabase
        .from('users')
        .insert({ phone: normalizedPhone })
        .select()
        .single()
      
      if (createError) {
        return { success: false, error: createError.message }
      }
      
      user = newUser
    }
    
    // Create a mock session for dev mode
    const mockSession = {
      user: { id: user.id, phone: user.phone },
      access_token: 'mock-dev-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600
    }
    
    return { success: true, user, session: mockSession }
  }

  // Production: Verify OTP with Supabase Auth
  const { data, error } = await supabase.auth.verifyOtp({
    phone: normalizedPhone,
    token: otp,
    type: 'sms'
  })

  if (error || !data.user) {
    return { success: false, error: error?.message || 'Invalid OTP' }
  }

  // Get user profile from database
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', data.user.id)
    .single()

  if (userError) {
    return { success: false, error: userError.message }
  }

  return { success: true, user, session: data.session }
}

/**
 * Get current user session
 */
export async function getSession(): Promise<{ user: User | null; session: Session | null }> {
  if (isDevMode()) {
    // In dev mode, check localStorage for mock session
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('messmate_session')
      if (stored) {
        try {
          const session = JSON.parse(stored)
          const { data: user } = await supabase
            .from('users')
            .select('*')
            .eq('id', session.user.id)
            .single()
          return { user, session }
        } catch {
          // Invalid session, clear it
          localStorage.removeItem('messmate_session')
        }
      }
    }
    return { user: null, session: null }
  }

  // Production: Get session from Supabase Auth
  const { data: { session }, error } = await supabase.auth.getSession()
  
  if (error || !session?.user) {
    return { user: null, session: null }
  }

  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', session.user.id)
    .single()

  return { user, session }
}

/**
 * Sign out current user
 */
export async function signOut(): Promise<{ success: boolean; error?: string }> {
  if (isDevMode()) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('messmate_session')
    }
    return { success: true }
  }

  const { error } = await supabase.auth.signOut()
  return { success: !error, error: error?.message }
}

/**
 * Check if user profile is complete (has name, hostel_block, dietary_pref, budget_range)
 */
export function isProfileComplete(user: User | null): boolean {
  if (!user) return false
  return !!(
    user.name &&
    user.hostel_block &&
    user.dietary_pref &&
    user.budget_range
  )
}

/**
 * Update user profile in database
 */
export async function updateProfile(
  userId: string,
  updates: Partial<Pick<User, 'name' | 'hostel_block' | 'dietary_pref' | 'budget_range'>>
): Promise<{ success: boolean; user?: User; error?: string }> {
  const { data, error } = await supabase
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select()
    .single()

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, user: data }
}

/**
 * Normalize phone number to E.164 format (Indian numbers)
 * Accepts: 9876543210, +919876543210, 919876543210, 09876543210
 * Returns: +919876543210
 */
export function normalizePhone(phone: string): string | null {
  const cleaned = phone.replace(/\D/g, '')
  
  // Indian mobile number: 10 digits starting with 6-9
  if (cleaned.length === 10 && /^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`
  }
  
  // With country code: 91XXXXXXXXXX or +91XXXXXXXXXX
  if (cleaned.length === 12 && cleaned.startsWith('91') && /^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`
  }
  
  // With leading zero: 0XXXXXXXXXX
  if (cleaned.length === 11 && cleaned.startsWith('0') && /^0[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned.slice(1)}`
  }
  
  return null
}

/**
 * Format phone number for display (XXX-XXX-XXXX)
 */
export function formatPhoneDisplay(phone: string): string {
  const normalized = normalizePhone(phone)
  if (!normalized) return phone
  
  const digits = normalized.replace('+91', '')
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
}