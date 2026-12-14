import { supabase } from './supabase'
import type { User } from './supabase'

// Session shape used by the Zustand user store after Supabase authentication.
export type Session = {
  user: { id: string; email: string | null; phone: string | null }
  access_token: string
  expires_at: number
}

export type AuthMode = 'login' | 'signup'

export type AuthResult = {
  success: boolean
  user?: User
  session?: Session
  error?: string
  // Set when Supabase created the account but requires email confirmation first.
  needsEmailConfirmation?: boolean
}

export const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 72

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type AuthUserLike = {
  id: string
  email?: string | null
  phone?: string | null
}

type AuthSessionLike = {
  access_token: string
  expires_at?: number | null
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email)
}

/**
 * Shared client-side validation for both auth modes. Returns a friendly error
 * message, or null when the credentials are acceptable.
 */
export function validateCredentials(email: string, password: string): string | null {
  if (!email.trim()) return 'Enter your email address.'
  if (!isValidEmail(email.trim())) return 'Enter a valid email address.'
  if (!password) return 'Enter your password.'
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Password must be ${MAX_PASSWORD_LENGTH} characters or fewer.`
  }
  return null
}

/**
 * Turns raw Supabase Auth errors into actionable messages without ever
 * including the submitted password.
 */
export function mapAuthError(message: string): string {
  const lower = message.toLowerCase()

  if (lower.includes('already registered') || lower.includes('already exists')) {
    return 'An account with this email already exists. Log in instead.'
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirm your email before logging in, or ask the project owner to disable email confirmation.'
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a minute and try again.'
  }
  if (lower.includes('weaker password') || lower.includes('password should be')) {
    return `Choose a stronger password with at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return 'Enter a valid email address.'
  }

  return message
}

function buildSession(authUser: AuthUserLike, authSession: AuthSessionLike): Session {
  return {
    user: {
      id: authUser.id,
      email: authUser.email ?? null,
      phone: authUser.phone ?? null,
    },
    access_token: authSession.access_token,
    expires_at: authSession.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
  }
}

/**
 * Creates or loads the public.users profile row keyed by the Supabase Auth
 * user ID. Email accounts keep phone null until they add one.
 */
async function ensureUserProfile(authUser: AuthUserLike, authSession: AuthSessionLike): Promise<AuthResult> {
  const { data: existingUser, error: lookupError } = await supabase
    .from('users')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle()

  if (lookupError) {
    return { success: false, error: `Could not load your profile. ${lookupError.message}` }
  }

  let user = existingUser as User | null

  if (!user) {
    const { data: createdUser, error: createError } = await supabase
      .from('users')
      .insert({
        id: authUser.id,
        email: authUser.email ?? null,
        phone: authUser.phone ?? null,
      })
      .select('*')
      .single()

    if (createError) {
      return {
        success: false,
        error: `Signed in, but we could not create your profile. ${createError.message}`,
      }
    }

    user = createdUser as User
  } else if (authUser.email && user.email !== authUser.email) {
    const { data: updatedUser, error: updateError } = await supabase
      .from('users')
      .update({ email: authUser.email })
      .eq('id', authUser.id)
      .select('*')
      .single()

    if (updateError) {
      return { success: false, error: `Could not update your profile. ${updateError.message}` }
    }

    user = updatedUser as User
  }

  return {
    success: true,
    user,
    session: buildSession(authUser, authSession),
  }
}

/**
 * Email + password sign-up using Supabase Auth. When "Confirm email" is
 * disabled, Supabase returns a session immediately and the user is signed in.
 */
export async function signUpWithEmail(email: string, password: string): Promise<AuthResult> {
  const normalizedEmail = normalizeEmail(email)
  const validationError = validateCredentials(normalizedEmail, password)
  if (validationError) {
    return { success: false, error: validationError }
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
    })

    if (error) {
      return { success: false, error: mapAuthError(error.message) }
    }

    if (!data.user) {
      return { success: false, error: 'Sign-up did not return an account. Please try again.' }
    }

    if (!data.session) {
      return {
        success: false,
        needsEmailConfirmation: true,
        error:
          'Your account was created, but this Supabase project requires email confirmation. ' +
          'Disable "Confirm email" in Authentication → Sign In / Providers → Email, then sign up again.',
      }
    }

    return await ensureUserProfile(data.user, data.session)
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? mapAuthError(error.message) : 'Could not create your account. Please try again.',
    }
  }
}

/**
 * Email + password login using Supabase Auth, followed by profile load/create.
 */
export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const normalizedEmail = normalizeEmail(email)
  const validationError = validateCredentials(normalizedEmail, password)
  if (validationError) {
    return { success: false, error: validationError }
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    })

    if (error) {
      return { success: false, error: mapAuthError(error.message) }
    }

    if (!data.user || !data.session) {
      return { success: false, error: 'Login did not return a session. Please try again.' }
    }

    return await ensureUserProfile(data.user, data.session)
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? mapAuthError(error.message) : 'Could not log you in. Please try again.',
    }
  }
}

/**
 * Get the current Supabase session and matching profile row.
 */
export async function getSession(): Promise<{ user: User | null; session: Session | null }> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession()

  if (error || !session?.user) {
    return { user: null, session: null }
  }

  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle()

  return {
    user: (user as User | null) ?? null,
    session: buildSession(session.user, session),
  }
}

/**
 * Sign out the current user.
 */
export async function signOut(): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    // Clear legacy mock sessions from earlier phone-auth builds.
    localStorage.removeItem('messmate_session')
    await fetch('/api/swiggy', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'disconnect' }), signal: AbortSignal.timeout(2500),
    }).catch(() => {})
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
