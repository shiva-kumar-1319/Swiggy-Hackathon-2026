import crypto from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { DEMO_MENU_MEALS } from './demoMenu'
import {
  FALLBACK_MEAL_IMAGE,
  MEAL_SLOTS,
  resolvePickupLocation,
} from './constants'
import {
  OrderQrConfigError,
  verifyOrderPickupToken,
} from './orderQr'
import type { User } from './supabase'
import type { DietaryPreference } from './types/meal'
import type { MealSlotId, Order } from './types/order'

export class OrderServiceError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'OrderServiceError'
    this.status = status
  }
}

export type OrderRow = {
  id: string
  user_id: string
  meal_id: string
  meal_name: string
  image_url: string | null
  dietary_pref: DietaryPreference
  restaurant_name: string | null
  quantity: number
  unit_price: number
  total_price: number
  slot: MealSlotId
  pickup_time: string
  pickup_location: string
  student_name: string
  student_phone: string | null
  status: Order['status']
  auto_advance: boolean
  idempotency_key: string
  picked_up_at: string | null
  created_at: string
}

export type MealSnapshot = {
  id: string
  name: string
  price: number
  dietaryPref: DietaryPreference
  imageUrl: string
  restaurantId?: string
  restaurantName: string
}

export type ParsedOrderRequest = {
  mealId: string
  quantity: number
  slot: MealSlotId
  idempotencyKey: string
}

const MAX_QUANTITY = 4
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/

export function isMealSlotId(value: unknown): value is MealSlotId {
  return value === 'lunch' || value === 'dinner'
}

export function parseOrderRequest(
  body: unknown,
  idempotencyKey: string | null
): ParsedOrderRequest {
  if (!body || typeof body !== 'object') {
    throw new OrderServiceError(400, 'Order details are missing.')
  }

  const input = body as Record<string, unknown>
  const mealId = typeof input.mealId === 'string' ? input.mealId.trim() : ''

  if (!mealId || mealId.length > 200) {
    throw new OrderServiceError(400, 'Choose a meal to book.')
  }

  const quantity = input.quantity
  if (
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_QUANTITY
  ) {
    throw new OrderServiceError(400, `Choose between 1 and ${MAX_QUANTITY} meals.`)
  }

  if (!isMealSlotId(input.slot)) {
    throw new OrderServiceError(400, 'Choose a valid lunch or dinner slot.')
  }

  if (!idempotencyKey || !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)) {
    throw new OrderServiceError(
      400,
      'A valid Idempotency-Key header is required to place an order.'
    )
  }

  return { mealId, quantity, slot: input.slot, idempotencyKey }
}

export function validateProfileForOrdering(
  profile: User | null
): User & { name: string } {
  if (!profile) {
    throw new OrderServiceError(404, 'Complete onboarding before booking a meal.')
  }
  if (!profile.name || !profile.name.trim()) {
    throw new OrderServiceError(400, 'Add your name before booking a meal.')
  }
  return profile as User & { name: string }
}

export function buildOrderRow(
  orderId: string,
  profile: User & { name: string },
  meal: MealSnapshot,
  input: ParsedOrderRequest
): OrderRow {
  const slot = MEAL_SLOTS.find((entry) => entry.id === input.slot)
  if (!slot) {
    throw new OrderServiceError(400, 'Choose a valid lunch or dinner slot.')
  }

  const unitPrice = Math.max(0, Math.round(meal.price))

  return {
    id: orderId,
    user_id: profile.id,
    meal_id: meal.id,
    meal_name: meal.name,
    image_url: meal.imageUrl || FALLBACK_MEAL_IMAGE,
    dietary_pref: meal.dietaryPref,
    restaurant_name: meal.restaurantName,
    quantity: input.quantity,
    unit_price: unitPrice,
    total_price: unitPrice * input.quantity,
    slot: input.slot,
    pickup_time: slot.pickupTime,
    pickup_location: resolvePickupLocation(profile.hostel_block),
    student_name: profile.name.trim(),
    student_phone: profile.phone,
    status: 'booked',
    auto_advance: true,
    idempotency_key: input.idempotencyKey,
    picked_up_at: null,
    created_at: new Date().toISOString(),
  }
}

export function mapOrderRow(row: OrderRow): Order {
  return {
    id: row.id,
    mealId: row.meal_id,
    mealName: row.meal_name,
    imageUrl: row.image_url || FALLBACK_MEAL_IMAGE,
    dietaryPref: row.dietary_pref,
    restaurantName: row.restaurant_name || 'Campus Kitchen',
    quantity: row.quantity,
    unitPrice: row.unit_price,
    totalPrice: row.total_price,
    slot: row.slot,
    pickupTime: row.pickup_time,
    pickupLocation: row.pickup_location,
    status: row.status,
    autoAdvance: row.auto_advance,
    studentName: row.student_name,
    studentPhone: row.student_phone ?? undefined,
    createdAt: row.created_at,
    timeLabel: new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(row.created_at)),
  }
}

export function generateOrderId(): string {
  return `MM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
}

type MealLookupRow = {
  id: string
  name: string
  price: number | string
  dietary_pref: DietaryPreference
  image_url: string | null
  restaurants:
    | { name: string | null }
    | Array<{ name: string | null }>
    | null
}

export async function findMealSnapshot(
  supabase: SupabaseClient,
  mealId: string
): Promise<MealSnapshot | null> {
  const demoMeal = DEMO_MENU_MEALS.find((meal) => meal.id === mealId)
  if (demoMeal) {
    return {
      id: demoMeal.id,
      name: demoMeal.name,
      price: demoMeal.price,
      dietaryPref: demoMeal.dietary_pref,
      imageUrl: demoMeal.image_url || FALLBACK_MEAL_IMAGE,
      restaurantId: demoMeal.restaurant_id,
      restaurantName: demoMeal.restaurant_name,
    }
  }

  const { data, error } = await supabase
    .from('meals')
    .select('id, restaurant_id, name, price, dietary_pref, image_url, restaurants(name)')
    .eq('id', mealId)
    .maybeSingle()

  if (error) {
    throw new OrderServiceError(500, 'Could not load the selected meal.')
  }
  if (!data) return null

  const row = data as unknown as MealLookupRow
  const restaurant = Array.isArray(row.restaurants) ? row.restaurants[0] : row.restaurants
  const price = typeof row.price === 'number' ? row.price : Number.parseFloat(row.price)

  return {
    id: row.id,
    name: row.name,
    price: Number.isFinite(price) ? price : 0,
    dietaryPref: row.dietary_pref,
    imageUrl: row.image_url || FALLBACK_MEAL_IMAGE,
    restaurantId: data.restaurant_id,
    restaurantName: restaurant?.name || 'Campus Kitchen',
  }
}

export async function createOrderWithIdempotency(
  supabase: SupabaseClient,
  profile: User & { name: string },
  meal: MealSnapshot,
  input: ParsedOrderRequest
): Promise<{ order: Order; replayed: boolean }> {
  const existing = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', profile.id)
    .eq('idempotency_key', input.idempotencyKey)
    .maybeSingle()

  if (existing.data) {
    return { order: mapOrderRow(existing.data as OrderRow), replayed: true }
  }

  let lastError: string | null = null

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const row = buildOrderRow(generateOrderId(), profile, meal, input)
    const { data, error } = await supabase.from('orders').insert(row).select('*').single()

    if (!error && data) {
      return { order: mapOrderRow(data as OrderRow), replayed: false }
    }

    lastError = error?.message ?? 'Unknown insert error'

    if (error?.code === '23505') {
      const replay = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', profile.id)
        .eq('idempotency_key', input.idempotencyKey)
        .maybeSingle()

      if (replay.data) {
        return { order: mapOrderRow(replay.data as OrderRow), replayed: true }
      }
      continue
    }

    break
  }

  console.error('[orders] create failed:', lastError)
  throw new OrderServiceError(500, 'Could not save your order. Please try again.')
}

export async function listOrdersForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    throw new OrderServiceError(500, 'Could not load your orders.')
  }

  return ((data ?? []) as OrderRow[]).map(mapOrderRow)
}

export async function getOrderForUser(
  supabase: SupabaseClient,
  userId: string,
  orderId: string
): Promise<Order | null> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    throw new OrderServiceError(500, 'Could not load this order.')
  }

  return data ? mapOrderRow(data as OrderRow) : null
}

export async function redeemPickupToken(
  supabase: SupabaseClient,
  token: string
): Promise<{ order: Order; alreadyPickedUp: boolean }> {
  let verified

  try {
    verified = verifyOrderPickupToken(token)
  } catch (error) {
    if (error instanceof OrderQrConfigError) {
      throw new OrderServiceError(503, error.message)
    }
    throw error
  }

  if (!verified) {
    throw new OrderServiceError(401, 'This pickup QR code is invalid or has expired.')
  }

  const { data: existing, error: readError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', verified.orderId)
    .maybeSingle()

  if (readError) {
    throw new OrderServiceError(500, 'Could not load this order.')
  }
  if (!existing) {
    throw new OrderServiceError(404, 'Order not found for this pickup code.')
  }

  const row = existing as OrderRow
  const rowStatus: string = row.status

  if (rowStatus === 'picked_up') {
    return { order: mapOrderRow(row), alreadyPickedUp: true }
  }
  if (rowStatus === 'cancelled') {
    throw new OrderServiceError(409, 'This order was cancelled and cannot be picked up.')
  }

  const { data: updated, error: updateError } = await supabase
    .from('orders')
    .update({
      status: 'picked_up',
      picked_up_at: new Date().toISOString(),
      auto_advance: false,
    })
    .eq('id', row.id)
    .neq('status', 'picked_up')
    .select('*')
    .maybeSingle()

  if (!updateError && updated) {
    return { order: mapOrderRow(updated as OrderRow), alreadyPickedUp: false }
  }

  const { data: current } = await supabase
    .from('orders')
    .select('*')
    .eq('id', row.id)
    .maybeSingle()

  if (current && (current as OrderRow).status === 'picked_up') {
    return { order: mapOrderRow(current as OrderRow), alreadyPickedUp: true }
  }

  console.error('[orders] pickup update failed:', updateError?.message)
  throw new OrderServiceError(500, 'Could not confirm pickup. Try scanning again.')
}
