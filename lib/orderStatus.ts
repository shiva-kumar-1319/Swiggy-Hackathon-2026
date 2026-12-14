import type { Order, OrderStatus } from './types/order'

export function getEffectiveStatus(order: Order, now: number = Date.now()): OrderStatus {
  if (order.status === 'picked_up') return 'picked_up'
  if (!order.autoAdvance) return order.status

  const ageMs = now - new Date(order.createdAt).getTime()
  if (!Number.isFinite(ageMs) || ageMs < 0) return order.status

  if (ageMs >= 2 * 60 * 1000) return 'ready'
  if (ageMs >= 45 * 1000) return 'preparing'
  return 'booked'
}

export function withEffectiveStatus(order: Order, now: number = Date.now()): Order {
  return { ...order, status: getEffectiveStatus(order, now) }
}
