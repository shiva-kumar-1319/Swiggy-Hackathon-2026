import { forwardRef } from 'react'
import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

// Card variants cover plain surfaces, elevated panels and clickable tiles
export type CardVariant = 'default' | 'elevated' | 'interactive' | 'flat'
export type CardPadding = 'none' | 'sm' | 'md' | 'lg'

// Shared card props keep spacing and elevation consistent
export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  padding?: CardPadding
}

// Soft 8px radius and subtle shadow match the Swiggy design system
const variantClasses: Record<CardVariant, string> = {
  default: 'bg-white border border-gray-100 shadow-card',
  elevated: 'bg-white border border-gray-100 shadow-lg',
  interactive:
    'bg-white border border-gray-100 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg',
  flat: 'bg-surface-muted border border-transparent',
}

// Padding scale used by cards and their content sections
const paddingClasses: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
}

// Surface container for menus, stat blocks and forms
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant = 'default', padding = 'lg', className, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-card',
        variantClasses[variant],
        paddingClasses[padding],
        className
      )}
      {...props}
    />
  )
})

Card.displayName = 'Card'

// Optional sections help compose richer cards without repeating classes
export function CardHeader({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-4 space-y-1', className)} {...props} />
}

export function CardTitle({
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-lg font-semibold text-ink', className)}
      {...props}
    />
  )
}

export function CardDescription({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('text-sm text-ink-muted', className)} {...props} />
  )
}

export function CardContent({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('space-y-3', className)} {...props} />
}

export function CardFooter({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('mt-4 flex items-center gap-3 border-t border-gray-100 pt-4', className)}
      {...props}
    />
  )
}
