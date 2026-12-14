import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { z } from 'zod'

export const issuer = 'https://mcp.swiggy.com'
const id = z.string().min(1).max(256)
const page = z.number().int().positive().max(1000).default(1)
const point = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
}
const search = {
  action: z.literal('search'), query: z.string().trim().min(1).max(100),
  offset: z.number().int().nonnegative().optional(),
}
const getMenu = { action: z.literal('menu'), restaurantId: id, page }
// Accept exactly one location source. Never send a stale address with a new point.
export const actionSchema = z.union([
  z.strictObject({ action: z.literal('connect') }),
  z.strictObject({ action: z.literal('disconnect') }),
  z.strictObject({ action: z.literal('status') }),
  z.strictObject({ action: z.literal('addresses'), page }),
  z.strictObject({ action: z.literal('places'), query: z.string().trim().min(2).max(100) }),
  z.strictObject({ ...search, addressId: id }),
  z.strictObject({ ...search, ...point }),
  z.strictObject({ ...getMenu, addressId: id }),
  z.strictObject({ action: z.literal('menu'), ...point, restaurantId: id,
    query: search.query, offset: search.offset }),
])
type Browse = Extract<z.infer<typeof actionSchema>, { action: 'addresses' | 'search' | 'menu' }>

// Strip phone numbers and other fields that are unnecessary for choosing a saved location.
const addresses = z.object({
  addresses: z.array(z.object({
    id, addressLine: z.string(), addressCategory: z.string().optional(), addressTag: z.string().optional(),
  })),
  pagination: z.object({ hasMore: z.boolean(), total: z.number() }),
})
const photo = z.string().nullish().transform(url => {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' && /(^|\.)swiggy\.com$/.test(parsed.hostname) &&
        !parsed.username && !parsed.password && !parsed.port) return parsed.href
  } catch { /* Missing or malformed image. The UI supplies an illustrative fallback. */ }
  return undefined
}).optional()
const restaurants = z.object({
  restaurants: z.array(z.object({
    id: id.optional(), name: z.string(), cuisines: z.array(z.string()).default([]), imageUrl: photo,
    avgRating: z.number().optional(), areaName: z.string().optional(), costForTwo: z.string().optional(),
    distanceKm: z.number().optional(), deliveryTimeMinutes: z.number().optional(),
    deliveryTimeRange: z.string().optional(), availabilityStatus: z.string().optional(),
  })),
  nextOffset: z.coerce.number().int().nonnegative().nullish(), hasMore: z.boolean().optional(),
})
const dish = z.object({
  imageUrl: photo,
  name: z.string(), price: z.number().nullish(), isVeg: z.boolean().nullish(),
  inStock: z.union([z.number(), z.boolean()]).nullish(),
})
const group = z.object({
  title: z.string(), items: z.array(dish.extend({ id })), hasMoreItems: z.boolean().optional(),
})
const menu = z.object({
  categories: z.array(z.union([group, z.object({ title: z.string(), subcategories: z.array(group) })])),
  hasMore: z.boolean(),
}).transform(({ categories, hasMore }) => ({
  groups: categories.flatMap(c => 'items' in c ? [c] : c.subcategories.map(sub => ({
    ...sub, title: c.title + ' / ' + sub.title,
  }))),
  hasMore, mode: 'categories' as const,
}))

// The live full-menu tool requires an address ID. Coordinate searches use
// restaurant-scoped search_menu, whose pagination uses offsets, not page numbers.
const matches = z.object({
  items: z.array(dish.extend({ menu_item_id: id.nullish(), restaurant_id: id.nullish() })),
  hasMore: z.boolean().optional(), nextOffset: z.coerce.number().int().nonnegative().nullish(),
  restaurantIdOfAddedItem: id.nullish(),
})
function matchingDishes(data: unknown, restaurantId: string, query: string, offset = 0) {
  const result = matches.parse(data)
  const items = result.items
    .filter(item => (item.restaurant_id ?? result.restaurantIdOfAddedItem) === restaurantId)
    .map(({ menu_item_id, ...item }) => ({ ...item, id: menu_item_id }))
  const nextOffset = result.hasMore !== false && result.nextOffset && result.nextOffset > offset
    ? result.nextOffset : undefined
  return {
    mode: 'matches' as const, query, nextOffset, hasMore: nextOffset !== undefined,
    groups: items.length ? [{ title: 'Matches for “' + query + '”', items, hasMoreItems: false }] : [],
  }
}

export type Addresses = z.output<typeof addresses>
export type Restaurants = z.output<typeof restaurants>
export type Dish = z.output<typeof dish> & { id?: string | null; offer?: string; discount?: number; closed?: boolean }
type MenuGroup = { title: string; items: Dish[]; hasMoreItems?: boolean }
export type Menu = (Omit<z.output<typeof menu>, 'groups'> | Omit<ReturnType<typeof matchingDishes>, 'groups'>) & { groups: MenuGroup[] }
export class ExpiredSession extends Error {}

export async function browseFood(token: string, input: Browse) {
  const client = new Client({ name: 'messmate', version: '0.1.0' })
  const transport = new StreamableHTTPClientTransport(new URL('/food', issuer), {
    requestInit: {
      headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', redirect: 'error',
    },
    fetch: (url, options) => {
      const timeout = AbortSignal.timeout(15000)
      return fetch(url, { ...options, signal: options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout })
    },
  })
  // Never pass client-supplied tool names, extra arguments or endpoints through to MCP.
  const { action, ...args } = input
  const scoped = input.action === 'menu' && 'latitude' in input ? input : undefined
  const tool = scoped ? {
    name: 'search_menu',
    arguments: {
      query: scoped.query, latitude: scoped.latitude, longitude: scoped.longitude,
      restaurantIdOfAddedItem: scoped.restaurantId, offset: scoped.offset,
    },
  } : {
    name: { addresses: 'get_addresses', search: 'search_restaurants', menu: 'get_restaurant_menu' }[action],
    arguments: args,
  }
  try {
    await client.connect(transport, { timeout: 15000 })
    const result = await client.callTool(tool, undefined, { timeout: 20000 })
    if (result.isError) throw new Error('Food tool unavailable')
    let payload: unknown = result.structuredContent
    if (!payload || !Object.keys(payload).length) {
      const first = Array.isArray(result.content) ? result.content[0] : null
      if (first?.type !== 'text') throw new Error('Missing Food response')
      payload = JSON.parse(first.text)
    }
    const envelope = z.object({ success: z.boolean().optional(), data: z.unknown().optional() }).parse(payload)
    if (envelope.success === false) throw new Error('Food request declined')
    const data = envelope.data ?? payload
    if (action === 'addresses') return addresses.parse(data)
    if (action === 'search') return restaurants.parse(data)
    if (scoped) return matchingDishes(data, scoped.restaurantId, scoped.query, scoped.offset)
    return menu.parse(data)
  } catch (error) {
    const { code, name } = error as { code?: number; name?: string }
    if (code === 401 || code === -32001 || name === 'UnauthorizedError') throw new ExpiredSession()
    throw error
  } finally {
    await client.close().catch(() => {})
  }
}
