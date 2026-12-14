'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, ChevronRight, Sparkles, Timer } from 'lucide-react'
import { awaitingApproval } from '@/lib/swiggy/availability'
import { PlanPanel, localPlan } from '@/app/swiggy/DemoCheckout'
import { BookingSheet } from '@/components/BookingSheet'
import { CategoryTabs } from '@/components/CategoryTabs'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { MealCard } from '@/components/MealCard'
import { SearchBar } from '@/components/SearchBar'
import {
  BLUR_DATA_URL,
  MEAL_CATEGORIES,
  ORDER_STATUS_META,
  UNSPLASH_MEALS,
  resolvePickupLocation,
} from '@/lib/constants'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { fetchTodayMeals } from '@/lib/meals'
import { withEffectiveStatus } from '@/lib/orderStatus'
import { fetchOrdersApi, subscribeToUserOrders } from '@/lib/ordersClient'
import type { Meal, MenuMeal } from '@/lib/types/meal'
import type { MealCategory } from '@/lib/constants'
import { useIsAuthenticated, useProfileComplete, useUserStore } from '@/stores/userStore'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function getFormattedDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function matchesSearch(meal: Meal, query: string): boolean {
  const term = query.trim().toLowerCase()
  if (!term) return true
  return [meal.name, meal.restaurant_name, meal.restaurant_location, meal.cuisine_type]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(term))
}

export default function TodayPage() {
  const router = useRouter()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const isAuthenticated = useIsAuthenticated()
  const profileComplete = useProfileComplete()
  const user = useUserStore((state) => state.user)

  const [searchTerm, setSearchTerm] = useState('')
  const [category, setCategory] = useState<MealCategory['id']>('all')
  const [selectedMeal, setSelectedMeal] = useState<MenuMeal | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const { data: meals = DEMO_MENU_MEALS } = useSWR('today-meals', fetchTodayMeals, {
    fallbackData: DEMO_MENU_MEALS,
    refreshInterval: 60000,
  })

  const { data: orders, mutate: mutateOrders } = useSWR(
    user?.id ? `orders:${user.id}` : null,
    fetchOrdersApi,
    { refreshInterval: 15000 }
  )

  useEffect(() => {
    if (!mounted) return
    if (localPlan && !isAuthenticated) return
    if (!isAuthenticated) {
      router.replace('/login')
      return
    }
    if (!profileComplete) {
      router.replace('/onboarding')
    }
  }, [mounted, isAuthenticated, profileComplete, router])

  useEffect(() => {
    if (!mounted || !user?.id) return
    return subscribeToUserOrders(user.id, () => {
      void mutateOrders()
    })
  }, [mounted, user?.id, mutateOrders])

  const activeOrder = useMemo(() => {
    return (
      (orders ?? [])
        .map((order) => withEffectiveStatus(order))
        .find((order) => order.status !== 'picked_up') ?? null
    )
  }, [orders])

  const filteredMeals = useMemo(() => {
    return meals.filter((meal) => {
      if (category !== 'all' && meal.dietary_pref !== category) return false
      return matchesSearch(meal, searchTerm)
    })
  }, [meals, category, searchTerm])

  const specials = useMemo(
    () => [...meals].sort((a, b) => b.average_rating - a.average_rating).slice(0, 6),
    [meals]
  )

  const recommended = useMemo(
    () => [...filteredMeals].sort((a, b) => b.average_rating - a.average_rating),
    [filteredMeals]
  )

  const openBooking = (meal: Meal) => {
    setSelectedMeal(meal as MenuMeal)
    setSheetOpen(true)
  }

  if (!mounted) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <LoadingSkeleton variant="page" />
      </main>
    )
  }

  if ((!isAuthenticated && !localPlan) || (isAuthenticated && !profileComplete)) {
    return null
  }

  const greeting = getGreeting()
  const formattedDate = getFormattedDate()
  const firstName = user?.name?.split(' ')[0] || 'there'
  const pickupLocation = resolvePickupLocation(user?.hostel_block)
  const activeStatusMeta = activeOrder ? ORDER_STATUS_META[activeOrder.status] : null

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 pt-4 sm:px-6">
      <section className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-text-secondary">{formattedDate}</p>
          <h1 className="mt-0.5 text-[22px] font-extrabold leading-tight tracking-tight text-text">
            {greeting}, {firstName}
          </h1>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-text-secondary">
            What would you like to eat today?
          </p>
        </div>
        <Link
          href="/orders"
          className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-text shadow-sm transition-colors hover:border-swiggy/50 hover:text-swiggy-dark"
        >
          My Orders
          <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </section>

      {localPlan && <PlanPanel close={()=>setSheetOpen(false)} view={sheetOpen && selectedMeal ? {
        restaurant:selectedMeal.restaurant_name, kitchen:'campus:'+selectedMeal.restaurant_id,
        dish:{ name:selectedMeal.name,price:selectedMeal.price,imageUrl:selectedMeal.image_url,offer:'campus:'+selectedMeal.id }
      } : undefined} />}
      <div className="mt-4">
        <SearchBar value={searchTerm} onChange={setSearchTerm} />
        <Link href={awaitingApproval?'/subscribe':'/swiggy'} className="mt-3 flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-900">
          {awaitingApproval?'View your monthly budget':'Compare nearby menus on Swiggy'}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      {activeOrder && activeStatusMeta && (
        <Link
          href={`/order/${encodeURIComponent(activeOrder.id)}`}
          className="mt-3 flex items-center gap-3 rounded-xl border border-orange-100 bg-primary-soft px-3.5 py-3 transition-colors hover:bg-orange-100/70"
        >
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', activeStatusMeta.dotClass)} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-text">
              {activeOrder.id} · {activeStatusMeta.label}
            </p>
            <p className="truncate text-[12px] text-text-secondary">
              {activeOrder.mealName} · Pickup at {activeOrder.pickupLocation}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-swiggy-dark">
            Track
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
      )}

      <section className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-r from-swiggy to-swiggy-dark p-4 text-white shadow-card">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <Sparkles size={11} aria-hidden="true" />
              Campus favourite
            </span>
            <h2 className="mt-1.5 text-lg font-extrabold leading-tight">
              Fresh mess meals,
              <br />
              zero cooking.
            </h2>
            <p className="mt-1 text-[12px] font-medium text-white/90">
              Verified kitchens · Hygiene rated · Batch pickup at {pickupLocation}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-bold text-swiggy-dark">
              <Timer size={12} aria-hidden="true" />
              Book before 11:15 AM
            </span>
          </div>
          <div className="relative h-[104px] w-[104px] shrink-0 overflow-hidden rounded-full border-4 border-white/25 shadow-lg sm:h-[120px] sm:w-[120px]">
            <Image
              src={UNSPLASH_MEALS.thali}
              alt="Fresh campus thali"
              fill
              placeholder="blur"
              blurDataURL={BLUR_DATA_URL}
              sizes="120px"
              className="object-cover"
            />
          </div>
        </div>
        <span className="absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
        <span className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10" aria-hidden="true" />
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-text">Today&apos;s Special</h2>
            <p className="text-[12px] text-text-secondary">Highest rated by students this week</p>
          </div>
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-swiggy-dark">
            {specials.length} dishes
          </span>
        </div>

        <div className="scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {specials.map((meal, index) => (
            <div key={meal.id} className="w-[248px] shrink-0 snap-start sm:w-[272px]">
              <MealCard meal={meal} preload={index < 2} onSelect={() => openBooking(meal)} />
            </div>
          ))}
        </div>
      </section>

      <section className="mt-7">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-text">Recommended for You</h2>
            <p className="text-[12px] text-text-secondary">
              {searchTerm ? `Results for “${searchTerm.trim()}”` : 'Fresh from verified campus kitchens'}
            </p>
          </div>
          <span className="shrink-0 text-[12px] font-medium text-text-secondary">
            {recommended.length} items
          </span>
        </div>

        <CategoryTabs
          categories={MEAL_CATEGORIES}
          active={category}
          onChange={setCategory}
          className="mb-4"
        />

        {recommended.length === 0 ? (
          <EmptyState
            title="No dishes found"
            description="Try another dish, cuisine or restaurant at your campus."
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('')
                  setCategory('all')
                }}
                className="rounded-button bg-swiggy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-swiggy-dark"
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {recommended.map((meal) => (
              <MealCard key={meal.id} meal={meal} onSelect={() => openBooking(meal)} />
            ))}
          </div>
        )}
      </section>

      {!localPlan && <BookingSheet
        meal={selectedMeal}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />}
    </main>
  )
}
