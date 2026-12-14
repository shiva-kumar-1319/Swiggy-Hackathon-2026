'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronRight, MapPin, Search, Store, Utensils } from 'lucide-react'
import { awaitingApproval } from '@/lib/swiggy/availability'
import { hostedDemo } from '@/lib/plan/client'
import { supabase } from '@/lib/supabase'
import type { Addresses, Restaurants, Menu } from '@/lib/swiggy/food'
import type { Place } from '@/lib/swiggy/places'
import { LocationPicker, type LocationChoice } from './LocationPicker'
import { PlanPanel, type CheckoutView } from './DemoCheckout'
import { MealPhoto } from './MealPhoto'

const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-orange-700 px-5 py-3 text-sm font-bold text-white hover:bg-orange-800 disabled:opacity-50'
const secondary = 'text-sm font-bold text-orange-800 hover:underline disabled:opacity-50'
const panel = 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7'
type Restaurant = Restaurants['restaurants'][number]
const authErrors: Record<string, string> = {
  invalid: 'This link expired or was already used. Start a new connection here.',
  cancelled: 'Sign-in was cancelled. You can still browse campus meals.',
  failed: 'Swiggy could not finish sign-in. Please reconnect.',
}

async function request<T>(body: object): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const response = await fetch('/api/swiggy', {
    method: 'POST', cache: 'no-store', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  })
  const result = await response.json()
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status })
  return result
}

export default function SwiggyPage() {
  const [busy, setBusy] = useState(true)
  const [connected, setConnected] = useState(false)
  const [error, setError] = useState('')
  const [locations, setLocations] = useState<Addresses>()
  const [locationPage, setLocationPage] = useState(1)
  const [location, setLocation] = useState<LocationChoice>()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Restaurants>()
  const [selected, setSelected] = useState<Restaurant>()
  const [menu, setMenu] = useState<Menu>()
  const [dishQuery, setDishQuery] = useState('')
  const [menuPage, setMenuPage] = useState(1)
  const [checkout, setCheckout] = useState<CheckoutView>()

  useEffect(() => {
    if (awaitingApproval) return
    let active = true
    const auth = new URLSearchParams(window.location.search).get('auth')
    if (auth) window.history.replaceState(null, '', '/swiggy')
    request<{ connected: boolean }>({ action: 'status' }).then(status => {
      if (!active) return
      setConnected(status.connected)
      if (auth && !status.connected) setError(authErrors[auth] || 'Please connect again.')
    }).catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [])

  function clear() {
    setCheckout(undefined)
    setConnected(false)
    setLocations(undefined)
    setLocation(undefined)
    setQuery('')
    setResults(undefined)
    setSelected(undefined)
    setMenu(undefined)
  }

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await task() }
    catch (e) {
      if (e instanceof Error && 'status' in e && e.status === 401) clear()
      setError(e instanceof Error ? e.message : 'Unable to connect. Please retry.')
    } finally { setBusy(false) }
  }

  const connect = () => run(async () => {
    const { url } = await request<{ url: string }>({ action: 'connect' })
    window.location.assign(url)
  })
  const disconnect = () => run(async () => {
    await request({ action: 'disconnect' })
    clear()
  })
  const loadLocations = (page: number) => run(async () => {
    const data = await request<Addresses>({ action: 'addresses', page })
    setLocations(data)
    setLocationPage(page)
    chooseLocation()
  })
  function chooseLocation(choice?: LocationChoice) {
    setLocation(choice)
    setError('')
    setResults(undefined)
    setSelected(undefined)
    setMenu(undefined)
  }
  const search = (offset?: number) => run(async () => {
    if (!location) return
    const data = await request<Restaurants>({ action: 'search', query, ...location.target, offset })
    setResults(offset && results ? { ...data, restaurants: [...results.restaurants, ...data.restaurants] } : data)
  })
  const loadMenu = (restaurant: Restaurant, page: number, term = query) => run(async () => {
    if (!location) return
    const paging = 'addressId' in location.target ? { page } : {
      query: term.trim(), offset: page > 1 && menu?.mode === 'matches' ? menu.nextOffset : undefined,
    }
    const data = await request<Menu>({ action: 'menu', ...location.target, restaurantId: restaurant.id, ...paging })
    setSelected(restaurant)
    if (page === 1) setDishQuery(term.trim())
    if (page > 1 && menu?.mode === 'categories' && data.mode === 'categories') {
      setMenu({ ...data, groups: [...menu.groups, ...data.groups] })
    } else if (page > 1 && menu?.mode === 'matches' && data.mode === 'matches') {
      const items = [...menu.groups, ...data.groups].flatMap(g => g.items)
      setMenu({ ...data, groups: items.length ? [{ ...menu.groups[0] || data.groups[0], items }] : [] })
    } else {
      setMenu(data)
    }
    setMenuPage(page)
  })

  if (awaitingApproval) return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-4 py-8 text-stone-900">
      <h1 className="text-3xl font-extrabold">Campus meals</h1>
      <p className="text-sm leading-6 text-stone-600">Live Swiggy menus require approval for this domain. Explore sample meals with demo credit and a working QR pickup instead.</p>
      <Link className={primary} href="/today">Explore campus menu <ArrowRight size={16}/></Link>
      <PlanPanel examples/>
    </main>
  )
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 text-stone-900 sm:py-12">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <Link href="/subscribe" className="inline-flex items-center gap-2 text-sm font-semibold text-stone-600">
          <ArrowLeft size={16} /> Campus meals
        </Link>
        {connected && <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-900">Swiggy MCP · Read-only discovery</span>
            <span className="text-xs">Bookings and payments are simulated.</span>
          <button className="text-sm text-stone-600 hover:underline" disabled={busy} onClick={disconnect}>Disconnect</button>
        </div>}
      </div>
      <div className="mb-6">
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-orange-800">
          <Utensils size={16} /> MessMate / Swiggy Food
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Meals near your hostel</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Browse Swiggy menus. Reservations and QR pickup use demo credit. No real charge or order.
        </p>
      </div>
      <PlanPanel view={checkout} close={() => setCheckout(undefined)} />
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-900">{error}</p>}
      {busy && <p role="status" className="mb-4 text-sm text-stone-600">Checking with Swiggy…</p>}
      {!connected && !busy && (
        <section className={panel}>
          <div className="mb-4 inline-flex rounded-2xl bg-orange-100 p-3 text-orange-800"><Store size={28} /></div>
          <h2 className="text-xl font-bold">Connect your Swiggy account</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">Sign in on Swiggy, then search an area, use your location or choose a saved address. Your phone number and OTP stay on Swiggy.</p>
          <ul className="my-5 space-y-2 text-sm">
            {['Browse restaurants and menus only', 'No cart changes, payments or orders', 'Session lasts up to one hour'].map(line =>
              <li className="flex items-center gap-2" key={line}><Check size={16} className="text-green-700" />{line}</li>)}
          </ul>
          <div className="flex flex-wrap items-center gap-4">
            <button className={primary} onClick={connect}>Connect Swiggy <ArrowRight size={16} /></button>
            <Link className={secondary} href="/login?method=email">Use MessMate email login</Link>
          </div>
          <p className="mt-4 text-xs text-stone-500">Swiggy grants a general tool permission. MessMate only reads saved addresses, restaurant listings and menus.</p>
        </section>
      )}
      {connected && !selected && <>
        <section className={panel}>
          {!location ? <>
          <h2 className="flex items-center gap-2 font-bold"><MapPin size={18} /> Choose your location</h2>
          <LocationPicker busy={busy} choose={chooseLocation} run={run}
            lookup={async query => (await request<{ places: Place[] }>({ action: 'places', query })).places} />
          <div className="mt-5 border-t border-stone-200 pt-4">
          {!locations ? <>
            <button className={secondary} disabled={busy} onClick={() => loadLocations(1)}>Show saved addresses</button>
          </> : <>
            {locations.pagination.total === 0 && <p className="text-sm">No saved Swiggy addresses. Search for your area above or choose a shortcut.</p>}
            {locations.addresses.map(a => (
              <button key={a.id} disabled={busy} onClick={() => chooseLocation({ label: a.addressLine, target: { addressId: a.id } })}
                className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 p-3 text-left text-sm hover:border-orange-500">
                <span><b className="block">{a.addressTag || a.addressCategory || 'Saved address'}</b>{a.addressLine}</span>
                <ChevronRight size={18} className="shrink-0" />
              </button>
            ))}
            <div className="mt-3 flex gap-4">
              {locationPage > 1 && <button className={secondary} disabled={busy} onClick={() => loadLocations(locationPage - 1)}>Previous</button>}
              {locations.pagination.hasMore && <button className={secondary} disabled={busy} onClick={() => loadLocations(locationPage + 1)}>Next addresses</button>}
              <button className={secondary} disabled={busy} onClick={() => loadLocations(1)}>Refresh</button>
            </div>
          </>}
          </div>
          </> : <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-sm font-bold"><MapPin className="shrink-0" size={18} />{location.label}</h2>
            <button disabled={busy} className={secondary} onClick={() => chooseLocation()}>Change</button>
          </div>
          <form className="mt-5 flex gap-2" onSubmit={e => { e.preventDefault(); void search() }}>
            <input className="min-w-0 flex-1 rounded-xl border border-stone-300 p-3 text-sm" type="search" aria-label="Restaurant or cuisine"
              placeholder="Try thali or biryani" value={query} maxLength={100} disabled={busy} onChange={e => { setQuery(e.target.value); setResults(undefined) }} />
            <button className={primary} aria-label="Search" disabled={busy || !query.trim()}><Search size={18} /></button>
          </form>
          </>}
        </section>
        {results && <section className="mt-6 space-y-3">
          <h2 className="font-bold">Swiggy results for “{query}”</h2>
          {!results.restaurants.length && <p>No matching restaurants. Try another cuisine.</p>}
          {results.restaurants.map((r, i) => {
            const open = r.availabilityStatus === 'OPEN' && !!r.id
            return <button key={i} disabled={!open || busy} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-left enabled:hover:border-orange-400 disabled:opacity-65" onClick={() => loadMenu(r, 1)}>
              <MealPhoto name={r.name} url={r.imageUrl} />
              <span className="min-w-0 flex-1">
                <b>{r.name}</b>
                <span className="mt-1 block text-sm text-stone-600">{[r.areaName, r.cuisines.join(', '), r.costForTwo].filter(Boolean).join(' · ')}</span>
                <span className="mt-2 block text-xs font-semibold">{[r.avgRating && '★ ' + r.avgRating, r.distanceKm != null && r.distanceKm + ' km',
                  r.deliveryTimeRange || (r.deliveryTimeMinutes && r.deliveryTimeMinutes + ' min'), !open && (r.availabilityStatus === 'CLOSED' ? 'Closed' : 'Unavailable')].filter(Boolean).join(' · ')}</span>
              </span>
              {open && <ChevronRight size={20} className="shrink-0 text-orange-700" />}
            </button>
          })}
          {results.hasMore !== false && !!results.nextOffset && <button disabled={busy} className={secondary} onClick={() => search(results.nextOffset!)}>More restaurants</button>}
        </section>}
      </>}
      {connected && selected && menu && <section className={panel}>
        <button className={secondary} disabled={busy} onClick={() => { setSelected(undefined); setMenu(undefined); setError('') }}>← All restaurants</button>
        <h2 className="mt-3 text-2xl font-bold">{selected.name}</h2>
        {menu.mode === 'matches' && <>
          <p className="mt-2 text-sm text-stone-600">Search this restaurant by dish. For the full menu, choose a saved Swiggy address.</p>
          <form className="mt-4 flex gap-2" onSubmit={e => { e.preventDefault(); void loadMenu(selected, 1, dishQuery) }}>
            <input type="search" required aria-label="Dish at this restaurant" value={dishQuery} maxLength={100}
              placeholder="Try paneer tikka" disabled={busy} onChange={e => setDishQuery(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-stone-300 p-3 text-sm" />
            <button className={primary} aria-label="Find dishes" disabled={busy || !dishQuery.trim()}><Search size={18} /></button>
          </form>
        </>}
        <p className="mt-3 text-xs text-stone-600">Campus discounts are demo offers. No real order is sent to Swiggy.</p>
        {!menu.groups.length && <p className="mt-4">{menu.mode === 'matches'
          ? 'No matching dishes here. Try a different dish name.' : 'No dishes listed.'}</p>}
        {menu.groups.map((group, i) => <div className="mt-5" key={i}>
          <h3 className="font-bold text-orange-800">{group.title}</h3>
          {group.items.map((dish, index) => {
            const unavailable = dish.inStock != null && !dish.inStock
            const bookable = !!dish.offer && !!dish.price && !unavailable
            return <button key={dish.offer ?? dish.id ?? index}
              className="flex w-full items-center gap-3 border-b border-stone-100 py-4 text-left text-sm enabled:hover:bg-orange-50 disabled:opacity-70"
              disabled={busy || !bookable} onClick={() => setCheckout({ dish, restaurant: selected.name, kitchen:hostedDemo ? 'swiggy:'+selected.id : undefined })}>
              <MealPhoto name={dish.name} url={dish.imageUrl} />
              <span className="min-w-0 flex-1">
                {dish.isVeg != null && <small className={dish.isVeg ? 'text-green-800' : 'text-red-800'}>{dish.isVeg ? 'Veg' : 'Non-veg'}</small>}
                <b className="block">{dish.name}</b>
                <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  {dish.price != null && <b>₹{dish.price.toLocaleString('en-IN')}</b>}
                  {!!dish.discount && <small>{dish.discount}% off · Plan</small>}
                  {bookable ? <span className="rounded-lg bg-orange-700 px-3 py-2 text-xs font-bold text-white">Book this meal</span>
                    : <small>{dish.closed ? 'Closed for plan bookings' : unavailable ? 'Out of stock' : !dish.price ? 'Price unavailable' : 'Reopen the restaurant to book'}</small>}
                </span>
              </span>
            </button>
          })}
          {group.hasMoreItems && <p className="mt-2 text-xs text-stone-500">Showing a selection of dishes.</p>}
        </div>)}
        {menu.hasMore && <button className={secondary + ' mt-5'} disabled={busy}
          onClick={() => loadMenu(selected, menuPage + 1, menu.mode === 'matches' ? menu.query : query)}>
          {menu.mode === 'matches' ? 'More dishes' : 'More categories'}
        </button>}
      </section>}
    </main>
  )
}
