'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { QRCodeSVG } from 'qrcode.react'
import { Subscription } from '@/lib/types/subscription'

interface QRDisplayProps {
  subscription: Subscription
  onMarkPickedUp: () => Promise<void>
  className?: string
}

/**
 * QR Code Display Component with Realtime Status
 * Shows QR code for meal pickup and listens to Supabase Realtime for status updates
 * Status: active -> picked_up -> delivered
 */
export function QRDisplay({ subscription, onMarkPickedUp, className = '' }: QRDisplayProps) {
  const [status, setStatus] = useState(subscription.status)
  const [isPickedUp, setIsPickedUp] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const supabase = createClientComponentClient()

  // Generate QR code data string
  const qrData = JSON.stringify({
    sid: subscription.id,
    uid: subscription.user_id,
    plan: subscription.plan_type,
    iat: new Date(subscription.start_date).getTime(),
    exp: new Date(subscription.end_date).getTime(),
    nonce: subscription.qr_code?.slice(-8) || 'demo'
  })

  // Listen to Supabase Realtime for subscription status changes
  useEffect(() => {
    const channel = supabase
      .channel(`subscription-${subscription.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'subscriptions',
          filter: `id=eq.${subscription.id}`
        },
        (payload) => {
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
  }, [supabase, subscription.id])

  // Handle mark as picked up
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

  // Status display helper
  const getStatusConfig = (s: string) => {
    switch (s) {
      case 'active':
        return { label: 'Ready for Pickup', color: 'bg-blue-100 text-blue-800', icon: '📱' }
      case 'picked_up':
        return { label: 'Picked Up', color: 'bg-green-100 text-green-800', icon: '✅' }
      case 'delivered':
        return { label: 'Delivered', color: 'bg-purple-100 text-purple-800', icon: '📦' }
      case 'cancelled':
        return { label: 'Cancelled', color: 'bg-red-100 text-red-800', icon: '❌' }
      default:
        return { label: 'Pending', color: 'bg-gray-100 text-gray-800', icon: '⏳' }
    }
  }

  const statusConfig = getStatusConfig(status)

  return (
    <div className={`bg-white rounded-xl border border-gray-200 p-6 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Today&apos;s Meal QR</h2>
          <p className="text-sm text-gray-500">Show this at the pickup point</p>
        </div>
        <span className={`px-3 py-1 text-sm font-medium rounded-full ${statusConfig.color} flex items-center gap-1`}>
          <span>{statusConfig.icon}</span>
          {statusConfig.label}
        </span>
      </div>

      {/* QR Code */}
      <div className="flex flex-col items-center gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border border-gray-200 shadow-inner">
          <QRCodeSVG
            value={qrData}
            size={200}
            level="M"
            includeMargin={true}
            bgColor="#FFFFFF"
            fgColor="#1F2937"
          />
        </div>

        {/* Subscription ID */}
        <div className="text-center">
          <p className="text-xs text-gray-500 font-mono truncate max-w-[200px]">
            ID: {subscription.id.slice(0, 8)}...
          </p>
          <p className="text-xs text-gray-400 mt-1">
            Plan: {subscription.plan_type.charAt(0).toUpperCase() + subscription.plan_type.slice(1)}
          </p>
        </div>
      </div>

      {/* Action Button */}
      <div className="space-y-3">
        {status === 'active' && !isPickedUp ? (
          <button
            onClick={handleMarkPickedUp}
            disabled={isLoading}
            className="w-full py-3 px-4 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Marking as picked up...
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Mark as Picked Up
              </>
            )}
          </button>
        ) : (
          <div className="w-full py-3 px-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-center text-green-800 font-medium flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {status === 'picked_up' ? 'Meal picked up successfully!' : `Status: ${statusConfig.label}`}
            </p>
          </div>
        )}

        {/* Instructions */}
        <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-600">
          <p className="font-medium text-gray-900 mb-2">Instructions:</p>
          <ul className="list-disc list-inside space-y-1">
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