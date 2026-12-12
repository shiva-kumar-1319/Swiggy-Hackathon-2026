import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { z } from 'zod'
import {
  formatPhoneDisplay,
  getSession,
  isProfileComplete,
  isValidEmail,
  mapAuthError,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  normalizePhone,
  signInWithEmail,
  signUpWithEmail,
  validateCredentials
} from '@/lib/auth'
import { supabase } from '@/lib/supabase'

// Mock Supabase
vi.mock('@/lib/supabase', () => {
  const mockChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(),
    single: vi.fn(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis()
  }

  return {
    supabase: {
      from: vi.fn(() => mockChain),
      auth: {
        signUp: vi.fn(),
        signInWithPassword: vi.fn(),
        getSession: vi.fn(),
        signOut: vi.fn()
      }
    }
  }
})

// Mock localStorage
const mockLocalStorage = {
  store: {} as Record<string, string>,
  getItem: vi.fn((key: string) => mockLocalStorage.store[key] || null),
  setItem: vi.fn((key: string, value: string) => { mockLocalStorage.store[key] = value }),
  removeItem: vi.fn((key: string) => { delete mockLocalStorage.store[key] }),
  clear: vi.fn(() => { mockLocalStorage.store = {} })
}

Object.defineProperty(global, 'localStorage', {
  value: mockLocalStorage,
  writable: true
})

type UsersChain = {
  select: ReturnType<typeof vi.fn>
  eq: ReturnType<typeof vi.fn>
  maybeSingle: ReturnType<typeof vi.fn>
  single: ReturnType<typeof vi.fn>
  insert: ReturnType<typeof vi.fn>
  update: ReturnType<typeof vi.fn>
}

type AuthMock = {
  signUp: ReturnType<typeof vi.fn>
  signInWithPassword: ReturnType<typeof vi.fn>
  getSession: ReturnType<typeof vi.fn>
  signOut: ReturnType<typeof vi.fn>
}

const auth = supabase.auth as unknown as AuthMock
let chain: UsersChain

const testEmail = 'student@example.com'
const testPassword = 'correct-horse-9'
const authUser = { id: 'auth-user-id', email: testEmail, phone: null }
const testSession = { access_token: 'access-token', expires_at: 1_900_000_000 }

const existingProfile = {
  id: authUser.id,
  email: testEmail,
  phone: null,
  name: null,
  hostel_block: null,
  dietary_pref: null,
  budget_range: null,
  created_at: '2026-01-01T00:00:00.000Z'
}

describe('Auth Utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLocalStorage.clear()
    chain = supabase.from('users') as unknown as UsersChain
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe('email and password validation', () => {
    it('normalizes email casing and whitespace', () => {
      expect(normalizeEmail('  Esha.Student@Example.COM ')).toBe('esha.student@example.com')
    })

    it('accepts valid emails and rejects malformed ones', () => {
      expect(isValidEmail('student@example.com')).toBe(true)
      expect(isValidEmail('student+tag@campus.edu.in')).toBe(true)
      expect(isValidEmail('student@')).toBe(false)
      expect(isValidEmail('student.example.com')).toBe(false)
      expect(isValidEmail('')).toBe(false)
    })

    it('requires an email, a password, and a minimum password length', () => {
      expect(validateCredentials('', testPassword)).toBe('Enter your email address.')
      expect(validateCredentials('not-an-email', testPassword)).toBe('Enter a valid email address.')
      expect(validateCredentials(testEmail, '')).toBe('Enter your password.')
      expect(validateCredentials(testEmail, 'short')).toBe(
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
      )
      expect(validateCredentials(testEmail, testPassword)).toBeNull()
    })
  })

  describe('mapAuthError', () => {
    it('maps duplicate accounts to a login hint', () => {
      expect(mapAuthError('User already registered')).toContain('already exists')
    })

    it('maps invalid credentials without leaking details', () => {
      expect(mapAuthError('Invalid login credentials')).toBe('Incorrect email or password.')
    })

    it('maps unconfirmed emails to an actionable message', () => {
      expect(mapAuthError('Email not confirmed')).toContain('Confirm your email')
    })

    it('passes through unknown messages', () => {
      expect(mapAuthError('Something unexpected')).toBe('Something unexpected')
    })
  })

  describe('signUpWithEmail', () => {
    it('creates the profile and returns a session when confirmation is disabled', async () => {
      auth.signUp.mockResolvedValueOnce({
        data: { user: authUser, session: testSession },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
      chain.single.mockResolvedValueOnce({ data: existingProfile, error: null })

      const result = await signUpWithEmail(' Student@Example.com ', testPassword)

      expect(result.success).toBe(true)
      expect(result.user).toEqual(existingProfile)
      expect(result.session?.user).toEqual({ id: authUser.id, email: testEmail, phone: null })
      expect(result.session?.access_token).toBe('access-token')
      expect(auth.signUp).toHaveBeenCalledWith({
        email: testEmail,
        password: testPassword
      })
      expect(chain.insert).toHaveBeenCalledWith({
        id: authUser.id,
        email: testEmail,
        phone: null
      })
    })

    it('loads an existing profile instead of inserting a duplicate', async () => {
      auth.signUp.mockResolvedValueOnce({
        data: { user: authUser, session: testSession },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: existingProfile, error: null })

      const result = await signUpWithEmail(testEmail, testPassword)

      expect(result.success).toBe(true)
      expect(result.user).toEqual(existingProfile)
      expect(chain.insert).not.toHaveBeenCalled()
    })

    it('reports when the project still requires email confirmation', async () => {
      auth.signUp.mockResolvedValueOnce({
        data: { user: authUser, session: null },
        error: null
      })

      const result = await signUpWithEmail(testEmail, testPassword)

      expect(result.success).toBe(false)
      expect(result.needsEmailConfirmation).toBe(true)
      expect(result.error).toContain('requires email confirmation')
      expect(chain.insert).not.toHaveBeenCalled()
    })

    it('maps duplicate email errors', async () => {
      auth.signUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { message: 'User already registered' }
      })

      const result = await signUpWithEmail(testEmail, testPassword)

      expect(result.success).toBe(false)
      expect(result.error).toContain('already exists')
    })

    it('validates inputs before calling Supabase', async () => {
      const invalidEmail = await signUpWithEmail('not-an-email', testPassword)
      const shortPassword = await signUpWithEmail(testEmail, 'short')

      expect(invalidEmail.success).toBe(false)
      expect(shortPassword.success).toBe(false)
      expect(auth.signUp).not.toHaveBeenCalled()
    })

    it('returns a clear error when profile creation fails', async () => {
      auth.signUp.mockResolvedValueOnce({
        data: { user: authUser, session: testSession },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
      chain.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'null value in column "phone" violates not-null constraint' }
      })

      const result = await signUpWithEmail(testEmail, testPassword)

      expect(result.success).toBe(false)
      expect(result.error).toContain('could not create your profile')
    })
  })

  describe('signInWithEmail', () => {
    it('signs in and loads the profile', async () => {
      auth.signInWithPassword.mockResolvedValueOnce({
        data: { user: authUser, session: testSession },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: existingProfile, error: null })

      const result = await signInWithEmail('  STUDENT@example.com', testPassword)

      expect(result.success).toBe(true)
      expect(result.user).toEqual(existingProfile)
      expect(auth.signInWithPassword).toHaveBeenCalledWith({
        email: testEmail,
        password: testPassword
      })
    })

    it('creates a profile if the auth user has none yet', async () => {
      auth.signInWithPassword.mockResolvedValueOnce({
        data: { user: authUser, session: testSession },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
      chain.single.mockResolvedValueOnce({ data: existingProfile, error: null })

      const result = await signInWithEmail(testEmail, testPassword)

      expect(result.success).toBe(true)
      expect(chain.insert).toHaveBeenCalledWith({
        id: authUser.id,
        email: testEmail,
        phone: null
      })
    })

    it('maps invalid credentials', async () => {
      auth.signInWithPassword.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials' }
      })

      const result = await signInWithEmail(testEmail, 'wrong-password')

      expect(result.success).toBe(false)
      expect(result.error).toBe('Incorrect email or password.')
    })

    it('maps unconfirmed emails', async () => {
      auth.signInWithPassword.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { message: 'Email not confirmed' }
      })

      const result = await signInWithEmail(testEmail, testPassword)

      expect(result.success).toBe(false)
      expect(result.error).toContain('Confirm your email')
    })

    it('validates inputs before calling Supabase', async () => {
      const result = await signInWithEmail('bad-email', 'short')

      expect(result.success).toBe(false)
      expect(auth.signInWithPassword).not.toHaveBeenCalled()
    })
  })

  describe('getSession', () => {
    it('returns the profile alongside the Supabase session', async () => {
      auth.getSession.mockResolvedValueOnce({
        data: { session: { ...testSession, user: authUser } },
        error: null
      })
      chain.maybeSingle.mockResolvedValueOnce({ data: existingProfile, error: null })

      const result = await getSession()

      expect(result.user).toEqual(existingProfile)
      expect(result.session?.access_token).toBe('access-token')
    })

    it('returns nulls when there is no session', async () => {
      auth.getSession.mockResolvedValueOnce({ data: { session: null }, error: null })

      const result = await getSession()

      expect(result.user).toBeNull()
      expect(result.session).toBeNull()
    })
  })

  describe('isProfileComplete', () => {
    it('should return false for null user', () => {
      expect(isProfileComplete(null)).toBe(false)
    })

    it('should return true when all required profile fields are set without a hostel block', () => {
      const userWithoutHostel = {
        id: '1',
        phone: '+919876543210',
        name: 'John',
        hostel_block: null,
        dietary_pref: 'veg',
        budget_range: '1500-2000',
        created_at: '2024-01-01'
      }
      expect(isProfileComplete(userWithoutHostel)).toBe(true)
    })

    it('should return true for user with all fields', () => {
      const completeUser = {
        id: '1',
        email: 'john@example.com',
        phone: null,
        name: 'John Doe',
        hostel_block: 'Block A',
        dietary_pref: 'veg',
        budget_range: '1500-2000',
        created_at: '2024-01-01'
      }
      expect(isProfileComplete(completeUser)).toBe(true)
    })

    it('should return false for empty strings', () => {
      const userEmptyStrings = {
        id: '1',
        phone: '+919876543210',
        name: '',
        hostel_block: 'Block A',
        dietary_pref: 'veg',
        budget_range: '1500-2000',
        created_at: '2024-01-01'
      }
      expect(isProfileComplete(userEmptyStrings)).toBe(false)
    })
  })

  describe('normalizePhone', () => {
    it('should normalize 10-digit Indian mobile number', () => {
      expect(normalizePhone('9876543210')).toBe('+919876543210')
      expect(normalizePhone('98765 43210')).toBe('+919876543210')
      expect(normalizePhone('98765-43210')).toBe('+919876543210')
    })

    it('should normalize number with +91 prefix', () => {
      expect(normalizePhone('+919876543210')).toBe('+919876543210')
      expect(normalizePhone('+91 98765 43210')).toBe('+919876543210')
    })

    it('should normalize number with 91 prefix', () => {
      expect(normalizePhone('919876543210')).toBe('+919876543210')
    })

    it('should normalize number with leading zero', () => {
      expect(normalizePhone('09876543210')).toBe('+919876543210')
    })

    it('should return null for invalid numbers', () => {
      expect(normalizePhone('1234567890')).toBeNull()
      expect(normalizePhone('987654321')).toBeNull()
      expect(normalizePhone('98765432101')).toBeNull()
      expect(normalizePhone('abcdefghij')).toBeNull()
      expect(normalizePhone('')).toBeNull()
      expect(normalizePhone('+1234567890')).toBeNull()
    })
  })

  describe('formatPhoneDisplay', () => {
    it('should format phone for display', () => {
      expect(formatPhoneDisplay('+919876543210')).toBe('987-654-3210')
      expect(formatPhoneDisplay('9876543210')).toBe('987-654-3210')
      expect(formatPhoneDisplay('+91 98765 43210')).toBe('987-654-3210')
    })

    it('should return original if invalid', () => {
      expect(formatPhoneDisplay('invalid')).toBe('invalid')
      expect(formatPhoneDisplay('')).toBe('')
    })
  })

  describe('Phone validation with Zod (legacy display helper)', () => {
    it('should validate correct phone numbers', () => {
      const phoneSchema = z.object({
        phone: z.string().refine(
          (val) => normalizePhone(val) !== null,
          'Enter a valid Indian mobile number'
        )
      })

      const validPhones = ['9876543210', '+919876543210', '919876543210', '09876543210']

      for (const phone of validPhones) {
        const result = phoneSchema.safeParse({ phone })
        expect(result.success).toBe(true)
      }
    })

    it('should reject invalid phone numbers', () => {
      const phoneSchema = z.object({
        phone: z.string().refine(
          (val) => normalizePhone(val) !== null,
          'Enter a valid Indian mobile number'
        )
      })

      const invalidPhones = ['1234567890', '987654321', 'abcdefghij', '']

      for (const phone of invalidPhones) {
        const result = phoneSchema.safeParse({ phone })
        expect(result.success).toBe(false)
      }
    })
  })
})

describe('Middleware Redirect Logic (Unit Tests)', () => {
  const publicPaths = ['/login', '/onboarding']
  const authRequiredPaths = ['/dashboard', '/menu', '/subscription', '/profile']
  const profileRequiredPaths = ['/menu', '/subscription']

  function isPublicPath(pathname: string): boolean {
    return publicPaths.some(path => pathname === path || pathname.startsWith(path + '/'))
  }

  function requiresAuth(pathname: string): boolean {
    return authRequiredPaths.some(path => pathname.startsWith(path))
  }

  function requiresProfile(pathname: string): boolean {
    return profileRequiredPaths.some(path => pathname.startsWith(path))
  }

  describe('Path classification', () => {
    it('should identify public paths', () => {
      expect(isPublicPath('/login')).toBe(true)
      expect(isPublicPath('/onboarding')).toBe(true)
      expect(isPublicPath('/onboarding/step1')).toBe(true)
    })

    it('should identify non-public paths', () => {
      expect(isPublicPath('/dashboard')).toBe(false)
      expect(isPublicPath('/menu')).toBe(false)
      expect(isPublicPath('/')).toBe(false)
    })

    it('should identify auth required paths', () => {
      expect(requiresAuth('/dashboard')).toBe(true)
      expect(requiresAuth('/menu')).toBe(true)
      expect(requiresAuth('/subscription')).toBe(true)
      expect(requiresAuth('/profile')).toBe(true)
    })

    it('should identify non-auth paths', () => {
      expect(requiresAuth('/login')).toBe(false)
      expect(requiresAuth('/onboarding')).toBe(false)
      expect(requiresAuth('/')).toBe(false)
    })

    it('should identify profile required paths', () => {
      expect(requiresProfile('/menu')).toBe(true)
      expect(requiresProfile('/subscription')).toBe(true)
    })

    it('should identify non-profile paths', () => {
      expect(requiresProfile('/dashboard')).toBe(false)
      expect(requiresProfile('/profile')).toBe(false)
      expect(requiresProfile('/login')).toBe(false)
    })
  })

  describe('Redirect logic simulation', () => {
    function getRedirectPath(
      pathname: string,
      hasSession: boolean,
      profileComplete: boolean
    ): string | null {
      if (!hasSession && requiresAuth(pathname)) {
        return `/login?redirect=${encodeURIComponent(pathname)}`
      }

      if (hasSession && pathname === '/login') {
        return '/dashboard'
      }

      if (hasSession && requiresProfile(pathname) && !profileComplete && pathname !== '/onboarding') {
        return '/onboarding'
      }

      if (hasSession && profileComplete && pathname === '/onboarding') {
        return '/dashboard'
      }

      return null
    }

    it('should redirect unauthenticated user from dashboard to login', () => {
      expect(getRedirectPath('/dashboard', false, false)).toBe('/login?redirect=%2Fdashboard')
    })

    it('should redirect unauthenticated user from menu to login', () => {
      expect(getRedirectPath('/menu', false, false)).toBe('/login?redirect=%2Fmenu')
    })

    it('should allow unauthenticated user on login page', () => {
      expect(getRedirectPath('/login', false, false)).toBeNull()
    })

    it('should allow unauthenticated user on onboarding page', () => {
      expect(getRedirectPath('/onboarding', false, false)).toBeNull()
    })

    it('should redirect authenticated user from login to dashboard', () => {
      expect(getRedirectPath('/login', true, true)).toBe('/dashboard')
    })

    it('should redirect authenticated user with incomplete profile from menu to onboarding', () => {
      expect(getRedirectPath('/menu', true, false)).toBe('/onboarding')
    })

    it('should redirect authenticated user with incomplete profile from subscription to onboarding', () => {
      expect(getRedirectPath('/subscription', true, false)).toBe('/onboarding')
    })

    it('should allow authenticated user with complete profile on menu', () => {
      expect(getRedirectPath('/menu', true, true)).toBeNull()
    })

    it('should allow authenticated user with complete profile on subscription', () => {
      expect(getRedirectPath('/subscription', true, true)).toBeNull()
    })

    it('should redirect authenticated user with complete profile from onboarding to dashboard', () => {
      expect(getRedirectPath('/onboarding', true, true)).toBe('/dashboard')
    })

    it('should allow authenticated user with incomplete profile on onboarding', () => {
      expect(getRedirectPath('/onboarding', true, false)).toBeNull()
    })

    it('should allow authenticated user on dashboard regardless of profile', () => {
      expect(getRedirectPath('/dashboard', true, false)).toBeNull()
    })
  })
})
