'use client'

import { Meal } from '@/lib/types/meal'

interface MealCardProps {
  meal: Meal
  onSelect?: () => void
  className?: string
}

/**
 * Reusable Meal Card Component
 * Displays meal info: name, image placeholder, price, hygiene badge, nutrition summary
 * Used in today's menu page and restaurant dashboard
 */
export function MealCard({ meal, onSelect, className = '' }: MealCardProps) {
  // Determine hygiene badge color
  const getHygieneBadge = (score: number) => {
    if (score >= 4.5) return 'bg-green-100 text-green-800'
    if (score >= 4.0) return 'bg-yellow-100 text-yellow-800'
    return 'bg-red-100 text-red-800'
  }

  // Format nutrition summary
  const nutrition = meal.nutrition_info as Record<string, number> | null
  const calories = nutrition?.calories ?? 'N/A'
  const protein = nutrition?.protein ?? 'N/A'

  return (
    <div
      className={`bg-white rounded-card border border-gray-100 shadow-card hover:shadow-lg transition-all duration-200 cursor-pointer ${onSelect ? 'hover:ring-2 hover:ring-primary' : ''} ${className}`}
      onClick={onSelect}
      role={onSelect ? 'button' : 'article'}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={(e) => { if (onSelect && (e.key === 'Enter' || e.key === ' ')) onSelect() }}
    >
      {/* Meal Image Placeholder */}
      <div className="relative aspect-video bg-gray-100 rounded-t-card overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
          <svg
            className="w-16 h-16 text-gray-300"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        </div>

        {/* Cuisine Badge */}
        <div className="absolute top-3 left-3">
          <span className="px-2 py-1 text-xs font-medium bg-white/90 backdrop-blur-sm rounded-full text-gray-700 capitalize">
            {meal.cuisine_type.replace('-', ' ')}
          </span>
        </div>

        {/* Hygiene Score Badge */}
        <div className="absolute top-3 right-3">
          <span className={`px-2 py-1 text-xs font-bold rounded-full ${getHygieneBadge(meal.hygiene_score)}`}>
            {meal.hygiene_score.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Meal Details */}
      <div className="p-4 space-y-3">
        {/* Name and Price */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold text-gray-900 line-clamp-1 flex-1 min-w-0">
            {meal.name}
          </h3>
          <span className="text-xl font-bold text-primary whitespace-nowrap">
            ₹{meal.price}
          </span>
        </div>

        {/* Nutrition Summary */}
        <div className="flex items-center gap-4 text-sm text-gray-600">
          <div className="flex items-center gap-1">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            <span className="font-medium">{calories}</span>
            <span className="text-gray-400">kcal</span>
          </div>
          <div className="flex items-center gap-1">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            <span className="font-medium">{protein}</span>
            <span className="text-gray-400">g protein</span>
          </div>
        </div>

        {/* Dietary Tag */}
        <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
          <span className={`px-3 py-1 text-xs font-medium rounded-full ${
            meal.dietary_pref === 'veg' ? 'bg-green-100 text-green-800' :
            meal.dietary_pref === 'vegan' ? 'bg-purple-100 text-purple-800' :
            'bg-orange-100 text-orange-800'
          }`}>
            {meal.dietary_pref === 'veg' ? '🥗 Vegetarian' :
             meal.dietary_pref === 'vegan' ? '🌱 Vegan' :
             '🍗 Non-Veg'}
          </span>

          {/* Available Slots Preview */}
          {meal.available_slots && meal.available_slots.length > 0 && (
            <span className="ml-auto text-xs text-gray-500 flex items-center gap-1">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {meal.available_slots.length} slots
            </span>
          )}
        </div>
      </div>
    </div>
  )
}