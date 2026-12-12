import { connection, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateCreateMeal, validateMealsQuery } from '@/lib/validations/meal'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * GET /api/meals
 * Fetch meals with optional filtering
 * Query params: restaurant_id, cuisine_type, min_price, max_price, available_only, limit, offset
 */
export async function GET(request: NextRequest) {
  try {
    await connection()
    const { searchParams } = new URL(request.url)
    
    // Validate query parameters
    const queryValidation = validateMealsQuery(Object.fromEntries(searchParams))
    if (!queryValidation.success) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: queryValidation.error.flatten() },
        { status: 400 }
      )
    }

    const { 
      restaurant_id, 
      cuisine_type, 
      min_price, 
      max_price, 
      available_only, 
      limit, 
      offset 
    } = queryValidation.data

    // Build Supabase query
    let query = supabase
      .from('meals')
      .select(`
        id,
        restaurant_id,
        name,
        price,
        cuisine_type,
        nutrition_info,
        available_slots,
        time_slots,
        max_capacity,
        hygiene_score,
        created_at,
        restaurants (
          id,
          name,
          address,
          avg_hygiene_score
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    // Apply filters
    if (restaurant_id) {
      query = query.eq('restaurant_id', restaurant_id)
    }
    if (cuisine_type) {
      query = query.eq('cuisine_type', cuisine_type)
    }
    if (min_price !== undefined) {
      query = query.gte('price', min_price)
    }
    if (max_price !== undefined) {
      query = query.lte('price', max_price)
    }
    if (available_only) {
      query = query.gt('available_slots', 0)
    }

    const { data: meals, error, count } = await query

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch meals' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      meals: (meals || []).map((meal) => ({
        ...meal,
        available_slots: meal.time_slots || []
      })),
      pagination: {
        total: count || 0,
        limit,
        offset,
        hasMore: (count || 0) > offset + limit
      }
    })
  } catch (error) {
    console.error('GET /api/meals error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/meals
 * Create a new meal
 * Body: name, price, cuisine_type, nutrition_info, available_slots, max_capacity, restaurant_id
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Validate request body
    const validation = validateCreateMeal(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const mealData = validation.data

    // Insert meal into database
    const { data: meal, error } = await supabase
      .from('meals')
      .insert({
        name: mealData.name,
        price: mealData.price,
        cuisine_type: mealData.cuisine_type,
        nutrition_info: mealData.nutrition_info || {},
        available_slots: mealData.max_capacity,
        time_slots: mealData.available_slots,
        max_capacity: mealData.max_capacity,
        restaurant_id: mealData.restaurant_id,
        hygiene_score: 5.0 // Default hygiene score
      })
      .select(`
        id,
        restaurant_id,
        name,
        price,
        cuisine_type,
        nutrition_info,
        available_slots,
        time_slots,
        max_capacity,
        hygiene_score,
        created_at
      `)
      .single()

    if (error) {
      console.error('Database error:', error)
      // Check for foreign key constraint violation
      if (error.code === '23503') {
        return NextResponse.json(
          { error: 'Restaurant not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to create meal' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      meal: {
        ...meal,
        available_slots: meal.time_slots || []
      }
    }, { status: 201 })
  } catch (error) {
    console.error('POST /api/meals error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}