'use client'

import { PlanPanel, localPlan } from '@/app/swiggy/DemoCheckout'
import { awaitingApproval } from '@/lib/swiggy/availability'
import NextLink from 'next/link'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { QRCodeSVG } from 'qrcode.react'
import { Check, CheckCircle2, ChevronDown, X } from 'lucide-react'
import { useUserStore, useIsAuthenticated, useProfileComplete } from '@/stores/userStore'
import { supabase } from '@/lib/supabase'
import { SUBSCRIPTION_PLANS, type PlanType, type SubscriptionPlan, getCheckoutOptions } from '@/lib/razorpay'
import { createSubscriptionQRCode } from '@/lib/qr'
import { saveDevelopmentSubscription } from '@/lib/devCheckout'
import { cn } from '@/lib/utils'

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
  key_id?: string
  order_id?: string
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

const FAQS = [
  { q: 'Can I change my plan later?', a: 'Yes, you can upgrade or downgrade anytime. Changes take effect from the next billing cycle.' },
  { q: 'What if I want to pause my subscription?', a: 'You can pause your subscription for up to 30 days per month. No charges during pause.' },
  { q: 'How does the QR code work?', a: 'After payment, you get a unique QR code. Scan it at the pickup point to collect your meals.' },
  { q: 'Is there a long-term commitment?', a: 'No, all plans are month-to-month. Cancel anytime with no penalties.' },
  { q: 'What payment methods are accepted?', a: 'We accept UPI, credit/debit cards, net banking, and wallets via Razorpay.' },
]

// Hydration flag prevents redirecting before persisted auth is available
const emptySubscribe = () => () => {}

export default function SubscribePage() {
  if (!localPlan) return <OriginalPage />
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <h1 className="text-2xl font-extrabold">Choose your plan</h1>
    <PlanPanel examples />
    <div className="flex gap-6 text-sm font-bold text-orange-800"><NextLink href="/admin">Admin dashboard</NextLink><NextLink href={awaitingApproval?'/today':'/swiggy'}>{awaitingApproval?'Full campus menu':'Swiggy menus'} →</NextLink></div>
  </main>
}

function OriginalPage() {
  const router = useRouter()
  const isAuthenticated = useIsAuthenticated()
  const profileComplete = useProfileComplete()
  const { user } = useUserStore()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  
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
    return () => {
      document.body.removeChild(script)
    }
  }, [])

  // Redirect if not authenticated
  useEffect(() => {
    if (!mounted) return
    if (!isAuthenticated) {
      router.push('/login')
    } else if (!profileComplete) {
      router.push('/onboarding')
    }
  }, [mounted, isAuthenticated, profileComplete, router])

  const plans = Object.values(SUBSCRIPTION_PLANS) as SubscriptionPlan[]
  const isTestMode = process.env.NODE_ENV !== 'production'

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const { data } = await supabase.auth.getSession()

    if (data.session?.access_token) {
      headers.Authorization = `Bearer ${data.session.access_token}`
    }

    return headers
  }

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
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          plan_type: planId,
          user_id: user!.id,
          user: { name: user!.name, email: user!.email, phone: user!.phone }
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to create order')
      }

      if (!data.key_id) {
        throw new Error('Razorpay public key is not configured on the server')
      }

      // Open Razorpay checkout
      const options = getCheckoutOptions(
        data.order_id,
        data.amount,
        data.plan.name,
        data.user.name || user!.name || '',
        data.user.email || user!.email || `${data.user.id}@messmate.app`,
        data.user.phone || user!.phone || '',
        async (paymentResponse) => {
          // Payment successful - verify and create subscription
          await handlePaymentSuccess(planId, data.order_id, paymentResponse)
        },
        (err) => {
          const message = err.description || 'Payment failed. Please try again.'
          setError(message)
          toast.error(message)
          setIsLoading(false)
        }
      )

      const rzp = new window.Razorpay({
        ...options,
        key: data.key_id,
        key_id: data.key_id
      })
      rzp.open()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong'
      setError(message)
      toast.error(message)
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
        headers: await getAuthHeaders(),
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
      if (process.env.NODE_ENV === 'development') {
        const startDate = data.subscription.start_date || new Date().toISOString()
        const fallbackEndDate = new Date(startDate)
        fallbackEndDate.setDate(fallbackEndDate.getDate() + 30)
        const endDate = data.subscription.end_date || fallbackEndDate.toISOString()
        saveDevelopmentSubscription({
          id: subscriptionId,
          user_id: user!.id,
          plan_type: planId,
          status: data.subscription.status || 'active',
          qr_code: data.subscription.qr_code || qrCodeString,
          start_date: startDate,
          end_date: endDate
        })
      }
      setQrCode(qrCodeString)
      setShowSuccess(true)
      toast.success(
        data.payment?.simulated
          ? 'Test subscription activated (no real charge)'
          : 'Subscription activated'
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Payment verification failed'
      setError(message)
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  const formatPrice = (price: number) => `₹${price.toLocaleString('en-IN')}/mo`

  const closeSuccess = () => {
    setShowSuccess(false)
    router.push('/dashboard')
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-4">
        <header>
          <p className="text-[11px] font-bold uppercase tracking-wider text-swiggy">MessMate plans</p>
          <h1 className="mt-1 text-[22px] font-extrabold leading-tight text-text">Choose your plan</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-text-secondary">
            Hygiene transparency A� AI meal planning A� Batch delivery savings
          </p>
        </header>

        {isTestMode && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] font-semibold text-amber-800">
            Test mode: checkout uses Razorpay test keys and no real money is charged.
          </div>
        )}

        {error && (
          <div
            className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-[12px] font-semibold text-non-veg"
            role="alert"
          >
            {error}
          </div>
        )}

        {/* Success Modal */}
        {showSuccess && (
          <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
            <div className="flex min-h-full items-center justify-center p-4">
              <div
                className="fixed inset-0 animate-fadeIn bg-black/50 backdrop-blur-sm"
                onClick={closeSuccess}
              />
              <div className="relative w-full max-w-sm animate-pop rounded-2xl bg-white p-6 shadow-xl">
                <div className="text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-green-50 text-veg">
                    <CheckCircle2 size={30} aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-lg font-extrabold text-text">Subscription activated!</h3>
                  <p className="mt-1 text-[12px] text-text-secondary">
                    Your {SUBSCRIPTION_PLANS[selectedPlan].name} plan is now active.
                  </p>

                  <div className="mt-4 rounded-2xl border-2 border-dashed border-orange-200 bg-primary-soft/40 p-3">
                    <div className="mx-auto w-fit rounded-xl bg-white p-3 shadow-sm">
                      {qrCode && (
                        <QRCodeSVG
                          value={qrCode}
                          size={168}
                          level="M"
                          marginSize={1}
                          bgColor="#FFFFFF"
                          fgColor="#3D4152"
                          title="Subscription pickup QR"
                        />
                      )}
                    </div>
                    <p className="mt-2.5 text-[11px] font-semibold text-text-secondary">
                      Show this QR at pickup
                    </p>
                  </div>

                  <button
                    onClick={closeSuccess}
                    className="mt-4 w-full rounded-xl bg-swiggy px-4 py-2.5 text-[13px] font-bold text-white transition-all hover:bg-swiggy-dark active:scale-[0.98]"
                  >
                    Go to dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Plans Grid */}
        <div className="mt-4 grid gap-3.5 md:grid-cols-3 md:gap-4">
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
        <section className="mt-8">
          <h2 className="text-[17px] font-extrabold text-text">Compare plans</h2>
          <p className="text-[11.5px] text-text-secondary">Everything included, at a glance</p>

          <div className="mt-3 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="bg-surface-muted/60 text-[10px] font-bold uppercase tracking-wide text-text-secondary">
                    <th scope="col" className="sticky left-0 z-10 bg-[#fafafa] px-3.5 py-2.5">
                      Feature
                    </th>
                    {plans.map((plan) => (
                      <th key={plan.id} scope="col" className="px-3.5 py-2.5 text-center">
                        {plan.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 text-[12px]">
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 font-semibold text-text">
                      Monthly price
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center font-bold text-text">
                        {formatPrice(plan.price)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Meals per day
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center text-text">
                        {plan.mealsPerDay}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Meal types
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center text-text">
                        {plan.id === 'gym' ? 'High-protein' : plan.id === 'basic' ? 'Veg only' : 'Veg + non-veg'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Delivery priority
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center text-text">
                        {plan.id === 'basic' ? 'Standard' : 'Priority'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Nutrition tracking
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center">
                        <TableMark included={plan.id !== 'basic'} />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Macro tracking
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center">
                        <TableMark included={plan.id === 'gym'} />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Nutritionist consultation
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center text-text">
                        {plan.id === 'gym' ? 'Monthly' : <TableMark included={false} />}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="sticky left-0 z-10 bg-white px-3.5 py-2.5 text-text-secondary">
                      Pause anytime
                    </td>
                    {plans.map((plan) => (
                      <td key={plan.id} className="px-3.5 py-2.5 text-center">
                        <TableMark included />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-2 px-1 text-[10.5px] text-text-secondary md:hidden">
            Swipe sideways to compare all plans.
          </p>
        </section>

        {/* FAQ */}
        <section className="mt-8">
          <h2 className="text-[17px] font-extrabold text-text">Frequently asked questions</h2>
          <div className="mt-3 space-y-2">
            {FAQS.map((faq) => (
              <details key={faq.q} className="group rounded-xl border border-gray-100 bg-white shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-3 text-[12.5px] font-bold text-text">
                  {faq.q}
                  <ChevronDown
                    size={15}
                    className="shrink-0 text-text-secondary transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="px-3.5 pb-3 text-[12px] leading-relaxed text-text-secondary">
                  {faq.a}
                </div>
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
      className={cn(
        'relative flex cursor-pointer flex-col rounded-2xl border-2 bg-white p-4 shadow-card transition-all duration-200 active:scale-[0.99]',
        isSelected ? 'border-swiggy' : 'border-transparent hover:border-gray-200'
      )}
      onClick={onSelect}
    >
      {plan.popular && (
        <span className="absolute -top-2.5 left-4 rounded-full bg-swiggy px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
          Most Popular
        </span>
      )}

      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[16px] font-extrabold text-text">{plan.name}</h3>
          <p className="mt-0.5 text-[11.5px] text-text-secondary">{plan.description}</p>
        </div>
        <span
          className={cn(
            'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
            isSelected ? 'border-swiggy bg-swiggy text-white' : 'border-gray-300 text-transparent'
          )}
          aria-hidden="true"
        >
          <Check size={12} strokeWidth={3} />
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-[26px] font-black tracking-tight text-text">
          ₹{plan.price.toLocaleString('en-IN')}
        </span>
        <span className="text-[12px] font-medium text-text-secondary">/month</span>
      </div>

      <ul className="mt-3 flex-1 space-y-2">
        {plan.features.map((feature, i) => (
          <li key={i} className="flex items-start gap-2 text-[12px] leading-snug text-text-secondary">
            <Check size={14} className="mt-0.5 shrink-0 text-veg" strokeWidth={2.5} aria-hidden="true" />
            {feature}
          </li>
        ))}
      </ul>

      <button
        onClick={(e) => { e.stopPropagation(); onSubscribe(); }}
        disabled={isLoading}
        className={cn(
          'mt-4 w-full rounded-xl px-4 py-2.5 text-[13px] font-bold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60',
          isSelected
            ? 'bg-swiggy text-white hover:bg-swiggy-dark'
            : 'border border-gray-200 bg-white text-text hover:border-swiggy/50 hover:text-swiggy-dark'
        )}
      >
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Processing...
          </span>
        ) : (
          `Get ${plan.name} plan`
        )}
      </button>
    </div>
  )
}

function TableMark({ included }: { included: boolean }) {
  return included ? (
    <Check size={15} className="mx-auto text-veg" strokeWidth={2.5} aria-label="Included" />
  ) : (
    <X size={15} className="mx-auto text-gray-300" strokeWidth={2} aria-label="Not included" />
  )
}
