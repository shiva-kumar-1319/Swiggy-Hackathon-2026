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
const DEV_USERS_STORAGE_KEY = 'messmate_dev_users'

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

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false

  const user = value as Record<string, unknown>
  return (
    typeof user.id === 'string' &&
    typeof user.phone === 'string' &&
    (typeof user.name === 'string' || user.name === null) &&
    (typeof user.hostel_block === 'string' || user.hostel_block === null) &&
    (typeof user.dietary_pref === 'string' || user.dietary_pref === null) &&
    (typeof user.budget_range === 'string' || user.budget_range === null) &&
    typeof user.created_at === 'string'
  )
}

function readDevelopmentUsers(): User[] {
  if (typeof window === 'undefined') return []

  const stored = localStorage.getItem(DEV_USERS_STORAGE_KEY)
  if (!stored) return []

  let users: unknown
  try {
    users = JSON.parse(stored)
  } catch {
    throw new Error('Saved development profiles are invalid. Clear this site’s local storage and try again.')
  }

  if (!Array.isArray(users) || !users.every(isUser)) {
    throw new Error('Saved development profiles are invalid. Clear this site’s local storage and try again.')
  }

  return users
}

function writeDevelopmentUsers(users: User[]): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(DEV_USERS_STORAGE_KEY, JSON.stringify(users))
  }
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
    
    let users: User[]
    try {
      users = readDevelopmentUsers()
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Could not load development profiles'
      }
    }

    let user = users.find((storedUser) => storedUser.phone === normalizedPhone)
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        phone: normalizedPhone,
        name: null,
        hostel_block: null,
        dietary_pref: null,
        budget_range: null,
        created_at: new Date().toISOString()
      }

      try {
        writeDevelopmentUsers([...users, user])
      } catch {
        return { success: false, error: 'Could not save development profile in this browser' }
      }
    }

    mockOTPStore.delete(normalizedPhone)
    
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

  // Get the profile, creating it on first sign-in while the verified session is active.
  const { data: existingUser, error: userError } = await supabase
    .from('users')
    .select('*')
    .eq('id', data.user.id)
    .single()

  if (userError && userError.code !== 'PGRST116') {
    return { success: false, error: userError.message }
  }

  let user = existingUser
  if (!user) {
    const { data: newUser, error: createError } = await supabase
      .from('users')
      .insert({
        id: data.user.id,
        phone: data.user.phone ?? normalizedPhone
      })
      .select('*')
      .single()

    if (createError) {
      return { success: false, error: createError.message }
    }
    user = newUser
  }

  const session: Session | undefined = data.session
    ? {
        user: { id: data.user.id, phone: data.user.phone ?? normalizedPhone },
        access_token: data.session.access_token,
        expires_at: data.session.expires_at ?? Math.floor(Date.now() / 1000) + 3600
      }
    : undefined

  return { success: true, user, session }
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
          const session: Session = JSON.parse(stored)
          const user = readDevelopmentUsers().find((storedUser) => storedUser.id === session.user.id) ?? null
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

  const appSession: Session = {
    user: { id: session.user.id, phone: session.user.phone ?? '' },
    access_token: session.access_token,
    expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600
  }

  return { user, session: appSession }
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
 * Check if user profile is complete (has name, dietary_pref, budget_range)
 */
export function isProfileComplete(user: User | null): boolean {
  if (!user) return false
  return !!(
    user.name &&
    user.dietary_pref &&
    user.budget_range
  )
}

/**
 * Update user profile in database
 */
export async function updateProfile(
  userId: string,
  updates: Partial<Pick<User, 'name' | 'dietary_pref' | 'budget_range'>>
): Promise<{ success: boolean; user?: User; error?: string }> {
  if (isDevMode()) {
    try {
      const users = readDevelopmentUsers()
      const userIndex = users.findIndex((storedUser) => storedUser.id === userId)
      if (userIndex === -1) {
        return { success: false, error: 'Development profile not found. Please sign in again.' }
      }

      const user = { ...users[userIndex], ...updates }
      users[userIndex] = user
      writeDevelopmentUsers(users)
      return { success: true, user }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Could not save development profile'
      }
    }
  }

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