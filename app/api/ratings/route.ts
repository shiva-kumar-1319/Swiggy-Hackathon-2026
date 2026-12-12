import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Server-side client mirrors the other API routes
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface RatingBody {
  meal_id?: string
  user_id?: string
  rating?: number
  feedback?: string
}

// POST /api/ratings stores a student rating and returns the meal hygiene score
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as RatingBody
    const { meal_id, user_id, rating, feedback } = body

    if (!meal_id || !user_id) {
      return NextResponse.json(
        { error: 'meal_id and user_id are required' },
        { status: 400 }
      )
    }

    if (rating === undefined || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { error: 'rating must be an integer between 1 and 5' },
        { status: 400 }
      )
    }

    const { data: meal, error: mealError } = await supabase
      .from('meals')
      .select('id, name, hygiene_score')
      .eq('id', meal_id)
      .single()

    if (mealError || !meal) {
      return NextResponse.json({ error: 'Meal not found' }, { status: 404 })
    }

    const { data: savedRating, error: insertError } = await supabase
      .from('meal_ratings')
      .insert({
        meal_id,
        user_id,
        rating,
        feedback: feedback?.trim() || null
      })
      .select()
      .single()

    if (insertError) {
      console.error('Rating insert error:', insertError)
      return NextResponse.json({ error: 'Could not save rating' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      rating: savedRating,
      hygiene_score: meal.hygiene_score,
      meal_name: meal.name
    })
  } catch (error) {
    console.error('POST /api/ratings error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET /api/ratings?meal_id=... returns the average rating for a meal
export async function GET(request: NextRequest) {
  try {
    const mealId = request.nextUrl.searchParams.get('meal_id')
    if (!mealId) {
      return NextResponse.json({ error: 'meal_id is required' }, { status: 400 })
    }

    const { data: ratings, error } = await supabase
      .from('meal_ratings')
      .select('rating')
      .eq('meal_id', mealId)

    if (error) {
      return NextResponse.json({ error: 'Could not load ratings' }, { status: 500 })
    }

    const values = ratings.map((entry) => entry.rating)
    const average = values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : 0

    return NextResponse.json({
      meal_id: mealId,
      average_rating: Number(average.toFixed(2)),
      total_ratings: values.length
    })
  } catch (error) {
    console.error('GET /api/ratings error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
