import { beforeEach, describe, expect, it, vi } from 'vitest'

// Direct route calls in Vitest do not have Next's request context.
vi.mock('next/server', async (load) => ({
  ...await load<typeof import('next/server')>(), connection: async () => {},
}))
import {
  aggregateHostelDeliveries,
  buildAnalyticsPayload,
  buildHygieneTrends,
  buildRevenueSeries,
  calculateWasteSaved,
  formatRevenueLabel,
  getIstDateKey,
  getLastSevenIstDays,
  GET,
  summarizeActivePlans,
  type ActivePlanRow,
  type DeliveredBatchRow,
  type MealHygieneRow,
  type RestaurantHygieneRow,
  type RevenueRow,
} from '@/app/api/analytics/route'
import {
  buildHostelPieData,
  buildRevenueBarData,
  formatChartCurrency,
  formatCompactNumber,
} from '@/components/AnalyticsChart'

// Shared Supabase mock records every query chain for SQL assertions
const dbMock = vi.hoisted(() => {
  type DbError = { code?: string; message: string }
  type DbResult = { data: unknown; error: DbError | null; count?: number | null }
  type QueryCall = { table: string; method: string; args: unknown[] }

  const results = new Map<string, DbResult[]>()
  const calls: QueryCall[] = []

  // Queue one response per read on a table
  const enqueue = (table: string, result: DbResult): void => {
    const pending = results.get(table) ?? []
    pending.push(result)
    results.set(table, pending)
  }

  // Reset queued data and captured query calls between tests
  const reset = (): void => {
    results.clear()
    calls.length = 0
  }

  // Return the next queued response, or an empty successful result
  const nextRead = (table: string): DbResult => {
    const pending = results.get(table)
    if (pending && pending.length > 0) return pending.shift() as DbResult
    return { data: [], error: null, count: 0 }
  }

  // Minimal chainable PostgREST builder with call recording
  class Query implements PromiseLike<DbResult> {
    constructor(private readonly table: string) {}

    select(...args: unknown[]): this {
      calls.push({ table: this.table, method: 'select', args })
      return this
    }

    eq(...args: unknown[]): this {
      calls.push({ table: this.table, method: 'eq', args })
      return this
    }

    gte(...args: unknown[]): this {
      calls.push({ table: this.table, method: 'gte', args })
      return this
    }

    lte(...args: unknown[]): this {
      calls.push({ table: this.table, method: 'lte', args })
      return this
    }

    order(...args: unknown[]): this {
      calls.push({ table: this.table, method: 'order', args })
      return this
    }

    then<TResult1 = DbResult, TResult2 = never>(
      onfulfilled?: ((value: DbResult) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ): PromiseLike<TResult1 | TResult2> {
      return Promise.resolve(nextRead(this.table)).then(onfulfilled, onrejected)
    }
  }

  return { enqueue, reset, calls, Query }
})

// Replace the real Supabase client before the analytics route imports it
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: (table: string) => new dbMock.Query(table),
  })),
}))

// Fixed clock keeps IST bucketing and 7-day labels deterministic
const NOW = new Date('2026-12-10T06:00:00.000Z')

const activePlans: ActivePlanRow[] = [
  { plan_type: 'basic' },
  { plan_type: 'pro' },
  { plan_type: 'pro' },
  { plan_type: 'gym' },
  { plan_type: 'gym' },
]

const revenueRows: RevenueRow[] = [
  { plan_type: 'pro', created_at: '2026-12-10T02:00:00.000Z' },
  { plan_type: 'basic', created_at: '2026-12-09T05:00:00.000Z' },
  { plan_type: 'unknown', created_at: '2026-12-08T05:00:00.000Z' },
]

const deliveredRows: DeliveredBatchRow[] = [
  {
    hostel_block: 'Block A',
    meal_ids: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'],
    delivered_at: '2026-12-10T04:00:00.000Z',
  },
  {
    hostel_block: 'Block B',
    meal_ids: ['m7', 'm8', 'm9', 'm10'],
    delivered_at: '2026-12-10T05:00:00.000Z',
  },
  {
    hostel_block: 'Block A',
    meal_ids: ['m11', 'm12', 'm13', 'm14', 'm15'],
    delivered_at: '2026-12-09T04:00:00.000Z',
  },
]

const restaurants: RestaurantHygieneRow[] = [
  { id: 'r1', name: 'Green Leaf Kitchen', avg_hygiene_score: 4.2 },
  { id: 'r2', name: 'Campus Biryani House', avg_hygiene_score: '3.8' },
]

const meals: MealHygieneRow[] = [
  { restaurant_id: 'r1', hygiene_score: '4.6' },
  { restaurant_id: 'r1', hygiene_score: 4.8 },
  { restaurant_id: 'r2', hygiene_score: 3.5 },
  { restaurant_id: null, hygiene_score: 4.9 },
]

// Queue every response the analytics handler requests, in call order
function queueAnalyticsResponses(): void {
  dbMock.enqueue('subscriptions', { data: activePlans, error: null, count: activePlans.length })
  dbMock.enqueue('subscriptions', { data: revenueRows, error: null, count: revenueRows.length })
  dbMock.enqueue('delivery_batches', {
    data: deliveredRows,
    error: null,
    count: deliveredRows.length,
  })
  dbMock.enqueue('restaurants', {
    data: restaurants,
    error: null,
    count: restaurants.length,
  })
  dbMock.enqueue('meals', { data: meals, error: null, count: meals.length })
}

describe('Analytics calculations', () => {
  beforeEach(() => {
    dbMock.reset()
  })

  it('splits timestamps by IST calendar day', () => {
    expect(getIstDateKey('2026-12-09T19:00:00.000Z')).toBe('2026-12-10')
    expect(getIstDateKey('2026-12-10T04:00:00.000Z')).toBe('2026-12-10')
    expect(getIstDateKey('not-a-date')).toBe('')
  })

  it('builds seven IST day keys and readable labels', () => {
    const days = getLastSevenIstDays(NOW)

    expect(days).toHaveLength(7)
    expect(days[0]).toBe('2026-12-04')
    expect(days[6]).toBe('2026-12-10')
    expect(formatRevenueLabel('2026-12-10')).toBe('10 Dec')
  })

  it('calculates predicted demand from active plans', () => {
    expect(summarizeActivePlans(activePlans)).toEqual({
      total: 5,
      predictedMeals: 14,
    })
  })

  it('calculates waste saved with the 0.4 kg average meal weight', () => {
    expect(calculateWasteSaved(100, 80)).toBe(8)
    expect(calculateWasteSaved(50, 50)).toBe(0)
    expect(calculateWasteSaved(100, 107)).toBe(-2.8)
  })

  it('groups revenue into a filled seven-day series', () => {
    const series = buildRevenueSeries(revenueRows, NOW)

    expect(series).toHaveLength(7)
    expect(series[6]).toMatchObject({ date: '2026-12-10', revenue: 2499 })
    expect(series[5]).toMatchObject({ date: '2026-12-09', revenue: 1999 })
    expect(series[4]).toMatchObject({ date: '2026-12-08', revenue: 0 })
  })

  it('aggregates delivered meals per hostel in descending order', () => {
    expect(aggregateHostelDeliveries(deliveredRows)).toEqual([
      { hostel_block: 'Block A', meals: 11 },
      { hostel_block: 'Block B', meals: 4 },
    ])
  })

  it('compares meal audit averages with official hygiene scores', () => {
    const rows = buildHygieneTrends(restaurants, meals)

    expect(rows[0]).toMatchObject({
      restaurant_name: 'Campus Biryani House',
      score: 3.5,
      trend: -0.3,
      meal_count: 1,
    })
    expect(rows[1]).toMatchObject({
      restaurant_name: 'Green Leaf Kitchen',
      score: 4.7,
      trend: 0.5,
      meal_count: 2,
    })
  })

  it('builds the complete dashboard payload', () => {
    const payload = buildAnalyticsPayload(
      {
        activePlans,
        revenueRows,
        deliveredRows,
        restaurants,
        meals,
      },
      NOW
    )

    expect(payload.kpis).toEqual({
      total_active_subscriptions: 5,
      revenue_today: 2499,
      meals_delivered_today: 10,
      waste_saved_kg: 1.6,
    })
    expect(payload.revenue_last_7_days).toHaveLength(7)
    expect(payload.hostel_deliveries).toHaveLength(2)
    expect(payload.hygiene_trends).toHaveLength(2)
  })
})

describe('Analytics chart formatting', () => {
  it('formats rupee and compact chart values', () => {
    expect(formatChartCurrency(1999)).toBe('₹1,999')
    expect(formatCompactNumber(1500)).toBe('1.5K')
  })

  it('normalises revenue rows for the bar chart', () => {
    expect(
      buildRevenueBarData([
        { label: '9 Dec', revenue: 1999 },
        { label: '10 Dec', revenue: Number.NaN },
      ])
    ).toEqual([
      { label: '9 Dec', revenue: 1999 },
      { label: '10 Dec', revenue: 0 },
    ])
  })

  it('limits pie slices and merges the smallest hostels', () => {
    const slices = buildHostelPieData(
      [
        { hostel_block: 'A', meals: 50 },
        { hostel_block: 'B', meals: 30 },
        { hostel_block: 'C', meals: 15 },
        { hostel_block: 'D', meals: 5 },
      ],
      3
    )

    expect(slices).toHaveLength(3)
    expect(slices[0]).toMatchObject({ name: 'A', value: 50, color: '#FC8019' })
    expect(slices[1]).toMatchObject({ name: 'B', value: 30, color: '#60B246' })
    expect(slices[2]).toMatchObject({ name: 'Other hostels', value: 20 })
  })

  it('returns no pie slices when there are no deliveries', () => {
    expect(buildHostelPieData([])).toEqual([])
  })
})

describe('GET /api/analytics', () => {
  beforeEach(() => {
    dbMock.reset()
  })

  it('returns KPIs and chart series from Supabase rows', async () => {
    queueAnalyticsResponses()

    const response = await GET(
      new Request('http://localhost/api/analytics?as_of=2026-12-10T06:00:00.000Z')
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.kpis).toEqual({
      total_active_subscriptions: 5,
      revenue_today: 2499,
      meals_delivered_today: 10,
      waste_saved_kg: 1.6,
    })
    expect(body.revenue_last_7_days).toHaveLength(7)
    expect(body.hygiene_trends).toHaveLength(2)
    expect(body.hostel_deliveries[0]).toEqual({ hostel_block: 'Block A', meals: 11 })
  })

  it('applies the expected SQL filters and sort order', async () => {
    queueAnalyticsResponses()
    await GET(new Request('http://localhost/api/analytics?as_of=2026-12-10T06:00:00.000Z'))

    expect(dbMock.calls).toContainEqual({
      table: 'subscriptions',
      method: 'eq',
      args: ['status', 'active'],
    })
    expect(dbMock.calls).toContainEqual({
      table: 'subscriptions',
      method: 'gte',
      args: ['created_at', '2026-12-03T18:30:00.000Z'],
    })
    expect(dbMock.calls).toContainEqual({
      table: 'delivery_batches',
      method: 'eq',
      args: ['status', 'delivered'],
    })
    expect(dbMock.calls).toContainEqual({
      table: 'delivery_batches',
      method: 'gte',
      args: ['delivered_at', '2026-12-03T18:30:00.000Z'],
    })
    expect(dbMock.calls).toContainEqual({
      table: 'restaurants',
      method: 'order',
      args: ['name', { ascending: true }],
    })
  })

  it('returns a database error response when a query fails', async () => {
    dbMock.enqueue('subscriptions', {
      data: null,
      error: { message: 'connection failed' },
      count: 0,
    })
    dbMock.enqueue('subscriptions', { data: [], error: null, count: 0 })
    dbMock.enqueue('delivery_batches', { data: [], error: null, count: 0 })
    dbMock.enqueue('restaurants', { data: [], error: null, count: 0 })
    dbMock.enqueue('meals', { data: [], error: null, count: 0 })

    const response = await GET(
      new Request('http://localhost/api/analytics?as_of=2026-12-10T06:00:00.000Z')
    )

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toMatchObject({
      error: 'Failed to load analytics',
    })
  })

  it('rejects an invalid as_of timestamp', async () => {
    const response = await GET(
      new Request('http://localhost/api/analytics?as_of=not-a-date')
    )

    expect(response.status).toBe(400)
    expect(dbMock.calls).toHaveLength(0)
  })
})

vi.mock('@/lib/plan/auth', () => ({ operator: () => 'admin' }))
