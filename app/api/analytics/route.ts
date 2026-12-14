import { operator } from '@/lib/plan/auth'
import { connection, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Service-role access lets admins aggregate every subscription and batch
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Campus reporting uses IST so "today" matches local delivery operations
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const REPORT_DAYS = 7
const AVG_MEAL_WEIGHT_KG = 0.4

// Plan prices mirror lib/razorpay.ts without importing the payment SDK
const PLAN_PRICES: Record<string, number> = {
  basic: 1999,
  pro: 2499,
  gym: 2999,
  premium: 2999,
}

// Daily meal allowances turn active plans into predicted demand
const PLAN_MEALS_PER_DAY: Record<string, number> = {
  basic: 2,
  pro: 3,
  gym: 3,
  premium: 3,
}

// Raw rows returned by the analytics queries
export interface ActivePlanRow {
  plan_type: string
}

export interface RevenueRow {
  plan_type: string
  created_at: string
}

export interface DeliveredBatchRow {
  hostel_block: string
  meal_ids: string[] | null
  delivered_at: string | null
}

export interface RestaurantHygieneRow {
  id: string
  name: string
  avg_hygiene_score: number | string | null
}

export interface MealHygieneRow {
  restaurant_id: string | null
  hygiene_score: number | string | null
}

// Stable response shapes consumed by the admin dashboard
export interface KpiSummary {
  total_active_subscriptions: number
  revenue_today: number
  meals_delivered_today: number
  waste_saved_kg: number
}

export interface RevenuePoint {
  date: string
  label: string
  revenue: number
}

export interface HostelDeliveryPoint {
  hostel_block: string
  meals: number
}

export interface HygieneTrendRow {
  restaurant_id: string
  restaurant_name: string
  official_score: number
  meal_average: number | null
  meal_count: number
  score: number
  trend: number
}

export interface AnalyticsPayload {
  kpis: KpiSummary
  revenue_last_7_days: RevenuePoint[]
  hostel_deliveries: HostelDeliveryPoint[]
  hygiene_trends: HygieneTrendRow[]
  generated_at: string
}

// Convert any timestamp into the IST calendar date key (YYYY-MM-DD)
export function getIstDateKey(value: string | Date): string {
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(value)
  if (!Number.isFinite(timestamp)) return ''
  return new Date(timestamp + IST_OFFSET_MS).toISOString().slice(0, 10)
}

// Midnight in India is represented as the previous UTC evening
export function getIstDayStart(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00+05:30`)
}

// Build the ordered list of IST dates shown on the revenue chart
export function getLastSevenIstDays(now: Date = new Date()): string[] {
  const todayKey = getIstDateKey(now)
  const todayStart = getIstDayStart(todayKey)

  return Array.from({ length: REPORT_DAYS }, (_, index) => {
    const offset = REPORT_DAYS - 1 - index
    return getIstDateKey(new Date(todayStart.getTime() - offset * DAY_MS))
  })
}

// Short labels such as "10 Dec" keep the bar chart readable
export function formatRevenueLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00+05:30`)
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

// Unknown or legacy plan names contribute zero revenue instead of crashing
export function getPlanPrice(planType: string): number {
  return PLAN_PRICES[planType] ?? 0
}

// Unknown plans default to the basic two-meal allowance
export function getPlanMealsPerDay(planType: string): number {
  return PLAN_MEALS_PER_DAY[planType] ?? PLAN_MEALS_PER_DAY.basic
}

// Surplus meals avoided are converted with the 0.4 kg average meal weight
export function calculateWasteSaved(
  predictedDemand: number,
  actualDeliveries: number
): number {
  const raw = (predictedDemand - actualDeliveries) * AVG_MEAL_WEIGHT_KG
  return Math.round(raw * 10) / 10
}

// Count active subscribers and their daily predicted meal demand
export function summarizeActivePlans(rows: readonly ActivePlanRow[]): {
  total: number
  predictedMeals: number
} {
  let predictedMeals = 0

  for (const row of rows) {
    predictedMeals += getPlanMealsPerDay(row.plan_type)
  }

  return { total: rows.length, predictedMeals }
}

// Group subscription revenue by IST day and fill missing days with zero
export function buildRevenueSeries(
  rows: readonly RevenueRow[],
  now: Date = new Date()
): RevenuePoint[] {
  const days = getLastSevenIstDays(now)
  const totals = new Map(days.map((date) => [date, 0]))

  for (const row of rows) {
    const dateKey = getIstDateKey(row.created_at)
    if (!totals.has(dateKey)) continue

    totals.set(dateKey, (totals.get(dateKey) ?? 0) + getPlanPrice(row.plan_type))
  }

  return days.map((date) => ({
    date,
    label: formatRevenueLabel(date),
    revenue: totals.get(date) ?? 0,
  }))
}

// Sum meal ids for delivered batches that belong to the selected IST day
export function sumDeliveredMeals(
  rows: readonly DeliveredBatchRow[],
  dateKey: string
): number {
  let total = 0

  for (const row of rows) {
    if (!row.delivered_at || getIstDateKey(row.delivered_at) !== dateKey) continue
    total += Array.isArray(row.meal_ids) ? row.meal_ids.length : 0
  }

  return total
}

// Aggregate delivered meals per hostel block for the pie chart
export function aggregateHostelDeliveries(
  rows: readonly DeliveredBatchRow[]
): HostelDeliveryPoint[] {
  const totals = new Map<string, number>()

  for (const row of rows) {
    const mealCount = Array.isArray(row.meal_ids) ? row.meal_ids.length : 0
    if (mealCount === 0) continue

    totals.set(row.hostel_block, (totals.get(row.hostel_block) ?? 0) + mealCount)
  }

  return [...totals.entries()]
    .map(([hostel_block, meals]) => ({ hostel_block, meals }))
    .sort((a, b) => b.meals - a.meals)
}

// Convert Postgres numeric strings into safe finite numbers
function toNumber(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '0')
  return Number.isFinite(parsed) ? parsed : 0
}

// Average meal hygiene scores and compare them with the official score
export function buildHygieneTrends(
  restaurants: readonly RestaurantHygieneRow[],
  meals: readonly MealHygieneRow[]
): HygieneTrendRow[] {
  const mealStats = new Map<string, { total: number; count: number }>()

  for (const meal of meals) {
    if (!meal.restaurant_id) continue

    const current = mealStats.get(meal.restaurant_id) ?? { total: 0, count: 0 }
    current.total += toNumber(meal.hygiene_score)
    current.count += 1
    mealStats.set(meal.restaurant_id, current)
  }

  return restaurants
    .map((restaurant) => {
      const stats = mealStats.get(restaurant.id)
      const officialScore = toNumber(restaurant.avg_hygiene_score)
      const mealAverage =
        stats && stats.count > 0
          ? Math.round((stats.total / stats.count) * 10) / 10
          : null
      const score = mealAverage ?? officialScore

      return {
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        official_score: officialScore,
        meal_average: mealAverage,
        meal_count: stats?.count ?? 0,
        score: Math.round(score * 10) / 10,
        trend: Math.round((score - officialScore) * 10) / 10,
      }
    })
    .sort((a, b) => a.restaurant_name.localeCompare(b.restaurant_name))
}

// Combine every aggregation so the route handler stays easy to test
export function buildAnalyticsPayload(
  input: {
    activePlans: readonly ActivePlanRow[]
    revenueRows: readonly RevenueRow[]
    deliveredRows: readonly DeliveredBatchRow[]
    restaurants: readonly RestaurantHygieneRow[]
    meals: readonly MealHygieneRow[]
  },
  now: Date = new Date()
): AnalyticsPayload {
  const revenueSeries = buildRevenueSeries(input.revenueRows, now)
  const todayKey = getIstDateKey(now)
  const active = summarizeActivePlans(input.activePlans)
  const mealsDeliveredToday = sumDeliveredMeals(input.deliveredRows, todayKey)

  return {
    kpis: {
      total_active_subscriptions: active.total,
      revenue_today: revenueSeries.find((point) => point.date === todayKey)?.revenue ?? 0,
      meals_delivered_today: mealsDeliveredToday,
      waste_saved_kg: calculateWasteSaved(active.predictedMeals, mealsDeliveredToday),
    },
    revenue_last_7_days: revenueSeries,
    hostel_deliveries: aggregateHostelDeliveries(input.deliveredRows),
    hygiene_trends: buildHygieneTrends(input.restaurants, input.meals),
    generated_at: now.toISOString(),
  }
}

// Optional as_of parameter makes demos and tests deterministic
function parseAsOf(value: string | null): Date | null {
  if (!value) return new Date()
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/**
 * GET /api/analytics
 * Return KPI cards, revenue trend, hostel distribution and hygiene trends.
 */
export async function GET(request: Request) {
  await connection()
  try { if (operator(request) !== 'admin') throw new Error() }
  catch { return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 }) }
  try {
    const { searchParams } = new URL(request.url)
    const now = parseAsOf(searchParams.get('as_of'))

    if (!now) {
      return NextResponse.json({ error: 'as_of must be a valid date' }, { status: 400 })
    }

    const days = getLastSevenIstDays(now)
    const startIso = getIstDayStart(days[0]).toISOString()
    const endIso = new Date(
      getIstDayStart(days[days.length - 1]).getTime() + DAY_MS - 1
    ).toISOString()

    // All independent reads run together to keep dashboard latency low
    const [activeResult, revenueResult, deliveredResult, restaurantResult, mealResult] =
      await Promise.all([
        supabase.from('subscriptions').select('plan_type').eq('status', 'active'),
        supabase
          .from('subscriptions')
          .select('plan_type, created_at')
          .gte('created_at', startIso)
          .lte('created_at', endIso),
        supabase
          .from('delivery_batches')
          .select('hostel_block, meal_ids, delivered_at')
          .eq('status', 'delivered')
          .gte('delivered_at', startIso)
          .lte('delivered_at', endIso),
        supabase
          .from('restaurants')
          .select('id, name, avg_hygiene_score')
          .order('name', { ascending: true }),
        supabase.from('meals').select('restaurant_id, hygiene_score'),
      ])

    // Surface the first database failure with context for server logs
    const queryError =
      activeResult.error ||
      revenueResult.error ||
      deliveredResult.error ||
      restaurantResult.error ||
      mealResult.error

    if (queryError) {
      console.error('GET /api/analytics database error:', queryError)
      return NextResponse.json({ error: 'Failed to load analytics' }, { status: 500 })
    }

    const payload = buildAnalyticsPayload(
      {
        activePlans: (activeResult.data ?? []) as unknown as ActivePlanRow[],
        revenueRows: (revenueResult.data ?? []) as unknown as RevenueRow[],
        deliveredRows: (deliveredResult.data ?? []) as unknown as DeliveredBatchRow[],
        restaurants: (restaurantResult.data ?? []) as unknown as RestaurantHygieneRow[],
        meals: (mealResult.data ?? []) as unknown as MealHygieneRow[],
      },
      now
    )

    return NextResponse.json(payload)
  } catch (error) {
    console.error('GET /api/analytics error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
