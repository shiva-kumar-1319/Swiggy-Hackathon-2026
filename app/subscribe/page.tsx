'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useUserStore, useIsAuthenticated, useProfileComplete } from '@/stores/userStore'
import { SUBSCRIPTION_PLANS, type PlanType, type SubscriptionPlan, getCheckoutOptions } from '@/lib/razorpay'
import { createSubscriptionQRCode } from '@/lib/qr'

declare global {
  interface Window {
    Razorpay: RazorpayNamespace
  }
}

interface RazorpayNamespace {
  new (options: RazorpayOptions): RazorpayInstance
}

interface RazorpayOptions {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  image?: string
  prefill?: { name: string; email: string; contact: string }
  notes?: Record<string, string>
  theme?: { color: string }
  handler: (response: RazorpayPaymentResponse) => void
  modal?: { ondismiss: () => void }
}

interface RazorpayInstance {
  open: () => void
  close: () => void
}

interface RazorpayPaymentResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

export default function SubscribePage() {
  const router = useRouter()
  const isAuthenticated = useIsAuthenticated()
  const profileComplete = useProfileComplete()
  const { user } = useUserStore()
  
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('pro')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSuccess, setShowSuccess] = useState(false)
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [razorpayLoaded, setRazorpayLoaded] = useState(false)

  // Load Razorpay script
  useEffect(() => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => setRazorpayLoaded(true)
    script.onerror = () => setError('Failed to load payment gateway. Please refresh.')
    document.body.appendChild(script)
    return () => document.body.removeChild(script)
  }, [])

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      router.push('/login')
    } else if (!profileComplete) {
      router.push('/onboarding')
    }
  }, [isAuthenticated, profileComplete, router])

  const plans = Object.values(SUBSCRIPTION_PLANS) as SubscriptionPlan[]

  const handleSubscribe = async (planId: PlanType) => {
    if (!razorpayLoaded) {
      setError('Payment gateway still loading. Please wait...')
      return
    }

    setError(null)
    setIsLoading(true)

    try {
      // Create Razorpay order
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan_type: planId, user_id: user!.id })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create order')
      }

      // Open Razorpay checkout
      const options = getCheckoutOptions(
        data.order_id,
        data.amount,
        data.plan.name,
        data.user.name,
        `${data.user.id}@messmate.app`, // placeholder email
        data.user.phone,
        async (paymentResponse) => {
          // Payment successful - verify and create subscription
          await handlePaymentSuccess(planId, data.order_id, paymentResponse)
        },
        (err) => {
          setError(err.description || 'Payment failed. Please try again.')
          setIsLoading(false)
        }
      )

      const rzp = new window.Razorpay(options)
      rzp.open()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setIsLoading(false)
    }
  }

  const handlePaymentSuccess = async (
    planId: PlanType,
    orderId: string,
    paymentResponse: { razorpay_payment_id: string; razorpay_signature: string }
  ) => {
    try {
      const response = await fetch('/api/subscribe', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentResponse.razorpay_payment_id,
          razorpay_signature: paymentResponse.razorpay_signature,
          plan_type: planId,
          user_id: user!.id
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to verify payment')
      }

      // Generate QR code for display
      const subscriptionId = data.subscription.id
      const qrCodeString = createSubscriptionQRCode(subscriptionId, user!.id, planId)
      setQrCode(qrCodeString)
      setShowSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed')
    } finally {
      setIsLoading(false)
    }
  }

  const formatPrice = (price: number) => `₹${price.toLocaleString()}/mo`

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900">Choose Your Plan</h1>
          <p className="mt-4 text-lg text-gray-600">
            All plans include: Hygiene transparency · AI meal planning · Batch delivery savings
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-8 p-4 bg-red-50 border border-red-200 text-red-700 rounded-button" role="alert">
            {error}
          </div>
        )}

        {/* Success Modal */}
        {showSuccess && (
          <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
            <div className="flex min-h-full items-center justify-center p-4">
              <div className="fixed inset-0 bg-black/50" onClick={() => { setShowSuccess(false); router.push('/dashboard'); }} />
              <div className="relative bg-white rounded-card shadow-xl max-w-md w-full p-8">
                <div className="text-center">
                  <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-gray-900 mb-2">Subscription Activated!</h3>
                  <p className="text-gray-600 mb-6">Your {SUBSCRIPTION_PLANS[selectedPlan].name} plan is now active.</p>
                  
                  {/* QR Code Display */}
                  <div className="mb-6 p-4 bg-gray-50 rounded-button">
                    <p className="text-sm text-gray-500 mb-2">Show this QR code at pickup</p>
                    <div className="bg-white p-4 rounded border" dangerouslySetInnerHTML={{ __html: `
                      <svg width="200" height="200" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
                        <rect width="200" height="200" fill="white"/>
                        <text x="100" y="80" text-anchor="middle" font-family="monospace" font-size="10" fill="#333">QR Code</text>
                        <text x="100" y="100" text-anchor="middle" font-family="monospace" font-size="8" fill="#666">${qrCode?.substring(0, 30)}...</text>
                        <text x="100" y="130" text-anchor="middle" font-family="monospace" font-size="8" fill="#999">Scan at pickup</text>
                      </svg>
                    `}} />
                  </div>
                  
                  <button
                    onClick={() => { setShowSuccess(false); router.push('/dashboard'); }}
                    className="w-full px-4 py-3 bg-primary text-white font-medium rounded-button hover:bg-primary-hover transition-colors"
                  >
                    Go to Dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Plans Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {plans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              isSelected={selectedPlan === plan.id}
              onSelect={() => setSelectedPlan(plan.id)}
              onSubscribe={() => handleSubscribe(plan.id)}
              isLoading={isLoading && selectedPlan === plan.id}
            />
          ))}
        </div>

        {/* Features Comparison */}
        <section className="mt-16">
          <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">Compare Plans</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-sm font-medium text-gray-500">Feature</th>
                  {plans.map((plan) => (
                    <th key={plan.id} className="px-4 py-3 text-center text-sm font-medium text-gray-900">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Monthly Price</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm font-medium text-gray-900">
                      {formatPrice(plan.price)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Meals per Day</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.mealsPerDay}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Meal Types</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.id === 'gym' ? 'High-protein focused' : plan.id === 'basic' ? 'Vegetarian only' : 'Veg + Non-veg'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Delivery Priority</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.id === 'basic' ? 'Standard' : 'Priority'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Nutrition Tracking</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.id !== 'basic' ? '✓' : '✗'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Macro Tracking</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.id === 'gym' ? '✓' : '✗'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Nutritionist Consultation</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">
                      {plan.id === 'gym' ? 'Monthly' : '✗'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-3 text-sm text-gray-600">Pause Anytime</td>
                  {plans.map((plan) => (
                    <td key={plan.id} className="px-4 py-3 text-center text-sm text-gray-900">✓</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ */}
        <section className="mt-16">
          <h2 className="text-2xl font-bold text-gray-900 text-center mb-8">Frequently Asked Questions</h2>
          <div className="max-w-2xl mx-auto space-y-4">
            {[
              { q: 'Can I change my plan later?', a: 'Yes, you can upgrade or downgrade anytime. Changes take effect from the next billing cycle.' },
              { q: 'What if I want to pause my subscription?', a: 'You can pause your subscription for up to 30 days per month. No charges during pause.' },
              { q: 'How does the QR code work?', a: 'After payment, you get a unique QR code. Scan it at the pickup point to collect your meals.' },
              { q: 'Is there a long-term commitment?', a: 'No, all plans are month-to-month. Cancel anytime with no penalties.' },
              { q: 'What payment methods are accepted?', a: 'We accept UPI, credit/debit cards, net banking, and wallets via Razorpay.' }
            ].map((faq, i) => (
              <details key={i} className="group bg-white rounded-button border border-gray-200">
                <summary className="px-6 py-4 font-medium text-gray-900 cursor-pointer list-none flex items-center justify-between">
                  {faq.q}
                  <svg className="w-5 h-5 text-gray-400 group-open:rotate-180 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </summary>
                <div className="px-6 pb-4 text-gray-600">{faq.a}</div>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

// Plan Card Component
function PlanCard({ 
  plan, 
  isSelected, 
  onSelect, 
  onSubscribe, 
  isLoading 
}: { 
  plan: SubscriptionPlan
  isSelected: boolean
  onSelect: () => void
  onSubscribe: () => void
  isLoading: boolean
}) {
  return (
    <div 
      className={`relative rounded-card border-2 transition-all ${
        isSelected 
          ? 'border-primary bg-primary-soft shadow-lg shadow-primary/10'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-md'
      }`}
      onClick={onSelect}
    >
      {plan.popular && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
          <span className="px-3 py-1 bg-primary text-white text-xs font-medium rounded-full">
            Most Popular
          </span>
        </div>
      )}

      <div className="p-8">
        <h3 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h3>
        <p className="text-gray-600 mb-6">{plan.description}</p>
        
        <div className="mb-6">
          <span className="text-4xl font-bold text-gray-900">₹{plan.price.toLocaleString()}</span>
          <span className="text-gray-500 ml-2">/month</span>
        </div>

        <ul className="space-y-3 mb-8">
          {plan.features.map((feature, i) => (
            <li key={i} className="flex items-start gap-3 text-gray-700">
              <svg className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-sm">{feature}</span>
            </li>
          ))}
        </ul>

        <button
          onClick={(e) => { e.stopPropagation(); onSubscribe(); }}
          disabled={isLoading}
          className={`w-full py-3 px-4 rounded-card font-medium text-center transition-all ${
            isSelected
              ? 'bg-primary text-white hover:bg-primary-hover'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {isLoading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Processing...
            </span>
          ) : (
            `Get ${plan.name} Plan`
          )}
        </button>
      </div>
    </div>
  )
}