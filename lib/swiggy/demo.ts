import { randomUUID } from 'node:crypto'
import type { Addresses, Dish, Menu, Restaurants } from './food'

import { database, register } from '../plan/store'

export type Offer = { kitchen: string; meal: string; basePrice: number; imageUrl?: string; validUntil: number }
export type DemoStore = {
  restaurants: Map<string, string>
  offers: Map<string, Offer>
}
export function newStore(): DemoStore {
  return { restaurants: new Map(), offers: new Map() }
}

// Only attach a booking handle to priced, available items returned by Swiggy.
// Keep menu prices server-side and scoped to the active local demo session.
export function withOffers(store: DemoStore, result: Restaurants | Menu | Addresses, restaurantId?: string) {
  if ('restaurants' in result) {
    for (const r of result.restaurants) {
      if (!r.id) continue
      if (r.availabilityStatus === 'OPEN') store.restaurants.set(r.id, r.name)
      else {
        store.restaurants.delete(r.id)
        for (const [key, offer] of store.offers) if (offer.kitchen === 'swiggy:' + r.id) store.offers.delete(key)
      }
    }
  }
  if (!restaurantId || !('groups' in result)) return result
  const restaurant = store.restaurants.get(restaurantId)
  if (!restaurant) return result
  const kitchen = 'swiggy:' + restaurantId
  const { active, discount } = register(database(), kitchen, restaurant)
  const attach = (item: Dish) => {
    if (!item.price || item.price < 0 || (item.inStock != null && !item.inStock)) return item
    if (!active) return { ...item, closed: true }
    const offer = randomUUID()
    store.offers.set(offer, {
      meal: item.name, imageUrl: item.imageUrl, kitchen, basePrice: item.price, validUntil: Date.now() + 900000,
    })
    if (store.offers.size > 1500) store.offers.delete(store.offers.keys().next().value!)
    return { ...item, offer, discount, price: Math.round(item.price * (100 - discount)) / 100 }
  }
  return { ...result, groups: result.groups.map(group => ({ ...group, items: group.items.map(attach) })) }
}
