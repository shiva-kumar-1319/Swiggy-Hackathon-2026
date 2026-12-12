'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import useSWR from 'swr'
import {
  ArrowLeft,
  CheckCircle2,
  GraduationCap,
  LayoutDashboard,
  Leaf,
  PauseCircle,
  ReceiptText,
  Recycle,
  RefreshCw,
  Users,
  UtensilsCrossed,
  Wallet,
  XCircle,
} from 'lucide-react'
import { OrdersTable } from '@/components/Admin/OrdersTable'
import { StatCard } from '@/components/Admin/StatCard'
import { WasteCard } from '@/components/Admin/WasteCard'
import {
  DEMO_HOSTEL_DELIVERIES,
  DEMO_ORDERS,
  DEMO_REVENUE_SERIES,
  DEMO_STUDENTS,
  DIET_META,
} from '@/lib/constants'
import {
  readOrders,
  subscribeOrders,
  withEffectiveStatus,
} from '@/lib/orderStore'
import type { Order } from '@/lib/types/order'
import { cn } from '@/lib/utils'

const AnalyticsChart = dynamic(
  () => import('@/components/AnalyticsChart').then((module) => module.AnalyticsChart),
  {
    ssr: false,
    loading: () => <div className="h-80 animate-pulse rounded-2xl border border-gray-100 bg-white" />,
  }
)

interface AnalyticsResponse {
  kpis: {
    total_active_subscriptions: number
    revenue_today: number
    meals_delivered_today: number
    waste_saved_kg: number
  }
  revenue_last_7_days: Array<{ date: string; label: string; revenue: number }>
  hostel_deliveries: Array<{ hostel_block: string; meals: number }>
  hygiene_trends: Array<{
    restaurant_id: string
    restaurant_name: string
    official_score: number
    meal_average: number | null
    meal_count: number
    score: number
    trend: number
  }>
  generated_at: string
}

const DEMO_ANALYTICS: AnalyticsResponse = {
  kpis: {
    total_active_subscriptions: 438,
    revenue_today: 16850,
    meals_delivered_today: 209,
    waste_saved_kg: 2.5,
  },
  revenue_last_7_days: DEMO_REVENUE_SERIES.map((point) => ({
    date: point.label,
    label: point.label,
    revenue: point.revenue,
  })),
  hostel_deliveries: DEMO_HOSTEL_DELIVERIES.map((point) => ({ ...point })),
  hygiene_trends: [
    {
      restaurant_id: 'demo-green-leaf',
      restaurant_name: 'Green Leaf Kitchen',
      official_score: 4.8,
      meal_average: 4.9,
      meal_count: 8,
      score: 4.9,
      trend: 0.1,
    },
    {
      restaurant_id: 'demo-spice-route',
      restaurant_name: 'Spice Route',
      official_score: 4.7,
      meal_average: 4.6,
      meal_count: 7,
      score: 4.6,
      trend: -0.1,
    },
    {
      restaurant_id: 'demo-healthy-bowl',
      restaurant_name: 'Healthy Bowl Co.',
      official_score: 4.9,
      meal_average: 4.9,
      meal_count: 5,
      score: 4.9,
      trend: 0,
    },
  ],
  generated_at: new Date().toISOString(),
}

const KITCHEN_SURPLUS = [
  { name: 'Green Leaf Kitchen', wasteKg: 1.2, meals: 8, color: 'bg-swiggy' },
  { name: 'Spice Route', wasteKg: 0.8, meals: 6, color: 'bg-warning' },
  { name: 'Healthy Bowl Co.', wasteKg: 0.5, meals: 4, color: 'bg-veg' },
]

type AdminTab = 'overview' | 'orders' | 'students' | 'waste'

const TABS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ReceiptText },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'waste', label: 'Waste', icon: Recycle },
]

const emptySubscribe = () => () => {}

const fetcher = async (url: string): Promise<AnalyticsResponse> => {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Failed to load analytics')
  return response.json() as Promise<AnalyticsResponse>
}

function formatCurrency(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function formatCount(value: number): string {
  return value.toLocaleString('en-IN')
}

function hasLiveData(data: AnalyticsResponse | undefined): boolean {
  if (!data) return false
  return (
    data.kpis.total_active_subscriptions > 0 ||
    data.kpis.revenue_today > 0 ||
    data.kpis.meals_delivered_today > 0 ||
    data.revenue_last_7_days.some((point) => point.revenue > 0)
  )
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>('overview')
  const [orders, setOrders] = useState<Order[]>(() => [...DEMO_ORDERS])
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)

  const { data, isValidating, mutate } = useSWR<AnalyticsResponse>(
    '/api/analytics',
    fetcher,
    {
      fallbackData: DEMO_ANALYTICS,
      refreshInterval: 30000,
      revalidateOnFocus: false,
      errorRetryCount: 1,
    }
  )

  useEffect(() => {
    const sync = () => {
      const local = readOrders().map((order) => withEffectiveStatus(order))
      const localIds = new Set(local.map((order) => order.id))
      const samples = DEMO_ORDERS.filter((order) => !localIds.has(order.id))
      setOrders(
        [...local, ...samples].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      )
    }

    sync()
    const unsubscribe = subscribeOrders(sync)
    const interval = window.setInterval(sync, 20000)

    return () => {
      unsubscribe()
      window.clearInterval(interval)
    }
  }, [])

  const analytics = hasLiveData(data) ? (data as AnalyticsResponse) : DEMO_ANALYTICS
  const usingDemo = !hasLiveData(data)
  const kpis = analytics.kpis

  const statusCounts = useMemo(
    () => ({
      booked: orders.filter((order) => order.status === 'booked').length,
      preparing: orders.filter((order) => order.status === 'preparing').length,
      ready: orders.filter((order) => order.status === 'ready').length,
      pickedUp: orders.filter((order) => order.status === 'picked_up').length,
    }),
    [orders]
  )

  const studentCounts = useMemo(
    () => ({
      total: DEMO_STUDENTS.length,
      active: DEMO_STUDENTS.filter((student) => student.status === 'active').length,
      paused: DEMO_STUDENTS.filter((student) => student.status === 'paused').length,
      expired: DEMO_STUDENTS.filter((student) => student.status === 'expired').length,
    }),
    []
  )

  const activeTabLabel = TABS.find((item) => item.id === tab)?.label ?? 'Overview'
  const formattedDate = mounted
    ? new Date().toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    : ''

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto flex w-full max-w-7xl">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-gray-100 bg-white md:flex">
          <div className="flex h-16 items-center gap-2.5 px-4">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-swiggy text-lg font-black text-white">
              M
            </span>
            <div>
              <p className="text-[15px] font-extrabold leading-tight text-text">MessMate</p>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
                Partner console
              </p>
            </div>
          </div>

          <nav className="mt-2 flex-1 space-y-1 px-2.5" aria-label="Admin sections">
            {TABS.map((item) => {
              const Icon = item.icon
              const active = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors',
                    active
                      ? 'bg-primary-soft text-swiggy-dark'
                      : 'text-text-secondary hover:bg-surface-muted hover:text-text'
                  )}
                >
                  <Icon size={17} strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                  {item.label}
                  {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-swiggy" aria-hidden="true" />}
                </button>
              )
            })}
          </nav>

          <div className="border-t border-gray-100 p-3">
            <Link
              href="/today"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-surface-muted px-3 py-2 text-[12px] font-semibold text-text-secondary transition-colors hover:text-swiggy-dark"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Student app
            </Link>
            <div className="mt-3 flex items-center gap-2 px-1">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-swiggy text-[11px] font-bold text-white">
                AD
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-bold text-text">Campus Admin</p>
                <p className="text-[10px] text-text-secondary">IIIT Delhi</p>
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/95 backdrop-blur-md">
            <div className="flex h-14 items-center justify-between gap-3 px-4">
              <div className="flex items-center gap-2.5">
                <Link href="/today" className="grid h-8 w-8 place-items-center rounded-lg bg-swiggy text-sm font-black text-white md:hidden">
                  M
                </Link>
                <div>
                  <h1 className="text-[16px] font-extrabold leading-tight text-text">{activeTabLabel}</h1>
                  <p className="text-[11px] text-text-secondary">
                    {formattedDate || 'Today'} · Campus operations
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'hidden rounded-full px-2.5 py-1 text-[10px] font-bold sm:inline-flex',
                    usingDemo ? 'bg-amber-50 text-amber-700' : 'bg-green-50 text-veg'
                  )}
                >
                  {usingDemo ? 'Demo data' : 'Live data'}
                </span>
                <button
                  type="button"
                  onClick={() => mutate()}
                  aria-label="Refresh dashboard"
                  className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-text-secondary transition-colors hover:border-swiggy/50 hover:text-swiggy-dark active:scale-95"
                >
                  <RefreshCw size={15} className={cn(isValidating && 'animate-spin')} aria-hidden="true" />
                </button>
                <span className="grid h-8 w-8 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-swiggy-dark">
                  AD
                </span>
              </div>
            </div>

            <div className="scrollbar-hide flex gap-1.5 overflow-x-auto px-4 pb-2 md:hidden">
              {TABS.map((item) => {
                const Icon = item.icon
                const active = tab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors',
                      active ? 'bg-swiggy text-white' : 'bg-surface-muted text-text-secondary'
                    )}
                  >
                    <Icon size={13} aria-hidden="true" />
                    {item.label}
                  </button>
                )
              })}
            </div>
          </header>

          <main className="px-4 pb-10 pt-4">
            {tab === 'overview' && (
              <div className="space-y-4">
                <section className="rounded-2xl bg-gradient-to-r from-swiggy to-swiggy-dark px-4 py-4 text-white shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-white/80">
                        Operations at a glance
                      </p>
                      <h2 className="mt-0.5 text-lg font-extrabold leading-tight">
                        {formatCount(kpis.meals_delivered_today)} meals served today
                      </h2>
                      <p className="mt-1 text-[12px] text-white/85">
                        {formatCount(kpis.total_active_subscriptions)} active plans · {formatCurrency(kpis.revenue_today)} revenue ·{' '}
                        {kpis.waste_saved_kg.toFixed(1)} kg surplus
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-[11px] font-bold">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
                      Live counter
                    </span>
                  </div>
                </section>

                <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <StatCard
                    label="Active subscriptions"
                    value={formatCount(kpis.total_active_subscriptions)}
                    hint="Students on daily meal plans"
                    icon={Users}
                    delta="+12 this week"
                    deltaDirection="up"
                  />
                  <StatCard
                    label="Revenue today"
                    value={formatCurrency(kpis.revenue_today)}
                    hint="New plan payments in IST"
                    icon={Wallet}
                    tone="green"
                    delta="+8.4% vs yesterday"
                    deltaDirection="up"
                  />
                  <StatCard
                    label="Meals delivered"
                    value={formatCount(kpis.meals_delivered_today)}
                    hint="Across all hostel batches"
                    icon={UtensilsCrossed}
                    tone="red"
                    delta="+6.1% vs yesterday"
                    deltaDirection="up"
                  />
                  <StatCard
                    label="Waste saved"
                    value={`${kpis.waste_saved_kg.toFixed(1)} kg`}
                    hint="Surplus meals avoided today"
                    icon={Recycle}
                    tone="violet"
                    delta="0.5 kg better"
                    deltaDirection="down"
                  />
                </section>

                <section className="grid gap-4 xl:grid-cols-2">
                  <AnalyticsChart
                    type="bar"
                    title="Revenue last 7 days"
                    description="Subscription revenue grouped by IST day"
                    data={analytics.revenue_last_7_days}
                    emptyMessage="No subscription revenue in the last 7 days"
                  />
                  <AnalyticsChart
                    type="pie"
                    title="Meals delivered by hostel"
                    description="Delivered meal volume across campus blocks"
                    data={analytics.hostel_deliveries}
                    emptyMessage="No delivered batches in the last 7 days"
                  />
                </section>

                <section className="grid gap-4 xl:grid-cols-3">
                  <OrdersTable
                    orders={orders}
                    compact
                    onViewAll={() => setTab('orders')}
                    className="xl:col-span-2"
                  />
                  <WasteCard
                    wasteKg={kpis.waste_saved_kg}
                    predictedMeals={kpis.meals_delivered_today + 9}
                    deliveredMeals={kpis.meals_delivered_today}
                  />
                </section>
              </div>
            )}

            {tab === 'orders' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <SummaryChip label="Booked" value={statusCounts.booked} color="bg-swiggy" />
                  <SummaryChip label="Preparing" value={statusCounts.preparing} color="bg-warning" />
                  <SummaryChip label="Ready" value={statusCounts.ready} color="bg-veg" />
                  <SummaryChip label="Picked Up" value={statusCounts.pickedUp} color="bg-gray-400" />
                </div>

                <OrdersTable orders={orders} />

                <p className="px-1 text-[11px] text-text-secondary">
                  Sample orders are shown alongside live bookings from this device. QR codes
                  are verified at the pickup counter.
                </p>
              </div>
            )}

            {tab === 'students' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <SummaryChip label="Total students" value={studentCounts.total} color="bg-swiggy" />
                  <SummaryChip label="Active plans" value={studentCounts.active} color="bg-veg" />
                  <SummaryChip label="Paused" value={studentCounts.paused} color="bg-warning" />
                  <SummaryChip label="Expired" value={studentCounts.expired} color="bg-non-veg" />
                </div>

                <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card">
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div>
                      <h2 className="text-[14px] font-bold text-text">Student subscriptions</h2>
                      <p className="text-[11px] text-text-secondary">Meal plans and dietary preferences</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-bold text-swiggy-dark">
                      <GraduationCap size={12} aria-hidden="true" />
                      {formatCount(studentCounts.total)} enrolled
                    </span>
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[640px]">
                      <thead>
                        <tr className="border-y border-gray-100 bg-surface-muted/50 text-left text-[10px] font-bold uppercase tracking-wide text-text-secondary">
                          <th scope="col" className="px-4 py-2.5">Student</th>
                          <th scope="col" className="px-4 py-2.5">Diet</th>
                          <th scope="col" className="px-4 py-2.5">Plan</th>
                          <th scope="col" className="px-4 py-2.5">Meals</th>
                          <th scope="col" className="px-4 py-2.5">Block</th>
                          <th scope="col" className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {DEMO_STUDENTS.map((student) => {
                          const diet = DIET_META[student.dietaryPref]
                          return (
                            <tr key={student.id} className="transition-colors hover:bg-primary-soft/30">
                              <td className="px-4 py-3">
                                <p className="text-[12px] font-bold text-text">{student.name}</p>
                                <p className="text-[10px] text-text-secondary">{student.phone}</p>
                              </td>
                              <td className="px-4 py-3">
                                <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold', diet.badgeClass)}>
                                  {diet.emoji} {diet.label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-[12px] font-semibold uppercase text-text">
                                {student.plan}
                              </td>
                              <td className="px-4 py-3 text-[12px] text-text-secondary">
                                {student.mealsThisMonth}/60
                              </td>
                              <td className="px-4 py-3 text-[12px] text-text-secondary">{student.block}</td>
                              <td className="px-4 py-3">
                                <StudentStatusBadge status={student.status} />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-gray-50 md:hidden">
                    {DEMO_STUDENTS.map((student) => {
                      const diet = DIET_META[student.dietaryPref]
                      return (
                        <div key={student.id} className="flex items-center gap-3 px-4 py-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-swiggy-dark">
                            {student.name.split(' ').map((part) => part.charAt(0)).slice(0, 2).join('')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-bold text-text">{student.name}</p>
                            <p className="text-[10px] text-text-secondary">
                              {diet.emoji} {diet.label} · {student.block} · {student.plan.toUpperCase()}
                            </p>
                          </div>
                          <StudentStatusBadge status={student.status} />
                        </div>
                      )
                    })}
                  </div>
                </section>
              </div>
            )}

            {tab === 'waste' && (
              <div className="grid gap-4 lg:grid-cols-2">
                <WasteCard
                  wasteKg={kpis.waste_saved_kg}
                  predictedMeals={kpis.meals_delivered_today + 9}
                  deliveredMeals={kpis.meals_delivered_today}
                />

                <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-lg bg-green-50 text-veg">
                      <Leaf size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-[14px] font-bold text-text">Surplus by kitchen</h2>
                      <p className="text-[11px] text-text-secondary">Today&apos;s unconsumed meals</p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3.5">
                    {KITCHEN_SURPLUS.map((kitchen) => {
                      const percent = Math.round((kitchen.wasteKg / 2.5) * 100)
                      return (
                        <div key={kitchen.name}>
                          <div className="flex items-center justify-between text-[12px]">
                            <span className="font-semibold text-text">{kitchen.name}</span>
                            <span className="text-text-secondary">
                              {kitchen.wasteKg.toFixed(1)} kg · {kitchen.meals} meals
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                            <div
                              className={cn('h-full rounded-full', kitchen.color)}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="mt-4 rounded-xl bg-green-50 px-3 py-2.5">
                    <p className="text-[11px] font-bold text-veg">Sustainability impact</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-text-secondary">
                      18 surplus meals donated today, avoiding 7.2 kg of CO₂e. Keep batch sizes
                      tuned to the AI demand forecast.
                    </p>
                  </div>
                </section>

                <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card lg:col-span-2">
                  <h2 className="text-[14px] font-bold text-text">Kitchen hygiene audit</h2>
                  <p className="text-[11px] text-text-secondary">Meal audit averages vs official FSSAI scores</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {analytics.hygiene_trends.map((row) => (
                      <div key={row.restaurant_id} className="rounded-xl border border-gray-100 bg-surface-muted/50 px-3 py-2.5">
                        <p className="truncate text-[12px] font-bold text-text">{row.restaurant_name}</p>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <span className="text-text-secondary">Score</span>
                          <span className="font-extrabold text-text">{row.score.toFixed(1)}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between text-[11px]">
                          <span className="text-text-secondary">Trend</span>
                          <span className={cn('font-bold', row.trend >= 0 ? 'text-veg' : 'text-non-veg')}>
                            {row.trend > 0 ? '+' : ''}
                            {row.trend.toFixed(1)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}

function SummaryChip({
  label,
  value,
  color,
}: {
  label: string
  value: number
  color: string
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-gray-100 bg-white px-3 py-2.5 shadow-card">
      <span className={cn('h-2 w-2 shrink-0 rounded-full', color)} aria-hidden="true" />
      <div className="min-w-0">
        <p className="truncate text-[10px] font-medium text-text-secondary">{label}</p>
        <p className="text-[16px] font-extrabold leading-tight text-text">{value}</p>
      </div>
    </div>
  )
}

function StudentStatusBadge({ status }: { status: 'active' | 'paused' | 'expired' }) {
  if (status === 'active') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-bold text-veg">
        <CheckCircle2 size={11} aria-hidden="true" />
        Active
      </span>
    )
  }

  if (status === 'paused') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
        <PauseCircle size={11} aria-hidden="true" />
        Paused
      </span>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-non-veg">
      <XCircle size={11} aria-hidden="true" />
      Expired
    </span>
  )
}
