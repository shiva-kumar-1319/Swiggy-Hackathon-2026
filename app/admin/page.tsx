'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnalyticsChart } from '@/components/AnalyticsChart'
import { KPICard } from '@/components/KPICard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

// Response shape mirrors GET /api/analytics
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

// Sortable hygiene table columns
type SortKey = 'restaurant_name' | 'score' | 'meal_count' | 'trend'
type SortDirection = 'asc' | 'desc'

// Inline icons keep the dashboard free of extra icon dependencies
const kpiIcons = {
  users: (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-5-3.87M9 20H4v-2a4 4 0 015-3.87M16 7a4 4 0 11-8 0 4 4 0 018 0zm6 3a3 3 0 11-6 0 3 3 0 016 0zM7 10a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  revenue: (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" />
    </svg>
  ),
  meals: (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l3-8H5.4M7 13L5.4 5M7 13l-2 4h12m-6 4a1 1 0 100-2 1 1 0 000 2zm6 0a1 1 0 100-2 1 1 0 000 2z" />
    </svg>
  ),
  waste: (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
}

// Indian rupee formatting keeps revenue values ready for display
function formatCurrency(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

// Counts use Indian digit grouping for consistency with the rest of the app
function formatCount(value: number): string {
  return value.toLocaleString('en-IN')
}

// Human-readable timestamp for the last refresh line
function formatRefreshTime(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'just now'

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(parsed)
}

// Trend badge communicates whether meal scores beat the official score
function HygieneTrendBadge({ trend }: { trend: number }) {
  const positive = trend > 0.05
  const negative = trend < -0.05

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
        positive && 'bg-green-50 text-success',
        negative && 'bg-red-50 text-danger',
        !positive && !negative && 'bg-surface-muted text-ink-muted'
      )}
    >
      {positive ? '↑' : negative ? '↓' : '→'}
      {trend > 0 ? '+' : ''}
      {trend.toFixed(1)}
    </span>
  )
}

// Clickable header keeps table sorting discoverable and accessible
function SortableHeader({
  label,
  column,
  activeKey,
  direction,
  onSort,
}: {
  label: string
  column: SortKey
  activeKey: SortKey
  direction: SortDirection
  onSort: (key: SortKey) => void
}) {
  const active = column === activeKey

  return (
    <th
      scope="col"
      className="px-4 py-3 text-left"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-ink-muted transition-colors hover:text-primary"
      >
        {label}
        <span aria-hidden="true">{active ? (direction === 'asc' ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  )
}

// Skeleton cards avoid layout jumps while analytics loads
function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} padding="md" className="animate-pulse border-l-4 border-l-primary/30">
            <div className="h-4 w-24 rounded bg-gray-200" />
            <div className="mt-3 h-8 w-20 rounded bg-gray-200" />
          </Card>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="h-80 animate-pulse border border-gray-100" />
        <Card className="h-80 animate-pulse border border-gray-100" />
      </div>
    </div>
  )
}

export default function AdminDashboardPage() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('score')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  // Request metrics without touching state so effects stay render-safe
  const requestAnalytics = useCallback(
    async (signal?: AbortSignal): Promise<AnalyticsResponse> => {
      const response = await fetch('/api/analytics', { signal, cache: 'no-store' })
      const data = (await response.json()) as AnalyticsResponse | { error?: string }

      if (!response.ok) {
        throw new Error(
          'error' in data && data.error ? data.error : 'Failed to load analytics'
        )
      }

      return data as AnalyticsResponse
    },
    []
  )

  // Load once on mount and cancel the request during unmount
  useEffect(() => {
    const controller = new AbortController()

    void requestAnalytics(controller.signal)
      .then((data) => {
        setAnalytics(data)
        setError(null)
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setError(
          fetchError instanceof Error ? fetchError.message : 'Failed to load analytics'
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [requestAnalytics])

  // Manual refresh restarts the same request with loading feedback
  const handleRefresh = () => {
    setIsLoading(true)
    setError(null)
    void requestAnalytics()
      .then((data) => setAnalytics(data))
      .catch((fetchError: unknown) => {
        setError(
          fetchError instanceof Error ? fetchError.message : 'Failed to load analytics'
        )
      })
      .finally(() => setIsLoading(false))
  }

  // Toggle direction when the same column is clicked twice
  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }

    setSortKey(key)
    setSortDirection(key === 'restaurant_name' ? 'asc' : 'desc')
  }

  // Sorting happens client-side because the table is small and already loaded
  const sortedHygieneRows = useMemo(() => {
    if (!analytics) return []
    const direction = sortDirection === 'asc' ? 1 : -1

    return [...analytics.hygiene_trends].sort((a, b) => {
      if (sortKey === 'restaurant_name') {
        return a.restaurant_name.localeCompare(b.restaurant_name) * direction
      }

      return (a[sortKey] - b[sortKey]) * direction
    })
  }, [analytics, sortDirection, sortKey])

  const kpis = analytics?.kpis

  return (
    <div className="min-h-screen bg-surface-muted">
      <header className="sticky top-0 z-10 border-b border-gray-100 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-card bg-primary font-bold text-white">
              M
            </span>
            <div>
              <h1 className="text-lg font-bold text-ink">MessMate Admin</h1>
              <p className="text-xs text-ink-muted">Campus operations dashboard</p>
            </div>
            <span className="hidden rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary-hover sm:inline">
              Live overview
            </span>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={handleRefresh}
            isLoading={isLoading}
          >
            Refresh
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {error && (
          <div
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-red-200 bg-red-50 px-4 py-3 text-sm text-danger"
            role="alert"
          >
            <span>{error}</span>
            <Button size="sm" variant="danger" onClick={handleRefresh}>
              Try again
            </Button>
          </div>
        )}

        {isLoading && !analytics ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KPICard
                label="Active subscriptions"
                value={formatCount(kpis?.total_active_subscriptions ?? 0)}
                hint="Students receiving daily meals"
                icon={kpiIcons.users}
              />
              <KPICard
                label="Revenue today"
                value={formatCurrency(kpis?.revenue_today ?? 0)}
                hint="New plan payments in IST"
                icon={kpiIcons.revenue}
                tone="success"
              />
              <KPICard
                label="Meals delivered today"
                value={formatCount(kpis?.meals_delivered_today ?? 0)}
                hint="Across all hostel batches"
                icon={kpiIcons.meals}
                tone="warning"
              />
              <KPICard
                label="Waste saved"
                value={`${(kpis?.waste_saved_kg ?? 0).toFixed(1)} kg`}
                hint="Surplus meals avoided at 0.4 kg each"
                icon={kpiIcons.waste}
                tone="primary"
              />
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
              <AnalyticsChart
                type="bar"
                title="Revenue last 7 days"
                description="Subscription revenue grouped by IST day"
                data={analytics?.revenue_last_7_days ?? []}
                emptyMessage="No subscription revenue in the last 7 days"
              />
              <AnalyticsChart
                type="pie"
                title="Meals delivered by hostel"
                description="Delivered meal volume across campus blocks"
                data={analytics?.hostel_deliveries ?? []}
                emptyMessage="No delivered batches in the last 7 days"
              />
            </section>

            <Card padding="none" className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-5">
                <div>
                  <h2 className="text-lg font-semibold text-ink">Hygiene score trends</h2>
                  <p className="text-sm text-ink-muted">
                    Meal audit averages compared with each kitchen&apos;s official score
                  </p>
                </div>
                <span className="text-sm text-ink-muted">
                  {sortedHygieneRows.length} restaurants
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-t border-gray-100">
                  <thead className="bg-surface-muted">
                    <tr>
                      <SortableHeader
                        label="Restaurant"
                        column="restaurant_name"
                        activeKey={sortKey}
                        direction={sortDirection}
                        onSort={handleSort}
                      />
                      <SortableHeader
                        label="Current score"
                        column="score"
                        activeKey={sortKey}
                        direction={sortDirection}
                        onSort={handleSort}
                      />
                      <SortableHeader
                        label="Meals audited"
                        column="meal_count"
                        activeKey={sortKey}
                        direction={sortDirection}
                        onSort={handleSort}
                      />
                      <SortableHeader
                        label="Trend"
                        column="trend"
                        activeKey={sortKey}
                        direction={sortDirection}
                        onSort={handleSort}
                      />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {sortedHygieneRows.map((row) => (
                      <tr key={row.restaurant_id} className="transition-colors hover:bg-surface-muted/60">
                        <td className="px-4 py-4">
                          <p className="font-medium text-ink">{row.restaurant_name}</p>
                          <p className="text-xs text-ink-muted">
                            Official {row.official_score.toFixed(1)}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-2 font-semibold text-ink">
                            <span
                              className={cn(
                                'h-2 w-2 rounded-full',
                                row.score >= 4.5 && 'bg-success',
                                row.score >= 4 && row.score < 4.5 && 'bg-warning',
                                row.score < 4 && 'bg-danger'
                              )}
                            />
                            {row.score.toFixed(1)}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-ink-muted">
                          {row.meal_count}
                        </td>
                        <td className="px-4 py-4">
                          <HygieneTrendBadge trend={row.trend} />
                        </td>
                      </tr>
                    ))}

                    {sortedHygieneRows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-10 text-center text-sm text-ink-muted">
                          No restaurant hygiene data available yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <p className="text-right text-xs text-ink-muted">
              Last refreshed {analytics ? formatRefreshTime(analytics.generated_at) : 'just now'}
            </p>
          </div>
        )}
      </main>
    </div>
  )
}
