/**
 * Meal type definitions
 * Matches the Supabase meals table schema
 */

export type DietaryPreference = 'veg' | 'non_veg' | 'vegan'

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
  dietary_pref: DietaryPreference
  created_at: string
  image_url?: string | null
  average_rating?: number
  rating_count?: number
  delivery_eta_minutes?: number
  restaurant_name?: string
  restaurant_location?: string
}

export interface MenuMeal extends Meal {
  average_rating: number
  rating_count: number
  delivery_eta_minutes: number
  restaurant_name: string
  restaurant_location: string
  match_score: number
  match_reasons: string[]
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