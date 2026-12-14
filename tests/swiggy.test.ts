import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createHash } from 'node:crypto'
import { GET, POST } from '@/app/api/swiggy/route'
import { actionSchema, browseFood } from '@/lib/swiggy/food'
import { findPlaces } from '@/lib/swiggy/places'
import { save, sessionFor } from '@/lib/swiggy/oauth'

const origin = 'http://localhost:3000'
const endpoint = origin + '/api/swiggy'
const post = (data: object, cookie = '', source = origin) => POST(new NextRequest(endpoint, {
  method: 'POST', headers: { cookie, host: 'localhost:3000', origin: source, 'content-type': 'application/json' },
  body: JSON.stringify(data),
}))
const callback = (cookie: string, state: string) => GET(new NextRequest(endpoint + '?code=sample&state=' + state, {
  headers: { cookie, host: 'localhost:3000' },
}))
const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]

afterEach(() => vi.unstubAllGlobals())

describe('Swiggy localhost integration', () => {
  it('requires either one saved address or a complete valid coordinate pair', () => {
    const position = { latitude: 17.3, longitude: 78.5 }
    for (const params of [{ action: 'search', query: 'rice' }, { action: 'menu', query: 'rice', restaurantId: 'r' }]) {
      expect(actionSchema.safeParse({ ...params, ...position }).success).toBe(true)
      for (const invalid of [{ latitude: 17 }, { longitude: 78 }, { ...position, latitude: 91 },
        { ...position, longitude: -181 }, { ...position, addressId: 'saved' }]) {
        expect(actionSchema.safeParse({ ...params, ...invalid }).success).toBe(false)
      }
    }
  })

  it('extracts only Indian places and converts GeoJSON longitude first to named coordinates', async () => {
    const place = { properties: { name: 'Campus', city: 'Hyderabad', countrycode: 'IN' },
      geometry: { type: 'Point', coordinates: [78.5, 17.3] } }
    const http = vi.fn(async (url: URL) => {
      expect(url.searchParams.get('q')).toBe('Campus & Hostel')
      expect(url.searchParams.get('countrycode')).toBe('IN')
      return Response.json({ features: [place, place, { ...place, properties: { name: 'Other', countrycode: 'US' } }] })
    })
    vi.stubGlobal('fetch', http)
    expect(await findPlaces('Campus & Hostel')).toEqual([{ label: 'Campus, Hyderabad', latitude: 17.3, longitude: 78.5 }])
  })

  it('expires old session keys without contacting Swiggy', async () => {
    const key = save({ owner: 'local-preview', until: Date.now() - 1, tokens: { access_token: 'old', expires_in: 1 } })
    expect(sessionFor(key)).toBeUndefined()
    expect((await post({ action: 'addresses' }, 'mm_swiggy=' + key)).status).toBe(401)
  })

  it('tries one refresh on an unauthorized MCP response then drops an invalid session', async () => {
    const key = save({ owner: 'local-preview', until: Date.now() + 10000,
      tokens: { access_token: 'old', refresh_token: 'refresh', expires_in: 10 } })
    const http = vi.fn(async (url: string | URL) => String(url).endsWith('/auth/token')
      ? Response.json({ access_token: 'new', expires_in: 3600 })
      : new Response('Unauthorized', { status: 401 }))
    vi.stubGlobal('fetch', http)
    expect((await post({ action: 'addresses' }, 'mm_swiggy=' + key)).status).toBe(401)
    expect(http.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/food', '/auth/token', '/food'])
    expect(sessionFor(key)).toBeUndefined()
  })

  it('blocks arbitrary tools, invalid prices/locations, unauthenticated calls and cross-site requests', async () => {
    expect((await post({ action: 'place_food_order' })).status).toBe(400)
    expect((await post({ action: 'addresses', price: 0 })).status).toBe(400)
    expect((await post({ action: 'search', query: 'rice' })).status).toBe(400)
    expect((await post({ action: 'addresses' })).status).toBe(401)
    expect((await post({ action: 'connect' }, '', 'https://elsewhere.test')).status).toBe(403)
  })

  it('binds state to a browser, exchanges PKCE once, rotates sessions and forgets on disconnect', async () => {
    const http = vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      if (url.endsWith('/register')) {
        expect(body.redirect_uris).toEqual([endpoint])
        return Response.json({ client_id: 'test-client' })
      }
      if (url.endsWith('/auth/token')) {
        expect(body.redirect_uri).toBe(endpoint)
        return Response.json({ access_token: 'private-token', expires_in: 3600, refresh_token: 'private-refresh' })
      }
      throw new Error('Unexpected call')
    })
    vi.stubGlobal('fetch', http)
    const start = await post({ action: 'connect' })
    const auth = new URL((await start.json()).url)
    const pending = cookieOf(start)
    expect(auth.origin).toBe('https://mcp.swiggy.com')
    expect(auth.searchParams.get('scope')).toBe('mcp:tools')
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256')
    const state = auth.searchParams.get('state')!
    expect((await callback('', state)).headers.get('location')).toContain('invalid')
    expect((await callback(pending, 'wrong')).headers.get('location')).toContain('invalid')
    const response = await callback(pending, state)
    expect(response.headers.get('location')).toBe(origin + '/swiggy?auth=connected')
    const verifier = JSON.parse(String(http.mock.calls[1][1].body)).code_verifier
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(auth.searchParams.get('code_challenge'))
    expect((await callback(pending, state)).headers.get('location')).toContain('invalid')
    expect(http).toHaveBeenCalledTimes(2)
    const session = cookieOf(response)
    expect(session).not.toEqual(pending)
    expect(response.headers.get('set-cookie')).toContain('HttpOnly')
    expect(session).not.toContain('private')
    expect(await (await post({ action: 'status' }, session)).json()).toEqual({ connected: true })
    await post({ action: 'disconnect' }, session)
    expect(await (await post({ action: 'status' }, session)).json()).toEqual({ connected: false })
  })

  it('uses the MCP handshake and documented read tools and strips phone numbers', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
      expect(String(url)).toBe('https://mcp.swiggy.com/food')
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer test')
      if (init.method === 'GET') return new Response(null, { status: 405 })
      const { id, method, params } = JSON.parse(String(init.body))
      if (method === 'notifications/initialized') return new Response(null, { status: 202 })
      const rpc = (result: object) => Response.json({ jsonrpc: '2.0', id, result })
      if (method === 'initialize') return rpc({
        protocolVersion: params.protocolVersion, serverInfo: { name: 'fixture', version: '1' }, capabilities: { tools: {} },
      })
      expect(method).toBe('tools/call')
      calls.push(params.name)
      if (params.name === 'get_restaurant_menu') {
        expect(params.arguments).toEqual({ addressId: 'a', restaurantId: 'r', page: 1 })
      } else if (params.name !== 'get_addresses') {
        expect(params.arguments).toMatchObject({ latitude: 17.3, longitude: 78.5 })
        expect(params.arguments).not.toHaveProperty('addressId')
      }
      if (params.name === 'search_menu') {
        expect(params.arguments).toEqual({
          latitude: 17.3, longitude: 78.5, restaurantIdOfAddedItem: 'r', query: 'paneer', offset: 5,
        })
        return rpc({ structuredContent: { success: true, data: {
          items: [
            { name: 'Paneer rice', menu_item_id: 'item', restaurant_id: 'r', price: 160 },
            { name: 'Different kitchen', restaurant_id: 'other' },
            { name: 'Unknown kitchen' },
          ], nextOffset: 10, hasMore: true,
        } }, content: [] })
      }
      const data = params.name === 'get_addresses'
        ? { addresses: [{ id: 'a', addressLine: 'Hostel', phoneNumber: 'private' }], pagination: { total: 1, hasMore: false } }
        : params.name === 'search_restaurants'
          ? { restaurants: [{ id: 'r', name: 'Kitchen', availabilityStatus: 'OPEN' }] }
          : { categories: [{ title: 'Meals', subcategories: [{ title: 'Lunch', items: [{ id: 'd', name: 'Rice', price: 90 }] }] }], hasMore: false }
      return rpc({ structuredContent: { data, success: true }, content: [{ type: 'text', text: 'summary' }] })
    })
    const addresses = await browseFood('test', { action: 'addresses', page: 1 })
    expect(JSON.stringify(addresses)).not.toContain('private')
    await browseFood('test', { action: 'search', latitude: 17.3, longitude: 78.5, query: 'rice' })
    const menu = await browseFood('test', { action: 'menu', addressId: 'a', restaurantId: 'r', page: 1 })
    expect(menu).toMatchObject({ mode: 'categories', groups: [{ title: 'Meals / Lunch', items: [{ name: 'Rice' }] }] })
    const dishes = await browseFood('test', {
      action: 'menu', latitude: 17.3, longitude: 78.5, restaurantId: 'r', query: 'paneer', offset: 5,
    })
    expect(dishes).toMatchObject({
      mode: 'matches', hasMore: true, nextOffset: 10,
      groups: [{ items: [{ name: 'Paneer rice', id: 'item', price: 160 }] }],
    })
    expect(calls).toEqual(['get_addresses', 'search_restaurants', 'get_restaurant_menu', 'search_menu'])
  })
})
