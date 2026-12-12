import { DEMO_MENU_MEALS } from './demoMenu'
import { supabase } from './supabase'
import type { MenuMeal } from './types/meal'

interface MealRow {
  id: string
  restaurant_id: string
  name: string
  price: number | string
  created_at: string
  cuisine_type: string | null
  nutrition_info: Record<string, number> | null
  time_slots: string[] | null
  available_slots: number | null
  max_capacity: number | null
  hygiene_score: number | string | null
  dietary_pref: 'veg' | 'non_veg' | 'vegan'
  image_url: string | null
  avg_rating: number | string | null
  rating_count: number | null
  delivery_eta_minutes: number | null
  restaurants:
    | { name: string; address: string }
    | Array<{ name: string; address: string }>
    | null
}

function toNumber(value: number | string | null | undefined, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '')
  return Number.isFinite(parsed) ? parsed : fallback
}

export function mapMealRow(row: MealRow): MenuMeal {
  const restaurant = Array.isArray(row.restaurants) ? row.restaurants[0] : row.restaurants
  const rating = toNumber(row.avg_rating, 4.5)

  return {
    id: row.id,
    restaurant_id: row.restaurant_id,
    name: row.name,
    price: toNumber(row.price, 0),
    cuisine_type: row.cuisine_type || 'North Indian',
    nutrition_info: row.nutrition_info,
    available_slots: row.time_slots ?? [],
    max_capacity: row.max_capacity ?? 50,
    hygiene_score: toNumber(row.hygiene_score, 4.5),
    dietary_pref: row.dietary_pref,
    created_at: row.created_at,
    image_url: row.image_url,
    average_rating: rating,
    rating_count: row.rating_count ?? 0,
    delivery_eta_minutes: row.delivery_eta_minutes ?? 30,
    restaurant_name: restaurant?.name || 'Campus Kitchen',
    restaurant_location: restaurant?.address || 'Campus Food Court',
    match_score: rating / 5,
    match_reasons: ['Fits your dietary preference', 'Fresh from the campus kitchen'],
  }
}

export async function fetchTodayMeals(): Promise<MenuMeal[]> {
  try {
    const { data, error } = await supabase
      .from('meals')
      .select(`
        id,
        restaurant_id,
        name,
        price,
        created_at,
        cuisine_type,
        nutrition_info,
        time_slots,
        available_slots,
        max_capacity,
        hygiene_score,
        dietary_pref,
        image_url,
        avg_rating,
        rating_count,
        delivery_eta_minutes,
        restaurants (
          name,
          address
        )
      `)
      .gt('available_slots', 0)
      .order('avg_rating', { ascending: false })
      .limit(60)

    if (error || !data || data.length === 0) {
      return DEMO_MENU_MEALS
    }

    return (data as unknown as MealRow[]).map(mapMealRow)
  } catch {
    return DEMO_MENU_MEALS
  }
}
