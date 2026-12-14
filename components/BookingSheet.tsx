'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { CheckCircle2, Clock, MapPin, Minus, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import {
  BLUR_DATA_URL,
  DIET_META,
  FALLBACK_MEAL_IMAGE,
  MEAL_SLOTS,
  formatRupees,
  resolvePickupLocation,
} from '@/lib/constants'
import { createOrderApi } from '@/lib/ordersClient'
import type { Meal } from '@/lib/types/meal'
import type { MealSlotId, Order } from '@/lib/types/order'
import { useUserStore } from '@/stores/userStore'
import { cn } from '@/lib/utils'

interface BookingSheetProps {
  meal: Meal | null
  open: boolean
  onClose: () => void
}

export function BookingSheet({ meal, open, onClose }: BookingSheetProps) {
  if (!open || !meal) return null

  return <BookingSheetDialog meal={meal} onClose={onClose} />
}

function BookingSheetDialog({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const router = useRouter()
  const user = useUserStore((state) => state.user)
  const [quantity, setQuantity] = useState(1)
  const [slot, setSlot] = useState<MealSlotId>('lunch')
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const idempotencyKeyRef = useRef<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const slotDetails = useMemo(
    () => MEAL_SLOTS.find((option) => option.id === slot) ?? MEAL_SLOTS[0],
    [slot]
  )

  const diet = DIET_META[meal.dietary_pref]
  const total = meal.price * quantity
  const pickupLocation = resolvePickupLocation(user?.hostel_block)

  const handleConfirm = async () => {
    if (!user) {
      toast.error('Please sign in to book a meal')
      return
    }
    if (isSubmitting) return

    setIsSubmitting(true)
    setSubmitError(null)

    const idempotencyKey = idempotencyKeyRef.current ?? crypto.randomUUID()
    idempotencyKeyRef.current = idempotencyKey

    try {
      const order = await createOrderApi(
        { mealId: meal.id, quantity, slot },
        idempotencyKey
      )
      setPlacedOrder(order)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not confirm your booking.'
      setSubmitError(message)
      toast.error(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetIdempotencyKey = () => {
    idempotencyKeyRef.current = null
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] animate-fadeIn md:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={placedOrder ? 'Booking confirmed' : `Book ${meal.name}`}
      onClick={onClose}
    >
      <div
        className="animate-slideUp max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-2xl md:max-w-md md:animate-pop md:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {placedOrder ? (
          <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-green-50 text-veg">
              <CheckCircle2 size={38} strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-text">Order Confirmed!</h2>
              <p className="text-sm text-text-secondary">
                Your meal is booked for <span className="font-semibold text-text">{slotDetails.label}</span>.
              </p>
            </div>

            <div className="w-full rounded-xl border border-dashed border-orange-200 bg-primary-soft/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-swiggy-dark">
                Order ID
              </p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-text">
                {placedOrder.id}
              </p>
              <p className="mt-2 text-xs text-text-secondary">
                Show this order QR at {pickupLocation} to collect your meal.
              </p>
            </div>

            <div className="flex w-full flex-col gap-2">
              <Button
                fullWidth
                className="h-12 rounded-xl text-base font-bold"
                onClick={() => {
                  onClose()
                  router.push(`/order/${encodeURIComponent(placedOrder.id)}`)
                }}
              >
                View Order QR
              </Button>
              <Button variant="ghost" fullWidth className="h-10" onClick={onClose}>
                Back to menu
              </Button>
            </div>
          </div>
        ) : (
          <div className="pb-5">
            <div className="sticky top-0 z-10 flex justify-center bg-white pt-2.5">
              <span className="h-1 w-10 rounded-full bg-gray-200" aria-hidden="true" />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close booking sheet"
                className="absolute right-3 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-text-secondary transition-colors hover:bg-gray-200 active:scale-95"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="px-5 pt-3">
              <div className="flex gap-3">
                <div className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-xl bg-orange-50">
                  <Image
                    src={meal.image_url || FALLBACK_MEAL_IMAGE}
                    alt={meal.name}
                    fill
                    placeholder="blur"
                    blurDataURL={BLUR_DATA_URL}
                    sizes="76px"
                    className="object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold', diet.badgeClass, 'rounded-full border px-2 py-0.5')}>
                    {diet.emoji} {diet.label}
                  </span>
                  <h2 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug text-text">
                    {meal.name}
                  </h2>
                  <p className="mt-0.5 line-clamp-1 text-xs text-text-secondary">
                    {meal.restaurant_name || 'Campus Kitchen'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl bg-surface-muted px-3 py-2.5">
                <MapPin size={16} className="shrink-0 text-swiggy" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-text-secondary">Pickup at</p>
                  <p className="truncate text-[13px] font-semibold text-text">{pickupLocation}</p>
                </div>
                <Clock size={16} className="shrink-0 text-swiggy" aria-hidden="true" />
                <p className="text-[12px] font-semibold text-text">{slotDetails.window}</p>
              </div>

              <div className="mt-5">
                <h3 className="text-sm font-bold text-text">Choose your slot</h3>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {MEAL_SLOTS.map((option) => {
                    const selected = option.id === slot
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setSlot(option.id)
                          resetIdempotencyKey()
                        }}
                        aria-pressed={selected}
                        className={cn(
                          'rounded-xl border p-3 text-left transition-all active:scale-[0.98]',
                          selected
                            ? 'border-swiggy bg-primary-soft shadow-sm'
                            : 'border-gray-200 bg-white hover:border-swiggy/40'
                        )}
                      >
                        <span className="flex items-center justify-between">
                          <span className="text-sm font-bold text-text">{option.label}</span>
                          <span
                            className={cn(
                              'grid h-4 w-4 place-items-center rounded-full border-2',
                              selected ? 'border-swiggy' : 'border-gray-300'
                            )}
                            aria-hidden="true"
                          >
                            {selected && <span className="h-2 w-2 rounded-full bg-swiggy" />}
                          </span>
                        </span>
                        <span className="mt-1 block text-[11px] text-text-secondary">{option.window}</span>
                        <span className="mt-0.5 block text-[10px] font-medium text-swiggy-dark">{option.cutoff}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-text">Quantity</h3>
                  <p className="text-[11px] text-text-secondary">Max 4 meals per booking</p>
                </div>
                <div className="flex items-center gap-3 rounded-full border border-gray-200 px-1.5 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((current) => Math.max(1, current - 1))
                      resetIdempotencyKey()
                    }}
                    disabled={quantity <= 1}
                    aria-label="Decrease quantity"
                    className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-swiggy-dark transition-colors hover:bg-orange-100 disabled:opacity-40 active:scale-95"
                  >
                    <Minus size={14} aria-hidden="true" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold text-text" aria-live="polite">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((current) => Math.min(4, current + 1))
                      resetIdempotencyKey()
                    }}
                    disabled={quantity >= 4}
                    aria-label="Increase quantity"
                    className="grid h-7 w-7 place-items-center rounded-full bg-swiggy text-white transition-colors hover:bg-swiggy-dark disabled:opacity-40 active:scale-95"
                  >
                    <Plus size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-gray-100 bg-surface-muted/70 p-3.5 text-[13px]">
                <div className="flex items-center justify-between text-text-secondary">
                  <span>Item total</span>
                  <span>{formatRupees(total)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-text-secondary">
                  <span>Platform fee</span>
                  <span className="font-semibold text-veg">₹0</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-gray-200 pt-2.5 text-sm font-bold text-text">
                  <span>To pay</span>
                  <span>{formatRupees(total)}</span>
                </div>
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-center text-[12px] font-medium text-red-600"
                >
                  {submitError}
                </p>
              )}

              <Button
                fullWidth
                className="mt-4 h-12 rounded-xl text-base font-bold active:scale-[0.99]"
                onClick={() => void handleConfirm()}
                isLoading={isSubmitting}
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? 'Confirming booking...'
                  : `Confirm Booking A� ${formatRupees(total)}`}
              </Button>
              <p className="mt-2 text-center text-[10px] text-text-secondary">
                Cancel free up to 30 minutes before your slot
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
