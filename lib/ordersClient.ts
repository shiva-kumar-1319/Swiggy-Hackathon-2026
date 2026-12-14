import { supabase } from './supabase'
import type { MealSlotId, Order } from './types/order'

export type OrderWithToken = Order & { pickupToken?: string | null }

export class OrderApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'OrderApiError'
    this.status = status
  }
}

async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? null
}

async function authorizedHeaders(json = false): Promise<HeadersInit> {
  const token = await getAccessToken()
  const headers: Record<string, string> = {}

  if (json) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  return headers
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' })
  const payload = (await response.json().catch(() => null)) as
    | { error?: string }
    | null

  if (!response.ok) {
    throw new OrderApiError(
      response.status,
      payload?.error || 'Something went wrong. Please try again.'
    )
  }

  return payload as T
}

export async function createOrderApi(
  input: { mealId: string; quantity: number; slot: MealSlotId },
  idempotencyKey: string
): Promise<OrderWithToken> {
  const data = await request<{ order: OrderWithToken }>('/api/orders', {
    method: 'POST',
    headers: {
      ...(await authorizedHeaders(true)),
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(input),
  })

  return data.order
}

export async function fetchOrdersApi(): Promise<OrderWithToken[]> {
  const data = await request<{ orders: OrderWithToken[] }>('/api/orders', {
    headers: await authorizedHeaders(),
  })

  return data.orders
}

export async function fetchOrderApi(id: string): Promise<OrderWithToken> {
  const data = await request<{ order: OrderWithToken }>(
    `/api/orders/${encodeURIComponent(id)}`,
    { headers: await authorizedHeaders() }
  )

  return data.order
}

export async function redeemOrderPickupApi(
  token: string
): Promise<{ order: OrderWithoutToken; alreadyPickedUp: boolean }> {
  const data = await request<{
    order: Order
    alreadyPickedUp: boolean
  }>('/api/orders/pickup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })

  return { order: data.order, alreadyPickedUp: data.alreadyPickedUp }
}

type OrderWithoutToken = Omit<OrderWithToken, 'pickupToken'>

export function subscribeToUserOrders(
  userId: string,
  onChange: () => void
): () => void {
  const channel = supabase
    .channel(`orders-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${userId}` },
      () => onChange()
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}
