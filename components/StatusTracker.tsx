'use client'

import { Check } from 'lucide-react'
import { ORDER_STATUS_META, ORDER_STATUS_STEPS } from '@/lib/constants'
import type { OrderStatus } from '@/lib/types/order'
import { cn } from '@/lib/utils'

interface StatusTrackerProps {
  status: OrderStatus
  className?: string
}

export function StatusTracker({ status, className }: StatusTrackerProps) {
  const currentStep = ORDER_STATUS_META[status].step

  return (
    <ol className={cn('flex items-start', className)} aria-label="Order progress">
      {ORDER_STATUS_STEPS.map((label, index) => {
        const completed = index < currentStep
        const active = index === currentStep

        return (
          <li key={label} className="relative flex flex-1 flex-col items-center gap-1.5">
            {index > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2',
                  index <= currentStep ? 'bg-swiggy' : 'bg-gray-200'
                )}
              />
            )}

            <span
              className={cn(
                'relative z-10 grid h-7 w-7 place-items-center rounded-full border-2 text-[11px] font-bold transition-colors duration-300',
                completed && 'border-swiggy bg-swiggy text-white',
                active && 'border-swiggy bg-white text-swiggy shadow-[0_0_0_4px_rgba(252,128,25,0.15)]',
                !completed && !active && 'border-gray-200 bg-white text-gray-400'
              )}
            >
              {completed ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : index + 1}
            </span>

            <span
              className={cn(
                'text-center text-[10px] font-semibold leading-tight sm:text-[11px]',
                active ? 'text-swiggy-dark' : completed ? 'text-text' : 'text-gray-400'
              )}
            >
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
