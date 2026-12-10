import type { ReactNode } from 'react'
import { Card } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

// Tones let KPI cards hint at success, warning or error without losing brand
export type KpiTone = 'primary' | 'success' | 'warning' | 'danger'

// Shared props keep every admin KPI visually identical
export interface KPICardProps {
  label: string
  value: string | number
  icon: ReactNode
  hint?: string
  tone?: KpiTone
}

// Orange is the default accent, matching Swiggy's KPI treatment
const toneClasses: Record<KpiTone, { border: string; icon: string }> = {
  primary: { border: 'border-l-primary', icon: 'bg-primary-soft text-primary' },
  success: { border: 'border-l-success', icon: 'bg-green-50 text-success' },
  warning: { border: 'border-l-warning', icon: 'bg-amber-50 text-warning' },
  danger: { border: 'border-l-danger', icon: 'bg-red-50 text-danger' },
}

// Format counts and currency consistently across KPI values
export function formatKpiValue(value: string | number): string {
  if (typeof value === 'string') return value
  return value.toLocaleString('en-IN')
}

// Compact card with icon, value and label used on the admin dashboard
export function KPICard({
  label,
  value,
  icon,
  hint,
  tone = 'primary',
}: KPICardProps) {
  const toneStyle = toneClasses[tone]

  return (
    <Card
      padding="md"
      className={cn('border-l-4', toneStyle.border)}
      aria-label={`${label}: ${formatKpiValue(value)}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-medium text-ink-muted">{label}</p>
          <p className="text-2xl font-bold tracking-tight text-ink">
            {formatKpiValue(value)}
          </p>
          {hint && <p className="text-xs text-ink-muted">{hint}</p>}
        </div>

        <span
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-card',
            toneStyle.icon
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>
    </Card>
  )
}
