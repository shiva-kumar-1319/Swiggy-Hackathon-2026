/**
 * Meal type definitions
 * Matches the Supabase meals table schema
 */

export interface Meal {
  id: string
  restaurant_id: string
  name: string
  price: number
  cuisine_type: string
  nutrition_info: Record<string, number> | null
  available_slots: string[]
  max_capacity: number
  hygiene_score: number
  dietary_pref: 'veg' | 'non_veg' | 'vegan'
  created_at: string
}

export interface Restaurant {
  id: string
  name: string
  address: string
  fssai_license: string
  avg_hygiene_score: number
  created_at: string
}

export interface MealWithRestaurant extends Meal {
  restaurants: Restaurant
}