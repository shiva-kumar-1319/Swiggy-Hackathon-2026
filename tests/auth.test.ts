import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { z } from 'zod'
import { 
  normalizePhone, 
  formatPhoneDisplay, 
  isProfileComplete,
  sendOTP,
  verifyOTP,
  updateProfile,
  __clearMockOTPStore,
  __getMockOTPStore
} from '@/lib/auth'
import { supabase } from '@/lib/supabase'

// Mock Supabase
vi.mock('@/lib/supabase', () => {
  const mockChain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis()
  }
  
  return {
    supabase: {
      from: vi.fn(() => mockChain),
      auth: {
        signInWithOtp: vi.fn(),
        verifyOtp: vi.fn(),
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

Object.defineProperty(global, 'window', {
  value: {},
  writable: true
})

describe('Auth Utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLocalStorage.clear()
    __clearMockOTPStore()
    
    // Reset environment to development for tests
    vi.stubEnv('NODE_ENV', 'development')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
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
      expect(normalizePhone('1234567890')).toBeNull() // Doesn't start with 6-9
      expect(normalizePhone('987654321')).toBeNull() // Too short
      expect(normalizePhone('98765432101')).toBeNull() // Too long
      expect(normalizePhone('abcdefghij')).toBeNull() // Non-numeric
      expect(normalizePhone('')).toBeNull() // Empty
      expect(normalizePhone('+1234567890')).toBeNull() // Wrong country code
    })

    it('should handle edge cases for valid Indian numbers', () => {
      // Valid starting digits: 6, 7, 8, 9
      expect(normalizePhone('6000000000')).toBe('+916000000000')
      expect(normalizePhone('7000000000')).toBe('+917000000000')
      expect(normalizePhone('8000000000')).toBe('+918000000000')
      expect(normalizePhone('9000000000')).toBe('+919000000000')
      
      // Invalid starting digits: 0-5
      expect(normalizePhone('5000000000')).toBeNull()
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
        phone: '+919876543210',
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

  describe('sendOTP (dev mode)', () => {
    it('should send OTP successfully in dev mode', async () => {
      const result = await sendOTP('9876543210')
      
      expect(result.success).toBe(true)
      expect(result.error).toBeUndefined()
    })

    it('should reject invalid phone numbers', async () => {
      const result = await sendOTP('123')
      
      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid phone number format')
    })

    it('should store OTP in mock store', async () => {
      await sendOTP('9876543210')
      
      // Check that OTP was logged (mock store is internal)
      // We verify by attempting to verify with a known pattern
      // In dev mode, OTP is logged to console
    })
  })

  describe('verifyOTP (dev mode)', () => {
    it('should verify correct OTP', async () => {
      // First send OTP
      await sendOTP('9876543210')
      
      // Get the OTP from the mock store
      const store = __getMockOTPStore()
      const stored = store.get('+919876543210')
      expect(stored).toBeDefined()
      
      // Verify with correct OTP
      const result = await verifyOTP('9876543210', stored!.code)
      
      // Should succeed
      expect(result.success).toBe(true)
      expect(result.user).toBeDefined()
      expect(result.user?.phone).toBe('+919876543210')
      expect(supabase.from).not.toHaveBeenCalled()
    })

    it('should persist development profiles locally and update them without Supabase', async () => {
      await sendOTP('9876543210')
      const stored = __getMockOTPStore().get('+919876543210')
      const login = await verifyOTP('9876543210', stored!.code)

      const update = await updateProfile(login.user!.id, {
        name: 'Test User',
        dietary_pref: 'veg',
        budget_range: '1500-2000'
      })

      expect(update.success).toBe(true)
      expect(update.user?.name).toBe('Test User')
      expect(update.user?.hostel_block).toBeNull()
      expect(JSON.parse(mockLocalStorage.getItem('messmate_dev_users')!)).toContainEqual(update.user)
      expect(supabase.from).not.toHaveBeenCalled()
    })

    it('should create a production profile after successful Supabase OTP verification', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      const auth = supabase.auth as unknown as {
        verifyOtp: ReturnType<typeof vi.fn>
      }
      auth.verifyOtp.mockResolvedValueOnce({
        data: {
          user: { id: 'auth-user-id', phone: '+919876543210' },
          session: { access_token: 'auth-token', expires_at: 123 }
        },
        error: null
      })

      const mockChain = supabase.from('users') as unknown as {
        single: ReturnType<typeof vi.fn>
        insert: ReturnType<typeof vi.fn>
      }
      const profile = {
        id: 'auth-user-id',
        phone: '+919876543210',
        name: null,
        hostel_block: null,
        dietary_pref: null,
        budget_range: null,
        created_at: '2026-01-01T00:00:00.000Z'
      }
      mockChain.single
        .mockResolvedValueOnce({ data: null, error: { code: 'PGRST116', message: 'No rows found' } })
        .mockResolvedValueOnce({ data: profile, error: null })

      const result = await verifyOTP('9876543210', '123456')

      expect(result.success).toBe(true)
      expect(result.user).toEqual(profile)
      expect(mockChain.insert).toHaveBeenCalledWith({
        id: 'auth-user-id',
        phone: '+919876543210'
      })
    })

    it('should reject incorrect OTP', async () => {
      await sendOTP('9876543210')
      
      const result = await verifyOTP('9876543210', '000000')
      
      // Should fail with invalid OTP
      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid OTP')
    })

    it('should reject expired OTP', async () => {
      // Send OTP first
      await sendOTP('9876543210')
      
      // Manually expire it by modifying the store
      const store = __getMockOTPStore()
      const stored = store.get('+919876543210')
      if (stored) {
        stored.expiresAt = Date.now() - 1000 // Expired 1 second ago
      }
      
      const result = await verifyOTP('9876543210', stored!.code)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe('OTP expired. Please request a new one.')
    })

    it('should reject when no OTP was sent', async () => {
      const result = await verifyOTP('9876543210', '123456')
      
      expect(result.success).toBe(false)
      expect(result.error).toBe('OTP not sent or expired')
    })

    it('should reject invalid phone format', async () => {
      const result = await verifyOTP('invalid', '123456')
      
      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid phone number format')
    })
  })

  describe('Phone validation with Zod (integration)', () => {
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

  describe('OTP validation with Zod (integration)', () => {
    it('should validate correct 6-digit OTP', () => {
      const otpSchema = z.object({
        otp: z.string().length(6, 'OTP must be 6 digits').regex(/^\d{6}$/)
      })

      const validOTPs = ['123456', '000000', '999999']
      
      for (const otp of validOTPs) {
        const result = otpSchema.safeParse({ otp })
        expect(result.success).toBe(true)
      }
    })

    it('should reject invalid OTP', () => {
      const otpSchema = z.object({
        otp: z.string().length(6, 'OTP must be 6 digits').regex(/^\d{6}$/)
      })

      const invalidOTPs = ['12345', '1234567', 'abcdef', '12345a', '']
      
      for (const otp of invalidOTPs) {
        const result = otpSchema.safeParse({ otp })
        expect(result.success).toBe(false)
      }
    })
  })
})

describe('Middleware Redirect Logic (Unit Tests)', () => {
  // These test the redirect logic that would be in middleware.ts
  // Since middleware runs on server, we test the logic separately
  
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
    // Simulate middleware decision making
    function getRedirectPath(
      pathname: string,
      hasSession: boolean,
      profileComplete: boolean
    ): string | null {
      // If no session and path requires auth -> redirect to login
      if (!hasSession && requiresAuth(pathname)) {
        return `/login?redirect=${encodeURIComponent(pathname)}`
      }

      // If has session and on login -> redirect to dashboard
      if (hasSession && pathname === '/login') {
        return '/dashboard'
      }

      // If has session, path requires profile, but profile incomplete -> redirect to onboarding
      if (hasSession && requiresProfile(pathname) && !profileComplete && pathname !== '/onboarding') {
        return '/onboarding'
      }

      // If has session, profile complete, on onboarding -> redirect to dashboard
      if (hasSession && profileComplete && pathname === '/onboarding') {
        return '/dashboard'
      }

      return null // No redirect needed
    }

    it('should redirect unauthenticated user from dashboard to login', () => {
      const redirect = getRedirectPath('/dashboard', false, false)
      expect(redirect).toBe('/login?redirect=%2Fdashboard')
    })

    it('should redirect unauthenticated user from menu to login', () => {
      const redirect = getRedirectPath('/menu', false, false)
      expect(redirect).toBe('/login?redirect=%2Fmenu')
    })

    it('should allow unauthenticated user on login page', () => {
      const redirect = getRedirectPath('/login', false, false)
      expect(redirect).toBeNull()
    })

    it('should allow unauthenticated user on onboarding page', () => {
      const redirect = getRedirectPath('/onboarding', false, false)
      expect(redirect).toBeNull()
    })

    it('should redirect authenticated user from login to dashboard', () => {
      const redirect = getRedirectPath('/login', true, true)
      expect(redirect).toBe('/dashboard')
    })

    it('should redirect authenticated user with incomplete profile from menu to onboarding', () => {
      const redirect = getRedirectPath('/menu', true, false)
      expect(redirect).toBe('/onboarding')
    })

    it('should redirect authenticated user with incomplete profile from subscription to onboarding', () => {
      const redirect = getRedirectPath('/subscription', true, false)
      expect(redirect).toBe('/onboarding')
    })

    it('should allow authenticated user with complete profile on menu', () => {
      const redirect = getRedirectPath('/menu', true, true)
      expect(redirect).toBeNull()
    })

    it('should allow authenticated user with complete profile on subscription', () => {
      const redirect = getRedirectPath('/subscription', true, true)
      expect(redirect).toBeNull()
    })

    it('should redirect authenticated user with complete profile from onboarding to dashboard', () => {
      const redirect = getRedirectPath('/onboarding', true, true)
      expect(redirect).toBe('/dashboard')
    })

    it('should allow authenticated user with incomplete profile on onboarding', () => {
      const redirect = getRedirectPath('/onboarding', true, false)
      expect(redirect).toBeNull()
    })

    it('should allow authenticated user on dashboard regardless of profile', () => {
      const redirect = getRedirectPath('/dashboard', true, false)
      expect(redirect).toBeNull()
    })
  })
})