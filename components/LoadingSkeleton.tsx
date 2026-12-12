import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

// Supported skeleton shapes keep loading states consistent across pages
export type SkeletonVariant = 'text' | 'card' | 'list' | 'chart' | 'table' | 'page'

export interface LoadingSkeletonProps {
  variant?: SkeletonVariant
  rows?: number
  className?: string
}

// Base shimmer block reused by every composite skeleton
export function Skeleton({
  className,
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-card', className)}
      style={style}
    />
  )
}

// Text skeleton with a shorter final line for a natural paragraph feel
function TextSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn('h-4', index === rows - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  )
}

// Menu card skeleton mirrors the real MealCard layout
function CardSkeleton() {
  return (
    <div className="space-y-4 rounded-card border border-gray-100 bg-white p-5 shadow-card">
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-5 w-3/4" />
      <TextSkeleton rows={2} />
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-9 w-24" />
      </div>
    </div>
  )
}

// Row skeleton used by lists and order histories
function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-card border border-gray-100 bg-white p-4"
        >
          <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  )
}

// Chart placeholder for analytics and demand dashboards
function ChartSkeleton() {
  return (
    <div className="space-y-6 rounded-card border border-gray-100 bg-white p-6 shadow-card">
      <div className="space-y-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3 w-56" />
      </div>
      <div className="flex h-56 items-end gap-3" aria-hidden="true">
        {[45, 70, 55, 85, 62, 78, 50].map((height, index) => (
          <Skeleton
            key={index}
            className="flex-1 rounded-t-card"
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
    </div>
  )
}

// Table skeleton for hygiene and admin data grids
function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-card border border-gray-100 bg-white p-4" aria-hidden="true">
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  )
}

// Single entry point so pages only need one loading primitive
export function LoadingSkeleton({
  variant = 'text',
  rows,
  className,
}: LoadingSkeletonProps) {
  const content = (() => {
    switch (variant) {
      case 'card':
        return <CardSkeleton />
      case 'list':
        return <ListSkeleton rows={rows} />
      case 'chart':
        return <ChartSkeleton />
      case 'table':
        return <TableSkeleton rows={rows} />
      case 'page':
        return (
          <div className="space-y-6">
            <Skeleton className="h-8 w-1/3" />
            <TextSkeleton rows={2} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          </div>
        )
      case 'text':
      default:
        return <TextSkeleton rows={rows} />
    }
  })()

  return (
    <div role="status" aria-label="Loading content" className={className}>
      {content}
      <span className="sr-only">Loading…</span>
    </div>
  )
}
