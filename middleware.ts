import { createServerClient, type CookieOptions } from '@supabase/auth-helpers-nextjs'
import { NextResponse, type NextRequest } from 'next/server'

// Paths that require authentication but allow incomplete profiles
// /dashboard is guarded client-side because Supabase sessions live in browser storage
const authRequiredPaths = ['/menu', '/subscription', '/profile']

// Paths that require complete profile
const profileRequiredPaths = ['/menu', '/subscription']

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  
  // Create Supabase client for middleware
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options })
        }
      }
    }
  )

  // Get session from Supabase Auth
  const { data: { session } } = await supabase.auth.getSession()

  // Check if path requires authentication
  const requiresAuth = authRequiredPaths.some(path => pathname.startsWith(path))
  
  // Check if path requires complete profile
  const requiresProfile = profileRequiredPaths.some(path => pathname.startsWith(path))

  // If user is not authenticated and trying to access protected route
  if (!session && requiresAuth) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // If user is authenticated and trying to access login page, redirect to dashboard
  if (session && pathname === '/login') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // If user is authenticated, check profile completeness for profile-required paths
  if (session && requiresProfile) {
    // Fetch user profile from database
    const { data: user } = await supabase
      .from('users')
      .select('name, dietary_pref, budget_range')
      .eq('id', session.user.id)
      .single()

    const profileComplete = !!(
      user?.name &&
      user?.dietary_pref &&
      user?.budget_range
    )

    // If profile incomplete and not already on onboarding, redirect to onboarding
    if (!profileComplete && pathname !== '/onboarding') {
      return NextResponse.redirect(new URL('/onboarding', request.url))
    }

    // If profile complete and on onboarding page, redirect to dashboard
    if (profileComplete && pathname === '/onboarding') {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  // Allow request to continue
  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     * - api routes (handled separately)
     */
    '/((?!_next/static|_next/image|favicon.ico|public|api).*)',
  ],
}