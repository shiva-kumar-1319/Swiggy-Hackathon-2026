'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useSyncExternalStore } from 'react'
import toast from 'react-hot-toast'
import {
  ChevronRight,
  ClipboardList,
  CreditCard,
  LogOut,
  MapPin,
  UserRound,
  UtensilsCrossed,
} from 'lucide-react'
import { formatPhoneDisplay, signOut } from '@/lib/auth'
import { CAMPUS_NAME, DIET_META, resolvePickupLocation } from '@/lib/constants'
import type { DietaryPreference } from '@/lib/types/meal'
import { useUserStore } from '@/stores/userStore'

// Small label/value pair keeps the account summary tidy
function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-gray-50 py-2.5 text-[12.5px] last:border-0">
      <span className="text-text-secondary">{label}</span>
      <span className="text-right font-semibold text-text">{value || 'Not set'}</span>
    </div>
  )
}

function QuickLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string
  icon: typeof UtensilsCrossed
  title: string
  description: string
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-2xl border border-gray-100 bg-white px-3.5 py-3 shadow-card transition-all hover:border-swiggy/40 active:scale-[0.99]"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-swiggy-dark">
        <Icon size={17} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-text">{title}</span>
        <span className="block truncate text-[11px] text-text-secondary">{description}</span>
      </span>
      <ChevronRight
        size={15}
        className="shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-swiggy"
        aria-hidden="true"
      />
    </Link>
  )
}

// Hydration flag avoids rendering persisted auth state during SSR
const emptySubscribe = () => () => {}

function getInitials(name: string | null | undefined): string {
  if (!name) return 'MM'
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return initials || 'MM'
}

export default function DashboardPage() {
  const router = useRouter()
  const user = useUserStore((state) => state.user)
  const isAuthenticated = useUserStore((state) => state.isAuthenticated)
  const profileComplete = useUserStore((state) => state.profileComplete)
  const clearAuth = useUserStore((state) => state.clearAuth)
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  useEffect(() => {
    if (!mounted) return
    if (!isAuthenticated) {
      router.replace('/login')
    } else if (!profileComplete) {
      router.replace('/onboarding')
    }
  }, [mounted, isAuthenticated, profileComplete, router])

  async function handleSignOut() {
    const result = await signOut()
    if (result.success) {
      clearAuth()
      toast.success('Signed out')
      router.replace('/login')
    } else {
      toast.error(result.error || 'Could not sign out')
    }
  }

  if (!mounted || !user) {
    return (
      <main className="mx-auto w-full max-w-3xl space-y-3 px-4 py-4">
        <div className="h-32 animate-pulse rounded-2xl bg-white" />
        <div className="h-40 animate-pulse rounded-2xl bg-white" />
        <div className="h-16 animate-pulse rounded-2xl bg-white" />
      </main>
    )
  }

  const dietKey = user.dietary_pref as DietaryPreference | null
  const diet = dietKey && dietKey in DIET_META ? DIET_META[dietKey] : null

  return (
    <main className="mx-auto w-full max-w-3xl space-y-3.5 px-4 pb-6 pt-4">
      <section className="rounded-2xl bg-gradient-to-r from-swiggy to-swiggy-dark p-4 text-white shadow-card">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/20 text-base font-black">
            {getInitials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/75">
              Your account
            </p>
            <h1 className="truncate text-[17px] font-extrabold leading-tight">
              Hi, {user.name || 'MessMate student'}
            </h1>
            <p className="text-[12px] text-white/85">
              {user.email || (user.phone ? formatPhoneDisplay(user.phone) : 'Email account')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 transition-all hover:bg-white/25 active:scale-95"
          >
            <LogOut size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {diet && (
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold">
              {diet.emoji} {diet.label}
            </span>
          )}
          {user.budget_range && (
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold">
              ₹{user.budget_range}
            </span>
          )}
          {user.hostel_block && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold">
              <MapPin size={11} aria-hidden="true" />
              {resolvePickupLocation(user.hostel_block)}
            </span>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card">
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5">
          <div className="flex items-center gap-2">
            <UserRound size={16} className="text-swiggy" aria-hidden="true" />
            <h2 className="text-[14px] font-bold text-text">Profile</h2>
          </div>
          <Link
            href="/onboarding"
            className="rounded-full bg-primary-soft px-3 py-1 text-[11px] font-bold text-swiggy-dark transition-colors hover:bg-orange-100"
          >
            Edit
          </Link>
        </div>
        <div className="px-4 pb-1.5 pt-1">
          <Detail label="Diet" value={diet ? `${diet.emoji} ${diet.label}` : user.dietary_pref} />
          <Detail
            label="Monthly budget"
            value={user.budget_range ? `₹${user.budget_range}` : null}
          />
          <Detail label="Hostel block" value={user.hostel_block} />
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="px-1 text-[13px] font-bold text-text">Quick actions</h2>
        <div className="grid gap-2.5 sm:grid-cols-3">
          <QuickLink
            href="/today"
            icon={UtensilsCrossed}
            title="Today's menu"
            description="See what's cooking"
          />
          <QuickLink
            href="/orders"
            icon={ClipboardList}
            title="My orders"
            description="Track your pickups"
          />
          <QuickLink
            href="/subscribe"
            icon={CreditCard}
            title="Your plan"
            description="Compare or renew"
          />
        </div>
      </section>

      <p className="px-1 text-center text-[10.5px] text-text-secondary">
        MessMate · {CAMPUS_NAME} · QR verified pickups
      </p>
    </main>
  )
}
