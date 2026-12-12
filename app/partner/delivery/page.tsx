'use client'

import Link from 'next/link'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { QRScanner } from '@/components/QRScanner'
import { parseQRCodeString } from '@/lib/qr'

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
  const [isLoading, setIsLoading] = useState(false)
  const [isDelivering, setIsDelivering] = useState(false)

  const lookupSubscription = async (rawValue: string) => {
    const parsed = parseQRCodeString(rawValue)
    const subscriptionId = parsed?.subscriptionId || rawValue.trim()
    setScannedId(subscriptionId)
    setIsLoading(true)
    setSubscription(null)

    try {
      const response = await fetch(`/api/subscriptions/${subscriptionId}`)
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

  const markDelivered = async () => {
    if (!subscription) return
    setIsDelivering(true)

    try {
      const updateStatus = async (status: string) => {
        const response = await fetch(`/api/subscriptions/${subscription.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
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
          <p className="text-sm text-ink-muted">Scan the student QR and confirm the hand-off.</p>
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

      <QRScanner onScan={(value) => void lookupSubscription(value)} disabled={isLoading || isDelivering} />

      {isLoading && <LoadingSkeleton variant="card" />}

      {!isLoading && !subscription && (
        <EmptyState
          title="No student scanned yet"
          description="Scan a QR code or paste the payload above to load a subscription."
        />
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
