'use client'

import { PlanPanel, localPlan } from '@/app/swiggy/DemoCheckout'
import { awaitingApproval } from '@/lib/swiggy/availability'
import NextLink from 'next/link'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ChevronRight, Clock, MapPin, ReceiptText } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { Button } from '@/components/ui/Button'
import {
  BLUR_DATA_URL,
  ORDER_STATUS_META,
  formatRupees,
} from '@/lib/constants'
import { withEffectiveStatus } from '@/lib/orderStatus'
import { fetchOrdersApi, subscribeToUserOrders } from '@/lib/ordersClient'
import type { Order } from '@/lib/types/order'
import { useIsAuthenticated, useUserStore } from '@/stores/userStore'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

type OrderTab = 'active' | 'past'

export default function OrdersPage() {
  if (!localPlan) return <OriginalPage />
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <h1 className="text-2xl font-extrabold">My Orders</h1>
    <PlanPanel history />
    <div className="flex gap-6 text-sm font-bold text-orange-800"><NextLink href="/today">Campus meals</NextLink><NextLink href={awaitingApproval?'/subscribe':'/swiggy'}>{awaitingApproval?'Monthly plan':'Swiggy menus'} →</NextLink></div>
  </main>
}

function OriginalPage() {
  const router = useRouter()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const isAuthenticated = useIsAuthenticated()
  const user = useUserStore((state) => state.user)

  const [tab, setTab] = useState<OrderTab>('active')

  const { data, error, isLoading, mutate } = useSWR(
    user?.id ? `orders:${user.id}` : null,
    fetchOrdersApi,
    { refreshInterval: 15000 }
  )

  useEffect(() => {
    if (!mounted) return
    if (!isAuthenticated) {
      router.replace('/login')
    }
  }, [mounted, isAuthenticated, router])

  useEffect(() => {
    if (!mounted || !user?.id) return
    return subscribeToUserOrders(user.id, () => {
      void mutate()
    })
  }, [mounted, user?.id, mutate])

  const orders = useMemo(() => {
    return (data ?? [])
      .map((order) => withEffectiveStatus(order))
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
  }, [data])

  const activeOrders = orders.filter((order) => order.status !== 'picked_up')
  const pastOrders = orders.filter((order) => order.status === 'picked_up')
  const visibleOrders = tab === 'active' ? activeOrders : pastOrders

  if (!mounted || (isLoading && !data)) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <LoadingSkeleton variant="list" />
      </main>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-8 pt-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold leading-tight tracking-tight text-text">My Orders</h1>
          <p className="mt-0.5 text-[13px] text-text-secondary">
            Track pickups and revisit your meals
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-swiggy-dark">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-swiggy" aria-hidden="true" />
          Live
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-white p-1 shadow-sm">
        {([
          { id: 'active', label: 'Active', count: activeOrders.length },
          { id: 'past', label: 'Completed', count: pastOrders.length },
        ] as const).map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setTab(option.id)}
            aria-pressed={tab === option.id}
            className={cn(
              'flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13px] font-bold transition-all',
              tab === option.id
                ? 'bg-swiggy text-white shadow-sm'
                : 'text-text-secondary hover:bg-surface-muted'
            )}
          >
            {option.label}
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                tab === option.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-text-secondary'
              )}
            >
              {option.count}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-600"
        >
          <span>{error instanceof Error ? error.message : 'Could not load your orders.'}</span>
          <button
            type="button"
            onClick={() => void mutate()}
            className="shrink-0 font-bold underline"
          >
            Retry
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {visibleOrders.length === 0 ? (
          <EmptyState
            title={tab === 'active' ? 'No active orders' : 'No completed orders yet'}
            description={
              tab === 'active'
                ? 'Book a fresh meal from today\u2019s menu and your pickup QR will appear here.'
                : 'Your completed pickups will be saved here for easy reordering.'
            }
            icon={<ReceiptText size={56} strokeWidth={1.4} />}
            action={
              <Link
                href="/today"
                className="rounded-button bg-swiggy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-swiggy-dark"
              >
                Browse today&apos;s menu
              </Link>
            }
          />
        ) : (
          visibleOrders.map((order) => <OrderRow key={order.id} order={order} />)
        )}
      </div>

      <div className="mt-5 text-center">
        <Button variant="ghost" onClick={() => router.push('/today')} className="text-sm text-swiggy-dark">
          Book another meal
        </Button>
      </div>
    </main>
  )
}

function OrderRow({ order }: { order: Order }) {
  const statusMeta = ORDER_STATUS_META[order.status]

  return (
    <Link
      href={`/order/${encodeURIComponent(order.id)}`}
      className="flex gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-card transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-orange-50">
        <Image
          src={order.imageUrl}
          alt={order.mealName}
          fill
          placeholder="blur"
          blurDataURL={BLUR_DATA_URL}
          sizes="76px"
          className="object-cover"
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h2 className="line-clamp-1 text-[14px] font-bold text-text">{order.mealName}</h2>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold',
              statusMeta.badgeClass
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dotClass)} aria-hidden="true" />
            {statusMeta.label}
          </span>
        </div>

        <p className="mt-0.5 line-clamp-1 text-[12px] text-text-secondary">
          {order.restaurantName}
          <span className="mx-1 text-gray-300">·</span>
          {order.id}
        </p>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-secondary">
          <span className="inline-flex items-center gap-1">
            <MapPin size={11} className="text-swiggy" aria-hidden="true" />
            {order.pickupLocation}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock size={11} className="text-swiggy" aria-hidden="true" />
            {order.pickupTime}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-[12px] font-semibold text-text">
            {formatRupees(order.totalPrice)}
            <span className="ml-1 font-normal text-text-secondary">· Qty {order.quantity}</span>
          </span>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-swiggy-dark">
            View QR
            <ChevronRight size={13} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  )
}
