import { DEMO_ORDERS } from './constants'
import type { CreateOrderInput, Order, OrderStatus } from './types/order'

const STORAGE_KEY = 'messmate-orders'
const UPDATE_EVENT = 'messmate-orders-updated'

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function readOrders(): Order[] {
  if (!canUseStorage()) return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((order): order is Order => (
      typeof order === 'object' &&
      order !== null &&
      typeof order.id === 'string' &&
      typeof order.mealName === 'string'
    ))
  } catch {
    return []
  }
}

function writeOrders(orders: Order[]): void {
  if (!canUseStorage()) return
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders))
  window.dispatchEvent(new Event(UPDATE_EVENT))
}

export function subscribeOrders(listener: () => void): () => void {
  if (!canUseStorage()) return () => {}
  window.addEventListener(UPDATE_EVENT, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener)
    window.removeEventListener('storage', listener)
  }
}

function createOrderId(existing: readonly Order[]): string {
  const used = new Set(existing.map((order) => order.id))
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const id = `MM-${Math.floor(1000 + Math.random() * 9000)}`
    if (!used.has(id)) return id
  }
  return `MM-${Date.now().toString().slice(-4)}`
}

export function createOrder(input: CreateOrderInput): Order {
  const existing = readOrders()
  const order: Order = {
    ...input,
    id: createOrderId(existing),
    totalPrice: input.unitPrice * input.quantity,
    status: 'booked',
    autoAdvance: true,
    createdAt: new Date().toISOString(),
    timeLabel: new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date()),
  }

  writeOrders([order, ...existing])
  return order
}

export function getStoredOrder(id: string): Order | undefined {
  return readOrders().find((order) => order.id.toLowerCase() === id.toLowerCase())
}

export function getOrder(id: string): Order | undefined {
  return getStoredOrder(id) ?? DEMO_ORDERS.find((order) => order.id === id)
}

export function markOrderPickedUp(id: string): Order | undefined {
  const orders = readOrders()
  const index = orders.findIndex((order) => order.id === id)
  if (index === -1) return undefined

  const updated: Order = { ...orders[index], status: 'picked_up', autoAdvance: false }
  const next = [...orders]
  next[index] = updated
  writeOrders(next)
  return updated
}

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

export function getDemoOrderSnapshot(id: string): Order | undefined {
  const order = getOrder(id)
  return order ? withEffectiveStatus(order) : undefined
}
