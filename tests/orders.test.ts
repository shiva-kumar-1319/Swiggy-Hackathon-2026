import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  OrderServiceError,
  buildOrderRow,
  findMealSnapshot,
  mapOrderRow,
  parseOrderRequest,
  validateProfileForOrdering,
} from '@/lib/orders'
import type { User } from '@/lib/supabase'

const profile = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'student@example.com',
  phone: '+919876543210',
  name: 'Test Student',
  hostel_block: 'Block A',
  dietary_pref: 'veg',
  budget_range: '2000-2500',
  created_at: '2026-01-01T00:00:00.000Z',
} satisfies User

const idempotencyKey = 'order-key-12345678'

describe('order request validation', () => {
  it('requires a valid idempotency key', () => {
    expect(() =>
      parseOrderRequest({ mealId: 'demo-paneer-rice', quantity: 1, slot: 'lunch' }, null)
    ).toThrow(OrderServiceError)

    expect(() =>
      parseOrderRequest(
        { mealId: 'demo-paneer-rice', quantity: 1, slot: 'lunch' },
        'short'
      )
    ).toThrow('Idempotency-Key')
  })

  it('rejects invalid quantities and slots', () => {
    expect(() =>
      parseOrderRequest(
        { mealId: 'demo-paneer-rice', quantity: 0, slot: 'lunch' },
        idempotencyKey
      )
    ).toThrow('between 1 and 4')

    expect(() =>
      parseOrderRequest(
        { mealId: 'demo-paneer-rice', quantity: 2, slot: 'breakfast' },
        idempotencyKey
      )
    ).toThrow('lunch or dinner')
  })

  it('ignores client-supplied pricing fields', () => {
    const parsed = parseOrderRequest(
      {
        mealId: 'demo-paneer-rice',
        quantity: 3,
        slot: 'dinner',
        unitPrice: 1,
        totalPrice: 3,
        pickupLocation: 'Attacker controlled',
      },
      idempotencyKey
    )

    expect(parsed).toEqual({
      mealId: 'demo-paneer-rice',
      quantity: 3,
      slot: 'dinner',
      idempotencyKey,
    })
  })

  it('requires a complete profile name', () => {
    expect(() => validateProfileForOrdering(null)).toThrow('Complete onboarding')
    expect(() =>
      validateProfileForOrdering({ ...profile, name: '   ' } as User)
    ).toThrow('Add your name')
    expect(validateProfileForOrdering(profile).name).toBe('Test Student')
  })
})

describe('server-built order records', () => {
  it('derives prices, pickup details, and student identity from trusted data', async () => {
    const meal = await findMealSnapshot(
      {} as SupabaseClient,
      'demo-paneer-rice'
    )

    expect(meal).not.toBeNull()
    expect(meal!.price).toBe(180)

    const input = parseOrderRequest(
      { mealId: meal!.id, quantity: 3, slot: 'lunch', unitPrice: 1 },
      idempotencyKey
    )
    const row = buildOrderRow('MM-ABCD1234', profile, meal!, input)

    expect(row.user_id).toBe(profile.id)
    expect(row.unit_price).toBe(180)
    expect(row.total_price).toBe(540)
    expect(row.student_name).toBe('Test Student')
    expect(row.student_phone).toBe('+919876543210')
    expect(row.pickup_location).toBe('Block A Lobby')
    expect(row.pickup_time).toBe('Today, 12:30 PM')
    expect(row.status).toBe('booked')
    expect(row.idempotency_key).toBe(idempotencyKey)
  })

  it('maps rows back to the client order shape', async () => {
    const meal = await findMealSnapshot(
      {} as SupabaseClient,
      'demo-paneer-rice'
    )
    const row = buildOrderRow(
      'MM-ABCD1234',
      profile,
      meal!,
      parseOrderRequest(
        { mealId: meal!.id, quantity: 2, slot: 'dinner' },
        idempotencyKey
      )
    )
    const order = mapOrderRow(row)

    expect(order.id).toBe('MM-ABCD1234')
    expect(order.mealId).toBe('demo-paneer-rice')
    expect(order.totalPrice).toBe(360)
    expect(order.slot).toBe('dinner')
    expect(order.studentName).toBe('Test Student')
    expect(order.timeLabel).toBeTruthy()
  })
})
