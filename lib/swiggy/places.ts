import { z } from 'zod'

export type Place = { label: string; latitude: number; longitude: number }

const feature = z.object({
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  properties: z.object({
    countrycode: z.literal('IN'), name: z.string().optional(), street: z.string().optional(),
    locality: z.string().optional(), district: z.string().optional(), city: z.string().optional(),
    county: z.string().optional(), state: z.string().optional(), postcode: z.string().optional(),
  }),
})

// Photon accepts public place names. No Swiggy credentials, address book or GPS data are forwarded.
export async function findPlaces(query: string): Promise<Place[]> {
  const url = new URL('https://photon.komoot.io/api/')
  url.search = new URLSearchParams({ q: query, countrycode: 'IN', lang: 'en', limit: '10' }).toString()
  const response = await fetch(url, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error('Location lookup unavailable')
  const { features } = z.object({ features: z.array(z.unknown()) }).parse(await response.json())
  const results = new Map<string, Place>()
  for (const entry of features) {
    const item = feature.safeParse(entry)
    if (!item.success) continue
    const { geometry, properties: p } = item.data
    const [longitude, latitude] = geometry.coordinates
    const parts = [p.name || p.street, p.locality, p.district, p.city || p.county, p.state, p.postcode]
    const label = [...new Set(parts.filter(Boolean))].join(', ')
    if (label && !results.has(label)) results.set(label, { label, latitude, longitude })
    if (results.size === 6) break
  }
  return [...results.values()]
}
