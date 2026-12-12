'use client'

import { useState, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { sendOTP, verifyOTP, normalizePhone } from '@/lib/auth'
import { useUserStore } from '@/stores/userStore'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'

// Zod validation schema for phone number
const phoneSchema = z.object({
  phone: z.string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(15, 'Phone number is too long')
    .refine((val) => normalizePhone(val) !== null, {
      message: 'Enter a valid Indian mobile number (e.g., 9876543210)'
    })
})

// Zod validation schema for OTP
const otpSchema = z.object({
  otp: z.string()
    .length(6, 'OTP must be 6 digits')
    .regex(/^\d{6}$/, 'OTP must contain only numbers')
})

type PhoneFormData = z.infer<typeof phoneSchema>
type OTPFormData = z.infer<typeof otpSchema>

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { setUser, setSession } = useUserStore()
  
  // Redirect URL after login
  const redirectTo = searchParams.get('redirect') || '/dashboard'

  // Form state
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentPhone, setSentPhone] = useState<string>('')
  const [resendTimer, setResendTimer] = useState(0)

  // Phone form
  const phoneForm = useForm<PhoneFormData>({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' }
  })

  // OTP form
  const otpForm = useForm<OTPFormData>({
    resolver: zodResolver(otpSchema),
    defaultValues: { otp: '' }
  })

  // Handle resend timer countdown
  const startResendTimer = useCallback(() => {
    setResendTimer(60)
    const interval = setInterval(() => {
      setResendTimer(prev => {
        if (prev <= 1) {
          clearInterval(interval)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [])

  // Submit phone number and send OTP
  const onPhoneSubmit = async (data: PhoneFormData) => {
    setError(null)
    setIsLoading(true)
    
    const normalizedPhone = normalizePhone(data.phone)
    if (!normalizedPhone) {
      setError('Invalid phone number format')
      setIsLoading(false)
      return
    }

    const result = await sendOTP(normalizedPhone)
    
    setIsLoading(false)
    
    if (result.success) {
      setSentPhone(normalizedPhone)
      setStep('otp')
      startResendTimer()
      otpForm.reset()
    } else {
      setError(result.error || 'Failed to send OTP. Please try again.')
    }
  }

  // Verify OTP and complete login
  const onOTPSubmit = async (data: OTPFormData) => {
    setError(null)
    setIsLoading(true)

    const result = await verifyOTP(sentPhone, data.otp)
    
    setIsLoading(false)

    if (result.success && result.user && result.session) {
      // Store user and session in Zustand store
      setUser(result.user)
      setSession(result.session)
      
      // Store session in localStorage for dev mode persistence
      if (typeof window !== 'undefined') {
        localStorage.setItem('messmate_session', JSON.stringify({
          user: { id: result.user.id, phone: result.user.phone },
          access_token: result.session.access_token,
          expires_at: result.session.expires_at
        }))
      }

      // Redirect based on profile completeness
      const profileComplete = !!(
        result.user.name &&
        result.user.dietary_pref &&
        result.user.budget_range
      )
      
      if (profileComplete) {
        router.push(redirectTo)
        router.refresh()
      } else {
        router.push('/onboarding')
        router.refresh()
      }
    } else {
      setError(result.error || 'Invalid OTP. Please try again.')
    }
  }

  // Handle resend OTP
  const handleResend = async () => {
    if (resendTimer > 0) return
    
    setError(null)
    setIsLoading(true)
    
    const result = await sendOTP(sentPhone)
    
    setIsLoading(false)
    
    if (result.success) {
      startResendTimer()
    } else {
      setError(result.error || 'Failed to resend OTP. Please try again.')
    }
  }

  // Format phone for display
  const formatPhoneDisplay = (phone: string) => {
    const digits = phone.replace('+91', '')
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900">MessMate</h1>
          <p className="mt-2 text-gray-600">AI-Powered Hostel Mess Replacement</p>
        </div>

        <div className="bg-white py-8 px-6 shadow-sm rounded-card border border-gray-200">
          {/* Step indicator */}
          <div className="flex justify-center mb-8">
            <div className="flex items-center space-x-4">
              <div className={`flex items-center justify-center w-10 h-10 rounded-full text-sm font-medium ${
                step === 'phone' ? 'bg-primary text-white' : 'bg-green-600 text-white'
              }`}>
                1
              </div>
              <div className={`h-1 w-16 ${step === 'otp' ? 'bg-green-600' : 'bg-gray-300'}`} />
              <div className={`flex items-center justify-center w-10 h-10 rounded-full text-sm font-medium ${
                step === 'otp' ? 'bg-primary text-white' : 'bg-gray-300 text-gray-600'
              }`}>
                2
              </div>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-card text-sm" role="alert">
              {error}
            </div>
          )}

          {/* Step 1: Phone Input */}
          {step === 'phone' && (
            <form onSubmit={phoneForm.handleSubmit(onPhoneSubmit)} className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-gray-900 text-center mb-2">Enter your phone number</h2>
                <p className="text-gray-500 text-center text-sm">
                  We&apos;ll send a 6-digit OTP to verify your number
                </p>
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">+91</span>
                  <input
                    {...phoneForm.register('phone')}
                    id="phone"
                    type="tel"
                    placeholder="98765 43210"
                    className="pl-10 w-full px-4 py-3 border border-gray-300 rounded-card focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    inputMode="numeric"
                    maxLength={15}
                    autoComplete="tel"
                    disabled={isLoading}
                    aria-describedby="phone-error"
                  />
                </div>
                {phoneForm.formState.errors.phone && (
                  <p id="phone-error" className="mt-1 text-sm text-red-600" role="alert">
                    {phoneForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 bg-primary text-white font-medium rounded-card hover:bg-primary-hover focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Sending...
                  </span>
                ) : (
                  'Send OTP'
                )}
              </button>
            </form>
          )}

          {/* Step 2: OTP Verification */}
          {step === 'otp' && (
            <form onSubmit={otpForm.handleSubmit(onOTPSubmit)} className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-gray-900 text-center mb-2">Verify OTP</h2>
                <p className="text-gray-500 text-center text-sm mb-4">
                  Enter the 6-digit code sent to <strong className="text-gray-900">{formatPhoneDisplay(sentPhone)}</strong>
                </p>
              </div>

              <div className="flex gap-3 justify-center">
                {[...Array(6)].map((_, i) => (
                  <input
                    key={i}
                    type="text"
                    maxLength={1}
                    inputMode="numeric"
                    data-testid={`otp-input-${i}`}
                    className="w-12 h-12 text-center text-2xl font-medium border-2 border-gray-300 rounded-card focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                    onChange={(e) => {
                      const input = e.target as HTMLInputElement
                      const value = input.value
                      if (!/^\d?$/.test(value)) return
                      
                      // Get current OTP value
                      const currentOtp = otpForm.getValues('otp')
                      const newOtp = currentOtp.slice(0, i) + value + currentOtp.slice(i + 1)
                      otpForm.setValue('otp', newOtp, { shouldValidate: true })
                      
                      // Auto-focus next input
                      if (value && i < 5) {
                        const nextInput = input.nextElementSibling as HTMLInputElement | null
                        nextInput?.focus()
                      }
                    }}
                    onKeyDown={(e) => {
                      const input = e.target as HTMLInputElement
                      if (e.key === 'Backspace' && !input.value && i > 0) {
                        const previousInput = input.previousElementSibling as HTMLInputElement | null
                        previousInput?.focus()
                      }
                    }}
                    disabled={isLoading}
                    autoComplete="one-time-code"
                  />
                ))}
              </div>

              {otpForm.formState.errors.otp && (
                <p className="text-center text-sm text-red-600" role="alert">
                  {otpForm.formState.errors.otp.message}
                </p>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 bg-primary text-white font-medium rounded-card hover:bg-primary-hover focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Verifying...
                  </span>
                ) : (
                  'Verify & Continue'
                )}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone')
                    setSentPhone('')
                    phoneForm.reset()
                    otpForm.reset()
                  }}
                  disabled={isLoading}
                  className="text-sm text-gray-500 hover:text-gray-700 disabled:opacity-50"
                >
                  Change phone number
                </button>
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendTimer > 0 || isLoading}
                  className="text-sm text-primary hover:text-primary-hover disabled:text-gray-400 disabled:cursor-not-allowed"
                >
                  {resendTimer > 0 
                    ? `Resend OTP in ${resendTimer}s` 
                    : 'Resend OTP'}
                </button>
              </div>

              {/* Dev mode hint */}
              {process.env.NODE_ENV === 'development' && (
                <div className="mt-6 p-3 bg-yellow-50 border border-yellow-200 rounded-card text-xs text-yellow-800 text-center">
                  <strong>Dev Mode:</strong> Check console for OTP code
                </div>
              )}
            </form>
          )}
        </div>

        <p className="text-center text-sm text-gray-500">
          By continuing, you agree to our{' '}
          <a href="#" className="text-primary hover:underline">Terms of Service</a>{' '}
          and{' '}
          <a href="#" className="text-primary hover:underline">Privacy Policy</a>
        </p>
      </div>
    </div>
  )
}

// useSearchParams must stream inside Suspense with Cache Components enabled
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-md px-4 py-12">
          <LoadingSkeleton variant="page" />
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  )
}
