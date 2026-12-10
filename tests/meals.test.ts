import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest'
import { 
  createMealSchema, 
  updateMealSchema, 
  mealsQuerySchema,
  validateCreateMeal,
  validateUpdateMeal,
  validateMealsQuery,
  CUISINE_TYPES,
  TIME_SLOTS,
  type CreateMealInput
} from '@/lib/validations/meal'

// Use valid UUID v4 format for testing
const VALID_RESTAURANT_ID = '550e8400-e29b-41d4-a716-446655440000'
const VALID_MEAL_ID = '550e8400-e29b-41d4-a716-446655440001'

describe('Meal Validation Schemas', () => {
  const validMealData: CreateMealInput = {
    name: 'Butter Chicken with Naan',
    price: 180,
    cuisine_type: 'north-indian',
    nutrition_info: {
      calories: 450,
      protein: 25,
      carbs: 40,
      fat: 18
    },
    available_slots: ['12:00', '13:00', '19:00', '20:00'],
    max_capacity: 50,
    restaurant_id: VALID_RESTAURANT_ID
  }

  describe('createMealSchema', () => {
    it('should validate a correct meal', () => {
      const result = validateCreateMeal(validMealData)
      if (!result.success) {
        console.log('Validation errors:', result.error.flatten())
      }
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.name).toBe('Butter Chicken with Naan')
        expect(result.data.price).toBe(180)
        expect(result.data.available_slots).toEqual(['12:00', '13:00', '19:00', '20:00'])
      }
    })

    it('should reject empty name', () => {
      const result = validateCreateMeal({ ...validMealData, name: '' })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.name).toContain('Meal name is required')
      }
    })

    it('should reject name too long', () => {
      const result = validateCreateMeal({ ...validMealData, name: 'a'.repeat(101) })
      expect(result.success).toBe(false)
    })

    it('should reject zero or negative price', () => {
      expect(validateCreateMeal({ ...validMealData, price: 0 }).success).toBe(false)
      expect(validateCreateMeal({ ...validMealData, price: -10 }).success).toBe(false)
    })

    it('should reject non-integer price', () => {
      const result = validateCreateMeal({ ...validMealData, price: 180.5 })
      expect(result.success).toBe(false)
    })

    it('should reject invalid cuisine type', () => {
      const result = validateCreateMeal({ ...validMealData, cuisine_type: 'invalid-cuisine' })
      expect(result.success).toBe(false)
    })

    it('should accept all valid cuisine types', () => {
      for (const cuisine of CUISINE_TYPES) {
        const result = validateCreateMeal({ ...validMealData, cuisine_type: cuisine })
        if (!result.success) {
          console.log(`Failed for cuisine: ${cuisine}`, result.error.flatten())
        }
        expect(result.success).toBe(true)
      }
    })

    it('should reject empty available_slots', () => {
      const result = validateCreateMeal({ ...validMealData, available_slots: [] })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.available_slots).toContain('At least one time slot is required')
      }
    })

    it('should reject duplicate time slots', () => {
      const result = validateCreateMeal({ 
        ...validMealData, 
        available_slots: ['12:00', '12:00', '19:00'] 
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.flatten().fieldErrors.available_slots).toContain('Duplicate time slots are not allowed')
      }
    })

    it('should reject invalid time slots', () => {
      const result = validateCreateMeal({ 
        ...validMealData, 
        available_slots: ['25:00', '12:00'] 
      })
      expect(result.success).toBe(false)
    })

    it('should accept all valid time slots', () => {
      const result = validateCreateMeal({ 
        ...validMealData, 
        available_slots: TIME_SLOTS 
      })
      if (!result.success) {
        console.log('All time slots error:', result.error.flatten())
      }
      expect(result.success).toBe(true)
    })

    it('should reject zero or negative max_capacity', () => {
      expect(validateCreateMeal({ ...validMealData, max_capacity: 0 }).success).toBe(false)
      expect(validateCreateMeal({ ...validMealData, max_capacity: -5 }).success).toBe(false)
    })

    it('should reject non-integer max_capacity', () => {
      const result = validateCreateMeal({ ...validMealData, max_capacity: 50.5 })
      expect(result.success).toBe(false)
    })

    it('should reject invalid restaurant_id UUID', () => {
      const result = validateCreateMeal({ ...validMealData, restaurant_id: 'invalid-uuid' })
      expect(result.success).toBe(false)
    })

    it('should accept valid UUID v4 restaurant_id', () => {
      const result = validateCreateMeal({ ...validMealData, restaurant_id: VALID_RESTAURANT_ID })
      expect(result.success).toBe(true)
    })

    it('should accept valid nutrition_info', () => {
      const result = validateCreateMeal({
        ...validMealData,
        nutrition_info: {
          calories: 450,
          protein: 25.5,
          carbs: 40,
          fat: 18,
          fiber: 5,
          sugar: 8,
          sodium: 800
        }
      })
      expect(result.success).toBe(true)
    })

    it('should accept empty nutrition_info', () => {
      const result = validateCreateMeal({ ...validMealData, nutrition_info: {} })
      expect(result.success).toBe(true)
    })

    it('should accept undefined nutrition_info', () => {
      const { nutrition_info, ...rest } = validMealData
      const result = validateCreateMeal(rest)
      expect(result.success).toBe(true)
    })

    it('should reject negative nutrition values', () => {
      const result = validateCreateMeal({
        ...validMealData,
        nutrition_info: { calories: -100 }
      })
      expect(result.success).toBe(false)
    })
  })

  describe('updateMealSchema', () => {
    it('should validate partial update with ID', () => {
      const result = validateUpdateMeal({
        id: VALID_MEAL_ID,
        name: 'Updated Meal Name',
        price: 200
      })
      if (!result.success) {
        console.log('Update partial error:', result.error.flatten())
      }
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.name).toBe('Updated Meal Name')
        expect(result.data.price).toBe(200)
        expect(result.data.id).toBe(VALID_MEAL_ID)
      }
    })

    it('should require ID field', () => {
      const result = validateUpdateMeal({ name: 'Test' })
      expect(result.success).toBe(false)
    })

    it('should reject invalid ID format', () => {
      const result = validateUpdateMeal({ id: 'invalid', name: 'Test' })
      expect(result.success).toBe(false)
    })

    it('should validate all fields when provided', () => {
      const result = validateUpdateMeal({
        id: VALID_MEAL_ID,
        ...validMealData
      })
      if (!result.success) {
        console.log('Update all fields error:', result.error.flatten())
      }
      expect(result.success).toBe(true)
    })
  })

  describe('mealsQuerySchema', () => {
    it('should validate default query params', () => {
      const result = validateMealsQuery({})
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.limit).toBe(50)
        expect(result.data.offset).toBe(0)
      }
    })

    it('should validate custom limit and offset', () => {
      const result = validateMealsQuery({ limit: '20', offset: '10' })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.limit).toBe(20)
        expect(result.data.offset).toBe(10)
      }
    })

    it('should reject limit > 100', () => {
      const result = validateMealsQuery({ limit: '101' })
      expect(result.success).toBe(false)
    })

    it('should reject negative offset', () => {
      const result = validateMealsQuery({ offset: '-1' })
      expect(result.success).toBe(false)
    })

    it('should validate restaurant_id filter', () => {
      const result = validateMealsQuery({ restaurant_id: VALID_RESTAURANT_ID })
      if (!result.success) {
        console.log('Query restaurant_id error:', result.error.flatten())
      }
      expect(result.success).toBe(true)
    })

    it('should reject invalid restaurant_id', () => {
      const result = validateMealsQuery({ restaurant_id: 'invalid' })
      expect(result.success).toBe(false)
    })

    it('should validate cuisine_type filter', () => {
      const result = validateMealsQuery({ cuisine_type: 'north-indian' })
      expect(result.success).toBe(true)
    })

    it('should validate price range filters', () => {
      const result = validateMealsQuery({ min_price: '100', max_price: '500' })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data.min_price).toBe(100)
        expect(result.data.max_price).toBe(500)
      }
    })

    it('should validate available_only boolean', () => {
      expect(validateMealsQuery({ available_only: 'true' }).success).toBe(true)
      expect(validateMealsQuery({ available_only: 'false' }).success).toBe(true)
    })
  })
})

describe('Capacity and Availability Checks', () => {
  it('should enforce max_capacity > 0', () => {
    const result = validateCreateMeal({
      name: 'Test Meal',
      price: 100,
      cuisine_type: 'north-indian',
      available_slots: ['12:00'],
      max_capacity: 0,
      restaurant_id: VALID_RESTAURANT_ID
    })
    expect(result.success).toBe(false)
  })

  it('should enforce at least one time slot', () => {
    const result = validateCreateMeal({
      name: 'Test Meal',
      price: 100,
      cuisine_type: 'north-indian',
      available_slots: [],
      max_capacity: 50,
      restaurant_id: VALID_RESTAURANT_ID
    })
    expect(result.success).toBe(false)
  })

  it('should enforce unique time slots', () => {
    const result = validateCreateMeal({
      name: 'Test Meal',
      price: 100,
      cuisine_type: 'north-indian',
      available_slots: ['12:00', '12:00'],
      max_capacity: 50,
      restaurant_id: VALID_RESTAURANT_ID
    })
    expect(result.success).toBe(false)
  })

  it('should enforce price > 0', () => {
    const result = validateCreateMeal({
      name: 'Test Meal',
      price: 0,
      cuisine_type: 'north-indian',
      available_slots: ['12:00'],
      max_capacity: 50,
      restaurant_id: VALID_RESTAURANT_ID
    })
    expect(result.success).toBe(false)
  })
})