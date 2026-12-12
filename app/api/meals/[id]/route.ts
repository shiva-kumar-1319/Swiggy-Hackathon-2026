import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateUpdateMeal } from '@/lib/validations/meal'

// Initialize Supabase client with service role for server-side operations
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

/**
 * PATCH /api/meals/[id]
 * Update a meal
 * Body: partial meal data (name, price, cuisine_type, nutrition_info, available_slots, max_capacity)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    
    // Validate request body with ID
    const validation = validateUpdateMeal({ ...body, id })
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { id: _id, ...updateData } = validation.data
    void _id
    const databaseUpdate: Record<string, unknown> = { ...updateData }
    if (updateData.available_slots) {
      databaseUpdate.time_slots = updateData.available_slots
      delete databaseUpdate.available_slots
    }

    // Check if meal exists
    const { data: existingMeal, error: fetchError } = await supabase
      .from('meals')
      .select('id')
      .eq('id', id)
      .single()

    if (fetchError || !existingMeal) {
      return NextResponse.json(
        { error: 'Meal not found' },
        { status: 404 }
      )
    }

    // Update meal
    const { data: meal, error } = await supabase
      .from('meals')
      .update(databaseUpdate)
      .eq('id', id)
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
      return NextResponse.json(
        { error: 'Failed to update meal' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      meal: {
        ...meal,
        available_slots: meal.time_slots || []
      }
    })
  } catch (error) {
    console.error('PATCH /api/meals/[id] error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/meals/[id]
 * Delete a meal
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(id)) {
      return NextResponse.json(
        { error: 'Invalid meal ID format' },
        { status: 400 }
      )
    }

    // Check if meal exists
    const { data: existingMeal, error: fetchError } = await supabase
      .from('meals')
      .select('id')
      .eq('id', id)
      .single()

    if (fetchError || !existingMeal) {
      return NextResponse.json(
        { error: 'Meal not found' },
        { status: 404 }
      )
    }

    // Delete meal
    const { error } = await supabase
      .from('meals')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to delete meal' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, message: 'Meal deleted successfully' })
  } catch (error) {
    console.error('DELETE /api/meals/[id] error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}