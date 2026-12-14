'use client'

import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Clock, MapPin, ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Subscription } from '@/lib/types/subscription'
import { cn } from '@/lib/utils'

type SubscriptionModeProps = {
  mode?: 'subscription'
  subscription: Subscription
  onMarkPickedUp: () => Promise<void>
  className?: string
}

type OrderModeProps = {
  mode: 'order'
  orderId: string
  pickupToken: string
  pickupLocation?: string
  pickupTime?: string
  className?: string
}

export type QRDisplayProps = SubscriptionModeProps | OrderModeProps

export function QRDisplay(props: QRDisplayProps) {
  if (props.mode === 'order') {
    return (
      <OrderQR
        orderId={props.orderId}
        pickupToken={props.pickupToken}
        pickupLocation={props.pickupLocation}
        pickupTime={props.pickupTime}
        className={props.className}
      />
    )
  }

  return (
    <SubscriptionQR
      subscription={props.subscription}
      onMarkPickedUp={props.onMarkPickedUp}
      className={props.className}
    />
  )
}

function OrderQR({
  orderId,
  pickupToken,
  pickupLocation,
  pickupTime,
  className,
}: {
  orderId: string
  pickupToken: string
  pickupLocation?: string
  pickupTime?: string
  className?: string
}) {
  const qrData = pickupToken

  return (
    <section
      className={cn(
        'rounded-2xl border border-gray-100 bg-white p-5 text-center shadow-card',
        className
      )}
    >
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-veg">
        <ShieldCheck size={14} aria-hidden="true" />
        Verified pickup code
      </div>

      <div className="relative mx-auto mt-4 w-fit rounded-2xl border-2 border-dashed border-orange-200 bg-primary-soft/40 p-3">
        <div className="rounded-xl bg-white p-3 shadow-sm">
          <QRCodeSVG
            value={qrData}
            size={192}
            level="M"
            marginSize={1}
            bgColor="#FFFFFF"
            fgColor="#3D4152"
            title={`Pickup QR for order ${orderId}`}
          />
        </div>
        <span className="absolute -left-1.5 -top-1.5 h-4 w-4 rounded-tl-lg border-l-2 border-t-2 border-swiggy" aria-hidden="true" />
        <span className="absolute -right-1.5 -top-1.5 h-4 w-4 rounded-tr-lg border-r-2 border-t-2 border-swiggy" aria-hidden="true" />
        <span className="absolute -bottom-1.5 -left-1.5 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-swiggy" aria-hidden="true" />
        <span className="absolute -bottom-1.5 -right-1.5 h-4 w-4 rounded-br-lg border-b-2 border-r-2 border-swiggy" aria-hidden="true" />
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
        Order ID
      </p>
      <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-text">{orderId}</p>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-dashed border-gray-100 pt-3 text-[12px] text-text-secondary">
        {pickupLocation && (
          <span className="inline-flex items-center gap-1">
            <MapPin size={13} className="text-swiggy" aria-hidden="true" />
            {pickupLocation}
          </span>
        )}
        {pickupTime && (
          <span className="inline-flex items-center gap-1">
            <Clock size={13} className="text-swiggy" aria-hidden="true" />
            {pickupTime}
          </span>
        )}
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-text-secondary">
        Show this QR at the pickup counter. Staff will scan it to hand over your meal.
      </p>
    </section>
  )
}

function SubscriptionQR({
  subscription,
  onMarkPickedUp,
  className = '',
}: Omit<SubscriptionModeProps, 'mode'>) {
  const [status, setStatus] = useState(subscription.status)
  const [isPickedUp, setIsPickedUp] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const qrData = JSON.stringify({
    sid: subscription.id,
    uid: subscription.user_id,
    plan: subscription.plan_type,
    iat: new Date(subscription.start_date).getTime(),
    exp: new Date(subscription.end_date).getTime(),
    nonce: subscription.qr_code?.slice(-8) || 'demo',
  })

  useEffect(() => {
    const channel = supabase
      .channel(`subscription-${subscription.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'subscriptions',
          filter: `id=eq.${subscription.id}`,
        },
        (payload: { new: Subscription }) => {
          const newSubscription = payload.new as Subscription
          setStatus(newSubscription.status)
          if (newSubscription.status === 'picked_up') {
            setIsPickedUp(true)
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [subscription.id])

  const handleMarkPickedUp = useCallback(async () => {
    if (isPickedUp || isLoading) return
    setIsLoading(true)
    try {
      await onMarkPickedUp()
      setIsPickedUp(true)
      setStatus('picked_up')
    } catch (error) {
      console.error('Failed to mark as picked up:', error)
    } finally {
      setIsLoading(false)
    }
  }, [onMarkPickedUp, isPickedUp, isLoading])

  const getStatusConfig = (s: string) => {
    switch (s) {
      case 'active':
        return { label: 'Ready for Pickup', color: 'bg-primary-soft text-swiggy-dark' }
      case 'picked_up':
        return { label: 'Picked Up', color: 'bg-green-100 text-green-800' }
      case 'delivered':
        return { label: 'Delivered', color: 'bg-purple-100 text-purple-800' }
      case 'cancelled':
        return { label: 'Cancelled', color: 'bg-red-100 text-red-800' }
      default:
        return { label: 'Pending', color: 'bg-gray-100 text-gray-800' }
    }
  }

  const statusConfig = getStatusConfig(status)

  return (
    <div className={cn('rounded-2xl border border-gray-100 bg-white p-6 shadow-card', className)}>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-text">Today&apos;s Meal QR</h2>
          <p className="text-sm text-text-secondary">Show this at the pickup point</p>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-sm font-medium', statusConfig.color)}>
          {statusConfig.label}
        </span>
      </div>

      <div className="mb-6 flex flex-col items-center gap-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-inner">
          <QRCodeSVG
            value={qrData}
            size={200}
            level="M"
            marginSize={1}
            bgColor="#FFFFFF"
            fgColor="#1F2937"
            title="Subscription pickup QR"
          />
        </div>

        <div className="text-center">
          <p className="max-w-[200px] truncate font-mono text-xs text-text-secondary">
            ID: {subscription.id.slice(0, 8)}...
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Plan: {subscription.plan_type.charAt(0).toUpperCase() + subscription.plan_type.slice(1)}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {status === 'active' && !isPickedUp ? (
          <button
            onClick={handleMarkPickedUp}
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-button bg-primary px-4 py-3 font-medium text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? 'Marking as picked up...' : 'Mark as Picked Up'}
          </button>
        ) : (
          <div className="w-full rounded-button border border-green-200 bg-green-50 px-4 py-3">
            <p className="text-center font-medium text-green-800">
              {status === 'picked_up'
                ? 'Meal picked up successfully!'
                : `Status: ${statusConfig.label}`}
            </p>
          </div>
        )}

        <div className="rounded-button bg-gray-50 p-4 text-sm text-text-secondary">
          <p className="mb-2 font-medium text-text">Instructions:</p>
          <ul className="list-inside list-disc space-y-1">
            <li>Present this QR code at your hostel&apos;s pickup point</li>
            <li>Staff will scan to verify your meal</li>
            <li>Tap &ldquo;Mark as Picked Up&rdquo; after collecting</li>
            <li>QR refreshes daily at midnight</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
