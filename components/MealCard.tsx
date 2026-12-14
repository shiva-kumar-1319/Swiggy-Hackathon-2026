'use client'

import Image from 'next/image'
import { Clock, Plus, Star, UtensilsCrossed } from 'lucide-react'
import { BLUR_DATA_URL, DIET_META, FALLBACK_MEAL_IMAGE } from '@/lib/constants'
import type { Meal } from '@/lib/types/meal'
import { cn } from '@/lib/utils'

interface MealCardProps {
  meal: Meal
  onSelect?: () => void
  className?: string
  remaining?: number
  preload?: boolean
}

export function MealCard({ meal, remaining, onSelect, className, preload = false }: MealCardProps) {
  const diet = DIET_META[meal.dietary_pref]
  const nutrition = meal.nutrition_info as Record<string, number> | null
  const calories = nutrition?.calories
  const rating = meal.average_rating ?? 4.5
  const ratingCount = meal.rating_count ?? 0
  const eta = meal.delivery_eta_minutes ?? 30
  const slotsLeft = remaining ?? meal.available_slots?.length ?? 0

  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card transition-[transform,box-shadow] duration-200 ease-out will-change-transform hover:-translate-y-0.5 hover:shadow-lg',
        className
      )}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-orange-50">
        <Image
          src={meal.image_url || FALLBACK_MEAL_IMAGE}
          alt={meal.name}
          fill
          preload={preload}
          placeholder="blur"
          blurDataURL={BLUR_DATA_URL}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />

        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-text shadow-sm backdrop-blur">
          <span className={cn('h-2.5 w-2.5 rounded-[3px] border-2 border-white ring-1', diet.dotClass)} />
          {diet.label}
        </span>

        {slotsLeft > 0 ? (
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-text shadow-sm backdrop-blur">
            {slotsLeft} {remaining===undefined?'windows':'left'}
          </span>
        ) : (
          <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-danger shadow-sm backdrop-blur">
            Sold out
          </span>
        )}

        {ratingCount>0 && <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md bg-[#24693a] px-2 py-1 text-xs font-bold text-white shadow-sm">
          <Star size={12} fill="currentColor" aria-hidden="true" />
          {rating.toFixed(1)}
        </span>}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-snug text-text">
            {meal.name}
          </h3>
          <span className="shrink-0 text-[15px] font-bold text-text">
            {('₹'+meal.price.toLocaleString('en-IN',{maximumFractionDigits:2}))}
          </span>
        </div>

        <p className="line-clamp-1 text-[13px] font-medium text-text-secondary">
          {meal.restaurant_name || 'Campus Kitchen'}
          <span className="mx-1.5 text-gray-300">•</span>
          <span className="font-normal capitalize">{meal.cuisine_type?.replace('-', ' ')}</span>
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-text-secondary">
          <span className="inline-flex items-center gap-1">
            <Star size={12} className="text-swiggy" fill="currentColor" aria-hidden="true" />
            {ratingCount > 0 ? `${ratingCount} ratings` : 'New on MessMate'}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock size={12} aria-hidden="true" />
            {remaining===undefined ? eta+' min pickup' : 'Batch pickup'}
          </span>
          {!!nutrition?.protein && <span>{nutrition.protein} g protein</span>}
          <span className="inline-flex items-center gap-1">
            <UtensilsCrossed size={12} aria-hidden="true" />
            {calories ? `${calories} kcal` : 'Fresh daily'}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-dashed border-gray-100 pt-3">
          <span className="text-[11px] font-medium text-text-secondary">
            Hygiene <span className="font-bold text-veg">{meal.hygiene_score.toFixed(1)}</span>
          </span>
          <button
            type="button"
            onClick={onSelect}
            disabled={!onSelect || slotsLeft === 0}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-swiggy/40 bg-primary-soft px-4 text-[13px] font-bold text-swiggy-dark transition-all hover:bg-swiggy hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-primary-soft disabled:hover:text-swiggy-dark"
          >
            <Plus size={14} strokeWidth={3} aria-hidden="true" />
            Book
          </button>
        </div>
      </div>
    </article>
  )
}
