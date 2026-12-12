'use client'

import { Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { ArrowLeft, CheckCircle2, Clock, MapPin, ReceiptText, Store } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { QRDisplay } from '@/components/QRDisplay'
import { StatusTracker } from '@/components/StatusTracker'
import { Button } from '@/components/ui/Button'
import {
  BLUR_DATA_URL,
  DIET_META,
  ORDER_STATUS_META,
  formatRupees,
} from '@/lib/constants'
import {
  getOrder,
  markOrderPickedUp,
  readOrders,
  subscribeOrders,
  withEffectiveStatus,
} from '@/lib/orderStore'
import type { Order } from '@/lib/types/order'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

const STATUS_COPY = {
  booked: {
    title: 'Booking confirmed',
    message: 'Your meal is booked. The kitchen will start preparing it shortly.',
  },
  preparing: {
    title: 'Your meal is being prepared',
    message: 'The kitchen is cooking your meal fresh. Head over at your pickup time.',
  },
  ready: {
    title: 'Ready for pickup!',
    message: 'Your meal is ready at the counter. Show the QR code below to collect it.',
  },
  picked_up: {
    title: 'Meal picked up',
    message: 'Enjoy your meal! Thanks for reducing food waste with MessMate.',
  },
} as const

export default function OrderPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
          <LoadingSkeleton variant="page" />
        </main>
      }
    >
      <OrderPageContent />
    </Suspense>
  )
}

function OrderPageContent() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const orderId = decodeURIComponent(params?.id ?? '')

  const [order, setOrder] = useState<Order | null>(null)
  const [isLocal, setIsLocal] = useState(false)
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  useEffect(() => {
    if (!mounted || !orderId) return

    const sync = () => {
      const found = getOrder(orderId)
      setOrder(found ? withEffectiveStatus(found) : null)
      setIsLocal(readOrders().some((localOrder) => localOrder.id === orderId))
    }

    sync()
    const unsubscribe = subscribeOrders(sync)
    const interval = window.setInterval(sync, 5000)

    return () => {
      unsubscribe()
      window.clearInterval(interval)
    }
  }, [mounted, orderId])

  const handlePickedUp = () => {
    if (!order) return
    const updated = markOrderPickedUp(order.id)
    if (updated) {
      setOrder(withEffectiveStatus(updated))
      toast.success('Meal marked as picked up')
    }
  }

  if (!mounted) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <LoadingSkeleton variant="page" />
      </main>
    )
  }

  if (!order) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <EmptyState
          title="Order not found"
          description="This order may have expired or belongs to another device."
          action={
            <Button onClick={() => router.push('/orders')} size="sm">
              View my orders
            </Button>
          }
        />
      </main>
    )
  }

  const statusMeta = ORDER_STATUS_META[order.status]
  const copy = STATUS_COPY[order.status]
  const diet = DIET_META[order.dietaryPref]
  const createdLabel = order.timeLabel
    ? order.timeLabel
    : new Date(order.createdAt).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      })

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 pb-10">
      <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-gray-100 bg-white/95 px-4 backdrop-blur-md">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="grid h-9 w-9 place-items-center rounded-full text-text transition-colors hover:bg-gray-100 active:scale-95"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[15px] font-bold leading-tight text-text">Order Details</h1>
          <p className="text-[11px] text-text-secondary">{order.id}</p>
        </div>
        <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold', statusMeta.badgeClass)}>
          <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dotClass)} aria-hidden="true" />
          {statusMeta.label}
        </span>
      </div>

      <div className="px-4 pt-4">
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-swiggy to-swiggy-dark p-4 text-white shadow-card">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20">
              {order.status === 'picked_up' ? (
                <CheckCircle2 size={22} aria-hidden="true" />
              ) : (
                <Clock size={22} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold leading-tight">{copy.title}</h2>
              <p className="mt-1 text-[12px] leading-relaxed text-white/85">{copy.message}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-white/15 px-3 py-2 text-[12px] font-medium">
            <span className="inline-flex items-center gap-1">
              <MapPin size={13} aria-hidden="true" />
              {order.pickupLocation}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock size={13} aria-hidden="true" />
              {order.pickupTime}
            </span>
          </div>
        </section>

        <div className="mt-4">
          <QRDisplay
            mode="order"
            orderId={order.id}
            pickupLocation={order.pickupLocation}
            pickupTime={order.pickupTime}
          />
        </div>

        <section className="mt-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-card">
          <h2 className="text-sm font-bold text-text">Order status</h2>
          <StatusTracker status={order.status} className="mt-4" />
          {order.status === 'ready' && isLocal && (
            <Button fullWidth className="mt-5 h-11 rounded-xl font-bold" onClick={handlePickedUp}>
              Mark as Picked Up
            </Button>
          )}
          {!isLocal && (
            <p className="mt-3 text-center text-[11px] text-text-secondary">
              Sample order · QR view only
            </p>
          )}
        </section>

        <section className="mt-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-secondary">
            <ReceiptText size={13} aria-hidden="true" />
            Meal details
          </div>

          <div className="mt-3 flex gap-3">
            <div className="relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-xl bg-orange-50">
              <Image
                src={order.imageUrl}
                alt={order.mealName}
                fill
                placeholder="blur"
                blurDataURL={BLUR_DATA_URL}
                sizes="64px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="line-clamp-2 text-[14px] font-bold leading-snug text-text">
                  {order.mealName}
                </h3>
                <span className="shrink-0 text-sm font-extrabold text-text">{formatRupees(order.totalPrice)}</span>
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-[12px] text-text-secondary">
                <Store size={12} aria-hidden="true" />
                <span className="truncate">{order.restaurantName}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-text-secondary">
                <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold', diet.badgeClass)}>
                  {diet.emoji} {diet.label}
                </span>
                <span>Qty {order.quantity}</span>
                <span>·</span>
                <span className="font-semibold capitalize">{order.slot}</span>
              </div>
            </div>
          </div>

          <dl className="mt-4 space-y-1.5 border-t border-dashed border-gray-100 pt-3 text-[12px]">
            <div className="flex justify-between text-text-secondary">
              <dt>Order placed</dt>
              <dd className="font-medium text-text">{createdLabel}</dd>
            </div>
            <div className="flex justify-between text-text-secondary">
              <dt>Pickup slot</dt>
              <dd className="font-medium text-text">{order.pickupTime}</dd>
            </div>
            <div className="flex justify-between text-text-secondary">
              <dt>Booking for</dt>
              <dd className="font-medium text-text">{order.studentName}</dd>
            </div>
            <div className="flex justify-between border-t border-dashed border-gray-100 pt-2 text-[13px] font-bold text-text">
              <dt>Total paid</dt>
              <dd>{formatRupees(order.totalPrice)}</dd>
            </div>
          </dl>
        </section>

        <div className="mt-4 rounded-xl bg-primary-soft px-4 py-3 text-[11px] leading-relaxed text-swiggy-dark">
          <span className="font-bold">Pickup tip:</span> Reach {order.pickupLocation} during{' '}
          {order.pickupTime}. Keep this QR ready — the mess partner scans it before handing
          over your meal.
        </div>

        <Link
          href="/orders"
          className="mt-4 flex items-center justify-center gap-1 text-[13px] font-semibold text-swiggy-dark hover:underline"
        >
          View all orders
        </Link>
      </div>
    </main>
  )
}
