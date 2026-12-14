import { useState } from 'react'
import { ChevronRight, LocateFixed, MapPin } from 'lucide-react'
import type { Place } from '@/lib/swiggy/places'
import { CAMPUS_NAME } from '@/lib/constants'

export type LocationChoice = { label: string; target: { addressId: string } | Omit<Place, 'label'> }

// Public OpenStreetMap points via Photon. These are area references, never delivery addresses.
const nearby = [
  { label: CAMPUS_NAME + ', Nadergul', latitude: 17.2814455, longitude: 78.5396206 },
  { label: 'Balapur, Hyderabad', latitude: 17.3096061, longitude: 78.4999427 },
  { label: 'Meerpet Road, Telangana', latitude: 17.322855, longitude: 78.5277216 },
  { label: 'Badangpet Road, Telangana', latitude: 17.3043234, longitude: 78.5252955 },
]

type Props = {
  busy: boolean
  choose: (choice: LocationChoice) => void
  lookup: (query: string) => Promise<Place[]>
  run: (task: () => Promise<void>) => Promise<void>
}

export function LocationPicker({ busy, choose, lookup, run }: Props) {
  const [term, setTerm] = useState('')
  const [matches, setMatches] = useState<Place[]>()
  const pick = ({ label, latitude, longitude }: Place) => choose({ label, target: { latitude, longitude } })

  const locate = () => run(async () => {
    if (!navigator.geolocation) throw new Error('Location is unavailable in this browser. Type an area instead.')
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, error => reject(new Error(error.code === 1
        ? 'Location access was denied. Type an area or select a shortcut instead.'
        : 'Could not get your position. Type an area or select a shortcut instead.')),
      { timeout: 10000, maximumAge: 60000 })
    })
    const { latitude, longitude } = position.coords
    pick({ label: 'Current location', latitude, longitude })
  })

  const find = () => run(async () => {
    const query = term.trim()
    const local = nearby.filter(place => place.label.toLowerCase().replaceAll(',', '')
      .startsWith(query.toLowerCase().replaceAll(',', '')))
    setMatches(local.length && query.length >= 4 ? local : await lookup(query))
  })

  return (
    <fieldset disabled={busy} className="mt-4 min-w-0">
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void find() }}>
        <input className="min-w-0 flex-1 rounded-xl border border-stone-300 px-3 py-3 text-base"
          aria-label="Area, college or landmark" autoComplete="off" placeholder="Area, college or landmark"
          value={term} maxLength={100} minLength={2} required
          onChange={e => { setTerm(e.target.value); setMatches(undefined) }} />
        <button className="rounded-xl bg-orange-700 px-4 text-sm font-bold text-white hover:bg-orange-800 disabled:opacity-50"
          disabled={busy || term.trim().length < 2}>Find</button>
      </form>
      {matches && <div aria-live="polite" className="mt-3 rounded-xl border border-stone-200">
        {!matches.length && <p className="p-3 text-sm">No matches. Try a nearby landmark along with the city name.</p>}
        {matches.map(place => (
          <button key={place.label} onClick={() => pick(place)}
            className="flex w-full items-center gap-3 border-b border-stone-100 p-3 text-left text-sm last:border-0 hover:bg-orange-50">
            <MapPin size={16} className="shrink-0 text-orange-700" />
            <span className="flex-1">{place.label}</span><ChevronRight size={16} />
          </button>
        ))}
      </div>}
      <p className="mt-2 text-xs leading-relaxed text-stone-500">
        Search public places only. Find may send your text to Photon. Map data ©{' '}
        <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {nearby.map(place => <button key={place.label} onClick={() => pick(place)}
          className="rounded-full border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-900 hover:bg-orange-100">
          {place.label.split(',')[0]}
        </button>)}
      </div>
      <button onClick={locate} className="mt-4 inline-flex items-center gap-2 py-1 text-sm font-bold text-orange-800 hover:underline">
        <LocateFixed size={17} /> Use current location
      </button>
      <p className="mt-1 text-xs text-stone-500">Restaurant searches share the selected location with Swiggy.</p>
    </fieldset>
  )
}
