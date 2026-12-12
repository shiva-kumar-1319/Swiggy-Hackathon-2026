import type { DietaryPreference } from './meal'

export type OrderStatus = 'booked' | 'preparing' | 'ready' | 'picked_up'

export type MealSlotId = 'lunch' | 'dinner'

export interface Order {
  id: string
  mealId: string
  mealName: string
  imageUrl: string
  dietaryPref: DietaryPreference
  restaurantName: string
  quantity: number
  unitPrice: number
  totalPrice: number
  slot: MealSlotId
  pickupTime: string
  pickupLocation: string
  status: OrderStatus
  autoAdvance?: boolean
  studentName: string
  studentPhone?: string
  createdAt: string
  timeLabel?: string
}

export interface CreateOrderInput {
  mealId: string
  mealName: string
  imageUrl: string
  dietaryPref: DietaryPreference
  restaurantName: string
  quantity: number
  unitPrice: number
  slot: MealSlotId
  pickupTime: string
  pickupLocation: string
  studentName: string
  studentPhone?: string
}
