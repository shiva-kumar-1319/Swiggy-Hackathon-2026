'use client'

import { useEffect, useState, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  MIN_PASSWORD_LENGTH,
  isProfileComplete,
  signInWithEmail,
  signUpWithEmail,
  type AuthMode
} from '@/lib/auth'
import { useUserStore } from '@/stores/userStore'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { cn } from '@/lib/utils'

const credentialsSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
})

const signupSchema = credentialsSchema
  .extend({
    confirmPassword: z.string().min(1, 'Confirm your password')
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword']
  })

type CredentialsFormData = z.infer<typeof credentialsSchema> & { confirmPassword?: string }

function safeRedirectPath(path: string | null): string | null {
  return path?.startsWith('/') && !path.startsWith('//') ? path : null
}

function modeHref(mode: AuthMode, redirectPath: string | null): string {
  const params = new URLSearchParams({ mode })
  if (redirectPath) params.set('redirect', redirectPath)
  return `/login?${params.toString()}`
}

const inputClass =
  'w-full rounded-card border border-gray-300 px-4 py-3 text-gray-900 transition-colors placeholder:text-gray-400 focus:border-primary focus:ring-2 focus:ring-primary disabled:bg-gray-50 disabled:text-gray-500'

function LoginContent() {
  const searchParams = useSearchParams()
  const mode: AuthMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login'
  const redirectPath = safeRedirectPath(searchParams.get('redirect'))

  return (
    <main className="flex min-h-[calc(100vh-68px)] items-center justify-center bg-gray-50 px-4 py-12 md:min-h-screen">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="text-3xl font-bold text-gray-900">MessMate</Link>
          <p className="mt-2 text-gray-600">AI-Powered Hostel Mess Replacement</p>
        </div>

        <section className="rounded-card border border-gray-200 bg-white px-6 py-8 shadow-sm sm:px-8">
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1" role="tablist" aria-label="Authentication mode">
            {(['login', 'signup'] as const).map((option) => (
              <Link
                key={option}
                href={modeHref(option, redirectPath)}
                role="tab"
                aria-selected={mode === option}
                className={cn(
                  'rounded-md px-3 py-2 text-center text-sm font-semibold transition-colors',
                  mode === option
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                )}
              >
                {option === 'login' ? 'Log in' : 'Sign up'}
              </Link>
            ))}
          </div>

          <AuthForm key={mode} mode={mode} redirectPath={redirectPath} />
        </section>

        <p className="text-center text-xs text-gray-500">
          Secure email and password authentication powered by Supabase.
        </p>
      </div>
    </main>
  )
}

function AuthForm({ mode, redirectPath }: { mode: AuthMode; redirectPath: string | null }) {
  const router = useRouter()
  const setUser = useUserStore((state) => state.setUser)
  const setSession = useUserStore((state) => state.setSession)
  const isAuthenticated = useUserStore((state) => state.isAuthenticated)
  const profileComplete = useUserStore((state) => state.profileComplete)

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const form = useForm<CredentialsFormData>({
    resolver: zodResolver(mode === 'signup' ? signupSchema : credentialsSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' }
  })

  // Users arriving with an existing Supabase session skip the form entirely.
  useEffect(() => {
    if (!isAuthenticated) return
    router.replace(profileComplete ? redirectPath || '/dashboard' : '/onboarding')
  }, [isAuthenticated, profileComplete, redirectPath, router])

  const onSubmit = async (values: CredentialsFormData) => {
    setError(null)
    setIsLoading(true)

    const result =
      mode === 'signup'
        ? await signUpWithEmail(values.email, values.password)
        : await signInWithEmail(values.email, values.password)

    if (!result.success || !result.user || !result.session) {
      setIsLoading(false)
      setError(result.error || 'Something went wrong. Please try again.')
      return
    }

    localStorage.removeItem('messmate_session')
    setUser(result.user)
    setSession(result.session)
    setIsLoading(false)

    const destination = isProfileComplete(result.user)
      ? redirectPath || '/dashboard'
      : '/onboarding'

    router.replace(destination)
    router.refresh()
  }

  const passwordType = showPassword ? 'text' : 'password'
  const switchLabel = mode === 'signup' ? 'Already have an account?' : 'New to MessMate?'
  const switchAction = mode === 'signup' ? 'Log in' : 'Sign up'
  const switchMode: AuthMode = mode === 'signup' ? 'login' : 'signup'

  return (
    <>
      <div className="mb-6 text-center">
        <h1 className="text-xl font-semibold text-gray-900">
          {mode === 'signup' ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          {mode === 'signup'
            ? 'Sign up with your email address and a password.'
            : 'Log in with the email and password you signed up with.'}
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-card border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
            Email address
          </label>
          <input
            {...form.register('email')}
            id="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            inputMode="email"
            required
            disabled={isLoading}
            aria-describedby={form.formState.errors.email ? 'email-error' : undefined}
            className={inputClass}
          />
          {form.formState.errors.email && (
            <p id="email-error" className="mt-1 text-sm text-red-600" role="alert">
              {form.formState.errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
            Password
          </label>
          <div className="relative">
            <input
              {...form.register('password')}
              id="password"
              type={passwordType}
              placeholder={mode === 'signup' ? `At least ${MIN_PASSWORD_LENGTH} characters` : 'Enter your password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
              disabled={isLoading}
              aria-describedby={form.formState.errors.password ? 'password-error' : undefined}
              className={cn(inputClass, 'pr-16')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute inset-y-0 right-3 text-sm font-medium text-gray-500 transition-colors hover:text-gray-800"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {form.formState.errors.password && (
            <p id="password-error" className="mt-1 text-sm text-red-600" role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        {mode === 'signup' && (
          <div>
            <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium text-gray-700">
              Confirm password
            </label>
            <input
              {...form.register('confirmPassword')}
              id="confirm-password"
              type={passwordType}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              required
              disabled={isLoading}
              aria-describedby={form.formState.errors.confirmPassword ? 'confirm-password-error' : undefined}
              className={inputClass}
            />
            {form.formState.errors.confirmPassword && (
              <p id="confirm-password-error" className="mt-1 text-sm text-red-600" role="alert">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="flex w-full items-center justify-center gap-2 rounded-card bg-primary px-4 py-3 font-medium text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading && (
            <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          {isLoading
            ? mode === 'signup' ? 'Creating account…' : 'Logging in…'
            : mode === 'signup' ? 'Create account' : 'Log in'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-gray-600">
        {switchLabel}{' '}
        <Link
          href={modeHref(switchMode, redirectPath)}
          className="font-medium text-primary hover:text-primary-hover"
        >
          {switchAction}
        </Link>
      </p>
    </>
  )
}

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
