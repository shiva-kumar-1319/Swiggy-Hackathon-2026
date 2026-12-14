'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, ChevronDown, MapPin } from 'lucide-react'
import { CAMPUS_NAME } from '@/lib/constants'
import { useUserStore } from '@/stores/userStore'

const hiddenPrefixes = ['/login', '/onboarding', '/admin', '/partner', '/api', '/order']
const hiddenExact = ['/', '/about', '/swiggy']

const emptySubscribe = () => () => {}

function getInitials(name?: string | null): string {
  if (!name) return 'MM'
  const parts = name.trim().split(/\s+/).slice(0, 2)
  return parts.map((part) => part.charAt(0).toUpperCase()).join('') || 'MM'
}

export function Header() {
  const pathname = usePathname()
  const user = useUserStore((state) => state.user)
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  if (hiddenExact.includes(pathname) || hiddenPrefixes.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }

  const displayName = mounted ? user?.name : null

  return (
    <header className="sticky top-0 z-40 bg-swiggy text-white shadow-[0_1px_0_rgba(0,0,0,0.06)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/today" className="flex min-w-0 items-center gap-2" aria-label="MessMate home">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15 text-lg font-black">
            M
          </span>
          <span className="min-w-0">
            <span className="block text-lg font-extrabold leading-tight tracking-tight">
              MessMate
            </span>
            <span className="flex items-center gap-1 text-[11px] font-medium text-white/85">
              <MapPin size={11} aria-hidden="true" className="shrink-0" />
              <span className="leading-tight">{CAMPUS_NAME}</span>
              <ChevronDown size={11} aria-hidden="true" className="shrink-0" />
            </span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Notifications"
            className="relative grid h-9 w-9 place-items-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-95"
          >
            <Bell size={21} aria-hidden="true" />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full border border-swiggy bg-white" />
          </button>

          <Link
            href="/dashboard"
            aria-label="Open account"
            className="grid h-9 w-9 place-items-center rounded-full bg-white text-sm font-bold text-swiggy ring-2 ring-white/40 transition-transform active:scale-95"
          >
            {displayName ? getInitials(displayName) : 'MM'}
          </Link>
        </div>
      </div>
    </header>
  )
}
