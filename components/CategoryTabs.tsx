'use client'

import type { MealCategory } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface CategoryTabsProps {
  categories: readonly MealCategory[]
  active: MealCategory['id']
  onChange: (category: MealCategory['id']) => void
  className?: string
}

export function CategoryTabs({ categories, active, onChange, className }: CategoryTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Filter meals by dietary preference"
      className={cn('scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0', className)}
    >
      {categories.map((category) => {
        const selected = active === category.id
        return (
          <button
            key={category.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(category.id)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-150 active:scale-95',
              selected
                ? 'border-swiggy bg-swiggy text-white shadow-sm'
                : 'border-gray-200 bg-white text-text-secondary hover:border-swiggy/40 hover:text-swiggy-dark'
            )}
          >
            <span aria-hidden="true">{category.emoji}</span>
            {category.label}
          </button>
        )
      })}
    </div>
  )
}
