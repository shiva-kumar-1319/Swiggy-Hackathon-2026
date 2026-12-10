import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * GET /api/today-menu
 * Fetch personalized menu for the authenticated user
 * Query params: user_id (required)
 * Calls FastAPI /personalize-menu endpoint for personalization
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('user_id')

    if (!userId) {
      return NextResponse.json(
        { error: 'user_id is required' },
        { status: 400 }
      )
    }

    // Verify user exists and has active subscription
    const { data: subscription, error: subError } = await supabase
      .from('subscriptions')
      .select('id, plan_type, status, user_id')
      .eq('user_id', userId)
      .eq('status', 'active')
      .single()

    if (subError || !subscription) {
      return NextResponse.json(
        { error: 'No active subscription found' },
        { status: 404 }
      )
    }

    // Get user profile for dietary preferences and budget
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, name, dietary_pref, budget_range, hostel_block')
      .eq('id', userId)
      .single()

    if (userError || !user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Call FastAPI personalization endpoint
    const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8000'

    interface RecommendedMeal {
      meal_id: string
      name: string
      cuisine_type: string
      price: number
      hygiene_score: number
      nutrition_info: Record<string, number> | null
      available_slots: string[]
      match_score: number
      match_reasons: string[]
    }

    let recommendedMeals: RecommendedMeal[] = []
    try {
      const response = await fetch(`${fastApiUrl}/personalize-menu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          dietary_pref: user.dietary_pref,
          budget_range: user.budget_range,
          cuisine_preferences: null,
          excluded_ingredients: null,
          top_k: 10
        }),
        // Timeout after 5 seconds
        signal: AbortSignal.timeout(5000)
      })

      if (response.ok) {
        const data = await response.json()
        recommendedMeals = data.recommended_meals || []
      }
    } catch (error) {
      console.warn('FastAPI personalization failed, falling back to database:', error)
    }

    // If personalization failed or returned empty, fallback to database meals
    if (recommendedMeals.length === 0) {
      const { data: meals, error: mealsError } = await supabase
        .from('meals')
        .select(`
          id,
          restaurant_id,
          name,
          price,
          cuisine_type,
          nutrition_info,
          available_slots,
          max_capacity,
          hygiene_score,
          dietary_pref,
          created_at,
          restaurants (
            id,
            name,
            address,
            avg_hygiene_score
          )
        `)
        .eq('dietary_pref', user.dietary_pref === 'non_veg' ? 'non_veg' : user.dietary_pref)
        .lte('price', user.budget_range === '1500-2000' ? 180 : user.budget_range === '2000-2500' ? 220 : 250)
        .gt('available_slots', '{}')
        .order('hygiene_score', { ascending: false })
        .limit(10)

      if (mealsError) {
        console.error('Database meals fetch error:', mealsError)
        return NextResponse.json(
          { error: 'Failed to fetch meals' },
          { status: 500 }
        )
      }

      // Map database meals to expected format
      recommendedMeals = (meals || []).map(meal => ({
        meal_id: meal.id,
        name: meal.name,
        cuisine_type: meal.cuisine_type,
        price: meal.price,
        hygiene_score: meal.hygiene_score,
        nutrition_info: meal.nutrition_info,
        available_slots: meal.available_slots,
        match_score: meal.hygiene_score / 5.0,
        match_reasons: ['Matches your dietary preference', 'Within budget', 'High hygiene score']
      }))
    }

    // Get today's date for QR code freshness
    const today = new Date().toISOString().split('T')[0]

    // Return personalized menu with subscription info
    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        dietary_pref: user.dietary_pref,
        budget_range: user.budget_range,
        hostel_block: user.hostel_block
      },
      subscription: {
        id: subscription.id,
        plan_type: subscription.plan_type,
        status: subscription.status
      },
      meals: recommendedMeals,
      date: today,
      meal_count: recommendedMeals.length
    })
  } catch (error) {
    console.error('GET /api/today-menu error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}