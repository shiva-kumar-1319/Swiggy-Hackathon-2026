'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useUserStore, useIsAuthenticated, useProfileComplete } from '@/stores/userStore'
import { MealCard } from '@/components/MealCard'
import { QRDisplay } from '@/components/QRDisplay'

interface TodayMenuResponse {
  user: {
    id: string
    name: string
    dietary_pref: string
    budget_range: string
    hostel_block: string
  }
  subscription: {
    id: string
    plan_type: string
    status: string
  }
  meals: Array<{
    meal_id: string
    name: string
    cuisine_type: string
    price: number
    hygiene_score: number
    nutrition_info: Record<string, number> | null
    available_slots: string[]
    match_score: number
    match_reasons: string[]
  }>
  date: string
  meal_count: number
}

export default function TodayPage() {
  const router = useRouter()
  const isAuthenticated = useIsAuthenticated()
  const profileComplete = useProfileComplete()
  const { user } = useUserStore()

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [menuData, setMenuData] = useState<TodayMenuResponse | null>(null)
  const [skeletonCount] = useState(6)

  // Fetch today's personalized menu
  const fetchMenu = useCallback(async () => {
    if (!user) return null

    const response = await fetch(`/api/today-menu?user_id=${user.id}`)
    const data = await response.json()

    if (!response.ok) {
      throw new Error(data.error || 'Failed to fetch menu')
    }

    return data as TodayMenuResponse
  }, [user])

  const refreshMenu = () => {
    setIsLoading(true)
    setError(null)
    void fetchMenu()
      .then((data) => {
        if (data) setMenuData(data)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load today\'s menu')
      })
      .finally(() => {
        setIsLoading(false)
      })
  }

  // Fetch on mount and when user changes
  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login')
      return
    }

    if (!profileComplete) {
      router.push('/onboarding')
      return
    }

    void fetchMenu()
      .then((data) => {
        if (data) setMenuData(data)
        setError(null)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load today\'s menu')
      })
      .finally(() => {
        setIsLoading(false)
      })
  }, [isAuthenticated, profileComplete, fetchMenu, router])

  // Handle mark as picked up
  const handleMarkPickedUp = async (subscriptionId: string) => {
    try {
      const response = await fetch(`/api/subscriptions/${subscriptionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'picked_up' })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update status')
      }

      // Refresh menu to get updated subscription status
      refreshMenu()
    } catch (err) {
      console.error('Failed to mark as picked up:', err)
      // Error is handled by QRDisplay component
    }
  }

  // Format date for display
  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  if (!isAuthenticated || !profileComplete) {
    return null // Will redirect via useEffect
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-bold text-gray-900">MessMate</h1>
              <span className="px-3 py-1 bg-blue-100 text-blue-700 text-sm font-medium rounded-full">
                Today&apos;s Menu
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-gray-900">{menuData?.user?.name || 'Student'}</p>
                <p className="text-xs text-gray-500">{menuData?.user?.hostel_block || 'Hostel'}</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center justify-between" role="alert">
            <span>{error}</span>
            <button
              onClick={refreshMenu}
              className="text-sm font-medium text-red-700 hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-6">
            <div className="h-8 bg-gray-200 rounded-lg w-1/3 animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: skeletonCount }).map((_, i) => (
                <div key={i} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3 animate-pulse">
                  <div className="h-48 bg-gray-200 rounded-lg" />
                  <div className="h-6 bg-gray-200 rounded w-3/4" />
                  <div className="h-4 bg-gray-200 rounded w-1/2" />
                  <div className="h-4 bg-gray-200 rounded w-1/3" />
                  <div className="flex items-center gap-2">
                    <div className="h-6 bg-gray-200 rounded-full w-20" />
                    <div className="h-6 bg-gray-200 rounded-full w-24" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content */}
        {!isLoading && menuData && (
          <>
            {/* Date & Subscription Header */}
            <div className="mb-8">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">
                    {formatDate(menuData.date)}
                  </h2>
                  <p className="text-gray-600 mt-1">
                    {menuData.meal_count} meals available •
                    {menuData.subscription.plan_type.charAt(0).toUpperCase() + menuData.subscription.plan_type.slice(1)} Plan
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-3 py-1 text-sm font-medium rounded-full ${
                    menuData.subscription.status === 'active' ? 'bg-green-100 text-green-800' :
                    menuData.subscription.status === 'picked_up' ? 'bg-blue-100 text-blue-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {menuData.subscription.status.charAt(0).toUpperCase() + menuData.subscription.status.slice(1)}
                  </span>
                </div>
              </div>

              {/* QR Display */}
              <div className="mb-8">
                <QRDisplay
                  subscription={{
                    id: menuData.subscription.id,
                    user_id: menuData.user.id,
                    plan_type: menuData.subscription.plan_type as 'basic' | 'pro' | 'gym',
                    status: menuData.subscription.status as 'active' | 'picked_up' | 'delivered' | 'cancelled' | 'expired' | 'pending',
                    qr_code: '',
                    start_date: new Date(menuData.date).toISOString(),
                    end_date: new Date(new Date(menuData.date).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                    razorpay_order_id: null,
                    razorpay_payment_id: null,
                    created_at: new Date().toISOString()
                  }}
                  onMarkPickedUp={() => handleMarkPickedUp(menuData.subscription.id)}
                />
              </div>
            </div>

            {/* Meals Grid */}
            <div>
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-gray-900">
                  Recommended for You
                </h3>
                <span className="text-sm text-gray-500">
                  {menuData.meals.length} meals
                </span>
              </div>

              {menuData.meals.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
                  <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  <h3 className="mt-4 text-lg font-medium text-gray-900">No meals available</h3>
                  <p className="mt-2 text-gray-500">Check back later or adjust your preferences</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {menuData.meals.map((meal) => (
                    <MealCard
                      key={meal.meal_id}
                      meal={{
                        id: meal.meal_id,
                        restaurant_id: '',
                        name: meal.name,
                        price: meal.price,
                        cuisine_type: meal.cuisine_type,
                        nutrition_info: meal.nutrition_info,
                        available_slots: meal.available_slots,
                        max_capacity: 50,
                        hygiene_score: meal.hygiene_score,
                        dietary_pref: menuData.user.dietary_pref as 'veg' | 'non_veg' | 'vegan',
                        created_at: new Date().toISOString()
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        </main>
      </div>
    )
}