'use client'

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

// Structural inputs keep the chart reusable without importing server types
export interface RevenueChartPoint {
  label: string
  revenue: number
}

export interface HostelChartPoint {
  hostel_block: string
  meals: number
}

export interface RevenueBarDatum {
  label: string
  revenue: number
}

export interface HostelPieDatum {
  name: string
  value: number
  color: string
}

// Swiggy-inspired chart palette rotates through brand-safe colours
export const CHART_COLORS = [
  '#FC8019',
  '#60B246',
  '#E23744',
  '#DB7C38',
  '#686B78',
  '#3D4152',
] as const

// Revenue tooltips use Indian rupee formatting rather than raw digits
export function formatChartCurrency(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

// Compact KPI and axis labels avoid overflowing narrow admin cards
export function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

// Normalise API revenue rows for Recharts' bar layout
export function buildRevenueBarData(
  points: readonly RevenueChartPoint[]
): RevenueBarDatum[] {
  return points.map((point) => ({
    label: point.label,
    revenue: Number.isFinite(point.revenue) ? point.revenue : 0,
  }))
}

// Show the largest hostels plus an "Other" slice to keep the pie readable
export function buildHostelPieData(
  points: readonly HostelChartPoint[],
  maxSlices: number = 6
): HostelPieDatum[] {
  const safeMax = Math.max(2, maxSlices)
  const sorted = [...points]
    .filter((point) => point.meals > 0)
    .sort((a, b) => b.meals - a.meals)

  if (sorted.length === 0) return []

  const visible =
    sorted.length <= safeMax ? sorted : sorted.slice(0, safeMax - 1)
  const remaining =
    sorted.length <= safeMax ? [] : sorted.slice(safeMax - 1)
  const otherTotal = remaining.reduce((total, point) => total + point.meals, 0)

  const slices = visible.map((point, index) => ({
    name: point.hostel_block,
    value: point.meals,
    color: CHART_COLORS[index % CHART_COLORS.length],
  }))

  if (otherTotal > 0) {
    slices.push({
      name: 'Other hostels',
      value: otherTotal,
      color: CHART_COLORS[CHART_COLORS.length - 1],
    })
  }

  return slices
}

// Shared shell keeps both chart cards visually consistent
interface BaseChartProps {
  title: string
  description?: string
  emptyMessage?: string
  className?: string
}

type AnalyticsChartProps = BaseChartProps &
  (
    | { type: 'bar'; data: readonly RevenueChartPoint[] }
    | { type: 'pie'; data: readonly HostelChartPoint[] }
  )

// Render the chart header once for every visualisation
function ChartHeader({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <div className="mb-4">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="text-sm text-ink-muted">{description}</p>}
    </div>
  )
}

// Empty states prevent Recharts from drawing confusing blank axes
function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-72 items-center justify-center rounded-card border border-dashed border-gray-200 text-sm text-ink-muted">
      {message}
    </div>
  )
}

// Revenue bar chart and hostel pie chart share one public component
export function AnalyticsChart(props: AnalyticsChartProps) {
  const { title, description, emptyMessage = 'No data yet', className } = props
  const empty =
    props.type === 'bar'
      ? props.data.every((point) => point.revenue === 0)
      : props.data.every((point) => point.meals === 0)

  return (
    <Card className={cn('h-full', className)}>
      <ChartHeader title={title} description={description} />

      {empty ? (
        <ChartEmpty message={emptyMessage} />
      ) : props.type === 'bar' ? (
        <div className="h-72 w-full" role="img" aria-label={title}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={buildRevenueBarData(props.data)}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#EEEEEE" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis tickLine={false} axisLine={false} fontSize={12} width={48} />
              <Tooltip cursor={{ fill: '#FFF3E8' }} />
              <Bar
                dataKey="revenue"
                name="Revenue"
                fill="#FC8019"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-72 w-full" role="img" aria-label={title}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={buildHostelPieData(props.data)}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={88}
                paddingAngle={2}
              >
                {buildHostelPieData(props.data).map((slice) => (
                  <Cell key={slice.name} fill={slice.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
