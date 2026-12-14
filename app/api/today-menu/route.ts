import { connection, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { FastApiConfigError, fastApiFetch } from '@/lib/fastapi'
import { normalizeDietaryPreference } from '@/lib/menuCatalog'
import type { MenuMeal } from '@/lib/types/meal'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface MealRow {
  id: string
  restaurant_id: string
  name: string
  price: number
  created_at: string
  cuisine_type: string | null
  nutrition_info: Record<string, number> | null
  time_slots: string[] | null
  available_slots: number
  max_capacity: number
  hygiene_score: number
  dietary_pref: 'veg' | 'non_veg' | 'vegan'
  image_url: string | null
  avg_rating: number
  rating_count: number
  delivery_eta_minutes: number
  restaurants: {
    name: string
    address: string
  } | Array<{
    name: string
    address: string
  }> | null
}

/**
 * GET /api/today-menu
 * Fetch a menu whose database results are restricted to the student's diet.
 */
export async function GET(request: NextRequest) {
  await connection()
  try {
    const userId = new URL(request.url).searchParams.get('user_id')

    if (!userId) {
      return NextResponse.json({ error: 'user_id is required' }, { status: 400 })
    }

    const { data: subscription, error: subscriptionError } = await supabase
      .from('subscriptions')
      .select('id, plan_type, status, user_id, qr_code')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (subscriptionError || !subscription) {
      return NextResponse.json({ error: 'No active subscription found' }, { status: 404 })
    }

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, name, dietary_pref, budget_range')
      .eq('id', userId)
      .single()

    if (userError || !user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const dietaryPreference = normalizeDietaryPreference(user.dietary_pref)
    if (!dietaryPreference) {
      return NextResponse.json({ error: 'A valid dietary preference is required' }, { status: 400 })
    }

    const maxPrice = user.budget_range === '1500-2000'
      ? 180
      : user.budget_range === '2000-2500'
        ? 220
        : 250

    const { data: databaseMeals, error: mealsError } = await supabase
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
      .eq('dietary_pref', dietaryPreference)
      .lte('price', maxPrice)
      .gt('available_slots', 0)
      .order('avg_rating', { ascending: false })
      .limit(30)

    if (mealsError) {
      console.error('Database meals fetch error:', mealsError)
      return NextResponse.json({ error: 'Failed to fetch meals' }, { status: 500 })
    }

    const mealRows = (databaseMeals || []) as unknown as MealRow[]
    const mealById = new Map<string, MenuMeal>()
    for (const row of mealRows) {
      const restaurant = Array.isArray(row.restaurants) ? row.restaurants[0] : row.restaurants
      mealById.set(row.id, {
        id: row.id,
        restaurant_id: row.restaurant_id,
        name: row.name,
        price: Number(row.price),
        cuisine_type: row.cuisine_type || 'other',
        nutrition_info: row.nutrition_info,
        available_slots: row.time_slots || [],
        max_capacity: row.max_capacity,
        hygiene_score: Number(row.hygiene_score),
        dietary_pref: row.dietary_pref,
        created_at: row.created_at,
        image_url: row.image_url,
        average_rating: Number(row.avg_rating),
        rating_count: row.rating_count,
        delivery_eta_minutes: row.delivery_eta_minutes,
        restaurant_name: restaurant?.name || 'Campus restaurant',
        restaurant_location: restaurant?.address || 'Campus location',
        match_score: Number(row.avg_rating) / 5,
        match_reasons: ['Fits your dietary preference', 'Available for delivery']
      })
    }

    let rankedIds: string[] = []
    let aiAvailable = false
    try {
      const data = await fastApiFetch<{
        recommended_meals?: Array<{ meal_id?: unknown }>
      }>(
        '/personalize-menu',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: user.id,
            dietary_pref: user.dietary_pref,
            budget_range: user.budget_range,
            cuisine_preferences: null,
            excluded_ingredients: null,
            top_k: 10
          })
        },
        5000
      )

      aiAvailable = true

      if (Array.isArray(data.recommended_meals)) {
        rankedIds = Array.from(new Set(data.recommended_meals
          .map((meal) => meal?.meal_id)
          .filter((id): id is string => typeof id === 'string' && mealById.has(id))))
      }
    } catch (error) {
      if (error instanceof FastApiConfigError) {
        return NextResponse.json({ error: error.message }, { status: 503 })
      }
      console.warn('FastAPI personalization failed; using dietary-filtered database order:', error)
    }

    const rankedSet = new Set(rankedIds)
    const meals = [
      ...rankedIds.map((id) => mealById.get(id)!),
      ...Array.from(mealById.values()).filter((meal) => !rankedSet.has(meal.id))
    ]

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        dietary_pref: dietaryPreference,
        budget_range: user.budget_range
      },
      subscription: {
        id: subscription.id,
        plan_type: subscription.plan_type,
        status: subscription.status,
        qr_code: subscription.qr_code
      },
      meals,
      date: new Date().toISOString().slice(0, 10),
      meal_count: meals.length,
      ai_available: aiAvailable
    })
  } catch (error) {
    console.error('GET /api/today-menu error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
