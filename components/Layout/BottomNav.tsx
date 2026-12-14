'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, ReceiptText, User, UtensilsCrossed } from 'lucide-react'
import { cn } from '@/lib/utils'

interface NavItem {
  href: string
  label: string
  icon: typeof Home
  matches: (pathname: string) => boolean
}

const navItems: NavItem[] = [
  {
    href: '/today',
    label: 'Home',
    icon: Home,
    matches: (pathname) => pathname === '/today' || pathname.startsWith('/today/'),
  },
  {
    href: '/orders',
    label: 'Orders',
    icon: ReceiptText,
    matches: (pathname) => pathname.startsWith('/orders') || pathname.startsWith('/order/'),
  },
  {
    href: '/subscribe',
    label: 'Plans',
    icon: UtensilsCrossed,
    matches: (pathname) => pathname.startsWith('/subscribe'),
  },
  {
    href: '/dashboard',
    label: 'Profile',
    icon: User,
    matches: (pathname) => pathname.startsWith('/dashboard'),
  },
]

const hiddenPrefixes = ['/admin', '/partner', '/login', '/onboarding', '/api', '/order/']
const hiddenExact = ['/', '/about', '/swiggy']

export function BottomNav() {
  const pathname = usePathname()

  if (hiddenExact.includes(pathname) || hiddenPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }

  return (
    <nav
      aria-label="Primary"
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-gray-100 bg-white/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around">
        {navItems.map((item) => {
          const active = item.matches(pathname)
          const Icon = item.icon

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center gap-0.5 px-2 pb-1.5 pt-2 text-[11px] font-medium transition-colors',
                  active ? 'text-swiggy' : 'text-text-secondary hover:text-text'
                )}
              >
                <span
                  className={cn(
                    'absolute -top-px h-0.5 w-8 rounded-full bg-swiggy transition-opacity',
                    active ? 'opacity-100' : 'opacity-0'
                  )}
                  aria-hidden="true"
                />
                <Icon
                  size={22}
                  strokeWidth={active ? 2.4 : 1.9}
                  className={cn('transition-transform duration-200', active && 'scale-105')}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
