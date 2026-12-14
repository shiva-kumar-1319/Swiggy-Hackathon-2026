'use client'

import { demoRequest, hostedDemo } from '@/lib/plan/client'
import Link from 'next/link'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { QRScanner } from '@/components/QRScanner'
import { parseQRCodeString } from '@/lib/qr'
import { redeemOrderPickupApi } from '@/lib/ordersClient'
import type { Order } from '@/lib/types/order'
import type { PlanOrder } from '@/lib/plan/store'

interface DeliverySubscription {
  id: string
  user_id: string
  plan_type: string
  status: string
  start_date: string | null
  end_date: string | null
}

// Delivery partners scan a student QR, confirm the subscription, then mark it delivered
export default function DeliveryPartnerPage() {
  const [batchId, setBatchId] = useState('batch_demo_001')
  const [scannedId, setScannedId] = useState<string | null>(null)
  const [subscription, setSubscription] = useState<DeliverySubscription | null>(null)
  const [pickupOrder, setPickupOrder] = useState<Order | null>(null)
  const [demoPickup, setDemoPickup] = useState<PlanOrder | null>(null)
  const [alreadyPickedUp, setAlreadyPickedUp] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isDelivering, setIsDelivering] = useState(false)
  const [partnerKey, setPartnerKey] = useState(() =>
    typeof window === 'undefined' ? '' : window.sessionStorage.getItem('messmate-partner-key') ?? '')

  const partnerHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {}
    if (partnerKey.trim()) headers['x-partner-key'] = partnerKey.trim()
    return headers
  }

  const lookupOrder = async (token: string) => {
    setScannedId(token.slice(0, 16))
    setIsLoading(true)
    setSubscription(null)
    setPickupOrder(null)

    try {
      const result = await redeemOrderPickupApi(token)
      setPickupOrder(result.order)
      setAlreadyPickedUp(result.alreadyPickedUp)
      toast.success(
        result.alreadyPickedUp
          ? 'This meal order was already picked up'
          : 'Order pickup confirmed'
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not verify pickup QR'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  const lookupSubscription = async (rawValue: string) => {
    const parsed = parseQRCodeString(rawValue)
    const subscriptionId = parsed?.subscriptionId || rawValue.trim()
    setScannedId(subscriptionId)
    setIsLoading(true)
    setSubscription(null)
    setPickupOrder(null)

    try {
      const response = await fetch(`/api/subscriptions/${subscriptionId}`, {
        headers: partnerHeaders()
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Subscription not found')
      }
      setSubscription(data.subscription)
      toast.success('Student subscription verified')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not verify QR code'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  const verifyDemo = async (token: string) => {
    setIsLoading(true)
    setSubscription(null)
    setPickupOrder(null)
    setScannedId(null)
    try {
      const response = await demoRequest('/api/swiggy/plan',{action:'pickup',token},partnerHeaders())
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Invalid demo code')
      setAlreadyPickedUp(result.alreadyPickedUp)
      setDemoPickup(result.order)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not verify this code.')
    } finally { setIsLoading(false) }
  }

  const handleScan = (rawValue: string) => {
    const value = rawValue.trim()
    setDemoPickup(null)
    if (value.startsWith('MMD1.')) {
      void verifyDemo(value)
      return
    }
    if (value.startsWith('MMO1.')) {
      void lookupOrder(value)
      return
    }
    void lookupSubscription(value)
  }

  const markDelivered = async () => {
    if (!subscription) return
    setIsDelivering(true)

    try {
      const updateStatus = async (status: string) => {
        const response = await fetch(`/api/subscriptions/${subscription.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...partnerHeaders()
          },
          body: JSON.stringify({ status })
        })
        const data = await response.json()
        if (!response.ok) {
          throw new Error(data.error || `Could not mark ${status}`)
        }
        return data.subscription as DeliverySubscription
      }

      let updated = subscription
      if (subscription.status === 'active') {
        updated = await updateStatus('picked_up')
      }
      if (updated.status !== 'delivered') {
        updated = await updateStatus('delivered')
      }

      setSubscription(updated)
      toast.success(`Batch ${batchId}: meal delivered`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Delivery update failed')
    } finally {
      setIsDelivering(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">Delivery partner</p>
          <h1 className="text-2xl font-bold text-ink">Batch drop-off</h1>
          <p className="text-sm text-ink-muted">Enter your delivery key or sign in as staff. Scanning a plan QR deducts the reserved amount immediately.</p>
        </div>
        <Link href="/partner/dashboard">
          <Button variant="secondary" size="sm">Partner dashboard</Button>
        </Link>
      </header>

      <Card padding="md" className="space-y-2">
        <label htmlFor="batch_id" className="text-sm font-medium text-ink">
          Active batch
        </label>
        <input
          id="batch_id"
          value={batchId}
          onChange={(event) => setBatchId(event.target.value)}
          className="w-full rounded-button border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </Card>

      <Card padding="md" className="space-y-2">
        <label htmlFor="partner_key" className="text-sm font-medium text-ink">
          Partner access key
        </label>
        <input
          id="partner_key"
          type="password"
          autoComplete="off"
          value={partnerKey}
          onChange={(event) => {
            const value = event.target.value
            setPartnerKey(value)
            if (value.trim()) {
              window.sessionStorage.setItem('messmate-partner-key', value.trim())
            } else {
              window.sessionStorage.removeItem('messmate-partner-key')
            }
          }}
          placeholder="Delivery key or signed-in staff session"
          className="w-full rounded-button border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
        <p className="text-xs text-ink-muted">
          Use the delivery key for this kitchen, or sign in as a <Link href="/partner/sales" className="font-bold text-orange-800">manager</Link> or <Link href="/admin" className="font-bold text-orange-800">admin</Link> in this browser. Leave the key blank when signed in. {hostedDemo && 'For this preview, use the same browser as the student and open the admin demo first.'}
        </p>
      </Card>

      <QRScanner onScan={handleScan} disabled={isLoading || isDelivering} />

      {isLoading && <LoadingSkeleton variant="card" />}

      {demoPickup && <Card className="space-y-2">
        <p className="text-xs font-semibold uppercase text-orange-800">MessMate demo · {demoPickup.id}</p>
        <h2 className="text-lg font-bold" role="status">{alreadyPickedUp ? 'Already collected. Do not hand out again.' : 'Demo pickup confirmed'}</h2>
        <p>₹{demoPickup.total} {alreadyPickedUp ? 'already deducted · no second charge' : 'deducted from monthly plan'}</p>
        <p>{demoPickup.quantity} × {demoPickup.meal}</p>
        <p className="text-sm text-stone-600">{demoPickup.restaurant} · {demoPickup.pickup}</p>
      </Card>}

      {!isLoading && !subscription && !pickupOrder && !demoPickup && (
        <EmptyState
          title="No student scanned yet"
          description="Scan a meal order or subscription QR code to verify the hand-off."
        />
      )}

      {pickupOrder && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                {alreadyPickedUp ? 'Order already picked up' : 'Order pickup confirmed'}
              </h2>
              <p className="text-sm text-ink-muted">ID: {pickupOrder.id}</p>
            </div>
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase text-primary-hover">
              {pickupOrder.status.replace('_', ' ')}
            </span>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Student</dt>
              <dd className="font-medium text-ink">{pickupOrder.studentName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Meal</dt>
              <dd className="font-medium text-ink">{pickupOrder.mealName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Pickup</dt>
              <dd className="font-medium text-ink">{pickupOrder.pickupLocation}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Slot</dt>
              <dd className="font-medium capitalize text-ink">
                {pickupOrder.slot} A� Qty {pickupOrder.quantity}
              </dd>
            </div>
          </dl>
          <p className="rounded-button bg-green-50 px-3 py-2 text-sm text-green-800">
            {alreadyPickedUp
              ? 'This signed pickup code was already redeemed. No duplicate hand-off is recorded.'
              : 'The student order is now marked picked up. Status updates live in their app.'}
          </p>
        </Card>
      )}

      {subscription && (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">Subscription verified</h2>
              <p className="text-sm text-ink-muted">ID: {subscription.id}</p>
            </div>
            <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold uppercase text-primary-hover">
              {subscription.status}
            </span>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-ink-muted">Student</dt>
              <dd className="font-medium text-ink">{subscription.user_id}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Plan</dt>
              <dd className="font-medium capitalize text-ink">{subscription.plan_type}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Valid from</dt>
              <dd className="font-medium text-ink">{subscription.start_date?.slice(0, 10) || 'Today'}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Valid until</dt>
              <dd className="font-medium text-ink">{subscription.end_date?.slice(0, 10) || 'Active'}</dd>
            </div>
          </dl>
          <Button
            fullWidth
            onClick={() => void markDelivered()}
            isLoading={isDelivering}
            disabled={subscription.status === 'delivered'}
          >
            {subscription.status === 'delivered' ? 'Already delivered' : 'Mark meal delivered'}
          </Button>
        </Card>
      )}

      {scannedId && !subscription && !isLoading && (
        <p className="text-center text-xs text-ink-muted">Last scanned ID: {scannedId}</p>
      )}
    </main>
  )
}
