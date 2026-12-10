import { z } from 'zod'

// Supported cuisine types
export const CUISINE_TYPES = [
  'north-indian',
  'south-indian',
  'chinese',
  'italian',
  'mexican',
  'continental',
  'healthy',
  'desserts',
  'beverages',
  'snacks'
] as const

// Available time slots for meal delivery
export const TIME_SLOTS = [
  '07:00',
  '08:00',
  '09:00',
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00'
] as const

// Create enum types for Zod
const CuisineTypeEnum = z.enum(CUISINE_TYPES)
const TimeSlotEnum = z.enum(TIME_SLOTS)

// Nutrition info schema
export const nutritionInfoSchema = z.object({
  calories: z.number().int().min(0).optional(),
  protein: z.number().min(0).optional(),
  carbs: z.number().min(0).optional(),
  fat: z.number().min(0).optional(),
  fiber: z.number().min(0).optional(),
  sugar: z.number().min(0).optional(),
  sodium: z.number().min(0).optional()
}).optional()

// Meal creation schema
export const createMealSchema = z.object({
  name: z.string()
    .min(1, 'Meal name is required')
    .max(100, 'Meal name must be less than 100 characters'),
  price: z.number()
    .int()
    .positive('Price must be a positive integer'),
  cuisine_type: CuisineTypeEnum,
  nutrition_info: nutritionInfoSchema,
  available_slots: z.array(TimeSlotEnum)
    .min(1, 'At least one time slot is required')
    .refine(
      (slots) => new Set(slots).size === slots.length,
      'Duplicate time slots are not allowed'
    ),
  max_capacity: z.number()
    .int()
    .positive('Max capacity must be a positive integer'),
  restaurant_id: z.string().uuid('Invalid restaurant ID')
})

// Meal update schema (all fields optional)
export const updateMealSchema = createMealSchema.partial().extend({
  id: z.string().uuid('Invalid meal ID')
})

// Query parameters for GET /api/meals
export const mealsQuerySchema = z.object({
  restaurant_id: z.string().uuid().optional(),
  cuisine_type: CuisineTypeEnum.optional(),
  min_price: z.coerce.number().int().min(0).optional(),
  max_price: z.coerce.number().int().min(0).optional(),
  available_only: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0)
})

// Type exports
export type CreateMealInput = z.infer<typeof createMealSchema>
export type UpdateMealInput = z.infer<typeof updateMealSchema>
export type MealsQuery = z.infer<typeof mealsQuerySchema>
export type CuisineType = z.infer<typeof createMealSchema>['cuisine_type']
export type TimeSlot = z.infer<typeof createMealSchema>['available_slots'][number]

// Validation helper functions
export function validateCreateMeal(data: unknown) {
  return createMealSchema.safeParse(data)
}

export function validateUpdateMeal(data: unknown) {
  return updateMealSchema.safeParse(data)
}

export function validateMealsQuery(data: unknown) {
  return mealsQuerySchema.safeParse(data)
}