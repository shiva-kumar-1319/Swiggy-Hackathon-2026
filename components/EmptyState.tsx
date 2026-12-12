import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface EmptyStateProps {
  title: string
  description?: string
  action?: ReactNode
  icon?: ReactNode
  className?: string
}

// Warm illustrated empty state reused by menus, orders and analytics
export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-4 rounded-card border border-dashed border-orange-200 bg-primary-soft/40 px-6 py-12 text-center',
        className
      )}
    >
      <div className="text-primary" aria-hidden="true">
        {icon ?? <EmptyPlateIllustration />}
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {description && (
          <p className="mx-auto max-w-md text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {action}
    </div>
  )
}

// Lightweight inline SVG keeps the empty state dependency-free
function EmptyPlateIllustration() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" fill="none">
      <circle cx="48" cy="48" r="34" fill="#FFF3E8" stroke="#FC8019" strokeWidth="3" />
      <circle cx="48" cy="48" r="22" fill="white" stroke="#FC8019" strokeWidth="2" strokeDasharray="5 5" />
      <path d="M38 48h20M48 38v20" stroke="#FC8019" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 78c6-5 12-7 18-7M78 18c-5 6-7 12-7 18" stroke="#E26A0A" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
