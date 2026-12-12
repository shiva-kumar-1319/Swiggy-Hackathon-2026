import type { LucideIcon } from 'lucide-react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'

type StatTone = 'orange' | 'green' | 'red' | 'violet'

interface StatCardProps {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: StatTone
  delta?: string
  deltaDirection?: 'up' | 'down'
  className?: string
}

const toneClasses: Record<StatTone, { icon: string; accent: string }> = {
  orange: { icon: 'bg-primary-soft text-swiggy-dark', accent: 'bg-swiggy' },
  green: { icon: 'bg-green-50 text-veg', accent: 'bg-veg' },
  red: { icon: 'bg-red-50 text-non-veg', accent: 'bg-non-veg' },
  violet: { icon: 'bg-violet-50 text-vegan', accent: 'bg-vegan' },
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'orange',
  delta,
  deltaDirection = 'up',
  className,
}: StatCardProps) {
  const toneStyle = toneClasses[tone]
  const positive = deltaDirection === 'up'

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-gray-100 bg-white p-4 shadow-card',
        className
      )}
    >
      <span className={cn('absolute inset-x-0 top-0 h-1 opacity-80', toneStyle.accent)} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium text-text-secondary">{label}</p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-text">{value}</p>
          {hint && <p className="mt-0.5 text-[11px] text-text-secondary">{hint}</p>}
        </div>
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', toneStyle.icon)} aria-hidden="true">
          <Icon size={20} strokeWidth={2.1} />
        </span>
      </div>
      {delta && (
        <span
          className={cn(
            'mt-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
            positive ? 'bg-green-50 text-veg' : 'bg-red-50 text-non-veg'
          )}
        >
          {positive ? <TrendingUp size={11} aria-hidden="true" /> : <TrendingDown size={11} aria-hidden="true" />}
          {delta}
        </span>
      )}
    </div>
  )
}
