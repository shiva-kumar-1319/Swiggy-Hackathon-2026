'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import { ArrowRight, ChevronRight, Sparkles, Timer } from 'lucide-react'
import { awaitingApproval } from '@/lib/swiggy/availability'
import { neighbours } from '@/lib/plan/matches'
import { count, money } from '@/components/pilotModel'
import { languages, copy, type Language } from '@/components/campusCopy'
import { PickupGuide } from '@/components/PickupGuide'
import { allowance, batchSize, clockIST } from '@/lib/plan/batch'
import { PlanPanel, localPlan, type PlanData } from '@/app/swiggy/DemoCheckout'
import { BookingSheet } from '@/components/BookingSheet'
import { CategoryTabs } from '@/components/CategoryTabs'
import { EmptyState } from '@/components/EmptyState'
import { LoadingSkeleton } from '@/components/LoadingSkeleton'
import { MealCard } from '@/components/MealCard'
import { SearchBar } from '@/components/SearchBar'
import {
  BLUR_DATA_URL,
  MEAL_CATEGORIES,
  ORDER_STATUS_META,
  UNSPLASH_MEALS,

} from '@/lib/constants'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { fetchTodayMeals } from '@/lib/meals'
import { withEffectiveStatus } from '@/lib/orderStatus'
import { fetchOrdersApi, subscribeToUserOrders } from '@/lib/ordersClient'
import type { Meal, MenuMeal } from '@/lib/types/meal'
import type { MealCategory } from '@/lib/constants'
import { useIsAuthenticated, useProfileComplete, useUserStore } from '@/stores/userStore'
import { cn } from '@/lib/utils'

const emptySubscribe = () => () => {}

function BatchClock({cutoff,now}:{cutoff:number;now:number}) {
  const [seconds,setSeconds] = useState(Math.ceil((cutoff-now)/1000))
  useEffect(()=>{
    const start=Date.now()
    const tick=()=>setSeconds(Math.max(0,Math.ceil((cutoff-now-(Date.now()-start))/1000)))
    const timer=setInterval(tick,1000)
    return ()=>clearInterval(timer)
  },[cutoff,now])
  return <>{seconds ? clockIST(cutoff)+' IST · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' left' : 'Updating next batch…'}</>
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function getFormattedDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function matchesSearch(meal: Meal, query: string): boolean {
  const term = query.trim().toLowerCase()
  if (!term) return true
  return [meal.name, meal.restaurant_name, meal.restaurant_location, meal.cuisine_type]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(term))
}

export default function TodayPage() {
  const router = useRouter()
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const isAuthenticated = useIsAuthenticated()
  const profileComplete = useProfileComplete()
  const user = useUserStore((state) => state.user)

  const [lang,setLang]=useState<Language>('en')
  const t=copy[lang]
  const [planned,setPlanned] = useState<number>()
  const [plan,setPlan] = useState<PlanData>()
  const [filter,setFilter] = useState('All prices')
  const [group,setGroup] = useState(1)
  const [calories,setCalories] = useState(false)
  const [protein,setProtein] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [category, setCategory] = useState<MealCategory['id']>('all')
  const [selectedMeal, setSelectedMeal] = useState<MenuMeal | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const { data: meals = DEMO_MENU_MEALS } = useSWR('today-meals', fetchTodayMeals, {
    fallbackData: DEMO_MENU_MEALS,
    refreshInterval: 60000,
  })

  const { data: orders, mutate: mutateOrders } = useSWR(
    user?.id ? `orders:${user.id}` : null,
    fetchOrdersApi,
    { refreshInterval: 15000 }
  )

  useEffect(() => {
    if (!mounted) return
    if (localPlan && !isAuthenticated) return
    if (!isAuthenticated) {
      router.replace('/login')
      return
    }
    if (!profileComplete) {
      router.replace('/onboarding')
    }
  }, [mounted, isAuthenticated, profileComplete, router])

  useEffect(() => {
    if (!mounted || !user?.id) return
    return subscribeToUserOrders(user.id, () => {
      void mutateOrders()
    })
  }, [mounted, user?.id, mutateOrders])

  const activeOrder = useMemo(() => {
    return (
      (orders ?? [])
        .map((order) => withEffectiveStatus(order))
        .find((order) => order.status !== 'picked_up') ?? null
    )
  }, [orders])

  const daily = plan?.wallet.active ? allowance(plan.wallet.available,plan.wallet.until,plan.now,planned).daily : 0
  const catalog = useMemo(() => {
    const sample = localPlan && meals.every(m=>m.id.startsWith('demo-'))
    return (sample ? DEMO_MENU_MEALS : meals).map(meal => {
      const k = plan?.campus.find(row=>row.id==='campus:'+meal.restaurant_id)
      const remaining = localPlan ? k?.active===0 ? 0 : k?.remaining ?? batchSize : undefined
      const price = Math.round(meal.price*(100-(k?.discount??0)))/100
      return { ...meal, price, remaining, original: meal }
    }).sort((a,b) => Number(a.remaining===0)-Number(b.remaining===0) || a.price-b.price || b.average_rating-a.average_rating)
  }, [meals,plan])
  const recommended = catalog.filter(m => {
    if (category!=='all' && m.dietary_pref!==category) return false
    if (calories && (!m.nutrition_info?.calories || m.nutrition_info.calories>500)) return false
    if (protein && Number(m.nutrition_info?.protein ?? 0)<20) return false
    if (filter==='Under ₹100' && m.price>=100) return false
    if (filter==='Daily budget' && plan?.wallet.active && Math.round(m.price*group*100)>Math.round(daily*100)) return false
    if (filter==='Campus combos' && m.price>119) return false
    if (group>1 && (m.remaining??0)<group) return false
    return matchesSearch(m,searchTerm)
  })
  const specials = recommended.filter(m=>m.price<=119 && m.remaining!==0).slice(0,6)
  const suggestions = neighbours(catalog, recommended.filter(m=>m.remaining!==0),
    plan?.orders.filter(o=>o.step===4).map(o=>o.meal) ?? [], Math.min(119,(plan?.wallet.available??0)/group))
  const rest = recommended.filter(m=>!specials.includes(m))
  const openBooking = (meal: Meal) => {
    setSelectedMeal(meal as MenuMeal)
    setSheetOpen(true)
  }

  if (!mounted) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <LoadingSkeleton variant="page" />
      </main>
    )
  }

  if ((!isAuthenticated && !localPlan) || (isAuthenticated && !profileComplete)) {
    return null
  }

  const greeting = getGreeting()
  const formattedDate = getFormattedDate()
  const firstName = user?.name?.split(' ')[0] || ''

  const activeStatusMeta = activeOrder ? ORDER_STATUS_META[activeOrder.status] : null

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 pt-4 sm:px-6">
      <section className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-text-secondary">{formattedDate}</p>
          <h1 className="mt-0.5 text-[22px] font-extrabold leading-tight tracking-tight text-text">
            {greeting}{firstName && ', '+firstName}
          </h1>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-text-secondary">
            {t.intro}
          </p>
        </div>
        {localPlan && <select aria-label="Language" className="rounded-xl border bg-white px-2 py-2 text-sm font-semibold" value={lang} onChange={e=>setLang(e.target.value as Language)}>
          {Object.entries(languages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
        </select>}
        {!localPlan && <Link
          href="/orders"
          className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-text shadow-sm transition-colors hover:border-swiggy/50 hover:text-swiggy-dark"
        >
          My Orders
          <ChevronRight size={14} aria-hidden="true" />
        </Link>}
      </section>

      {localPlan && <PlanPanel lang={lang} planned={planned} setPlanned={setPlanned} group={group} onPlan={setPlan} close={()=>setSheetOpen(false)} view={sheetOpen && selectedMeal ? {
        restaurant:selectedMeal.restaurant_name, kitchen:'campus:'+selectedMeal.restaurant_id,
        dish:{ name:selectedMeal.name,price:selectedMeal.price,imageUrl:selectedMeal.image_url,offer:'campus:'+selectedMeal.id }
      } : undefined} />}
      <div className="mt-4">
        <SearchBar placeholder={t.search} value={searchTerm} onChange={setSearchTerm} />
        {!awaitingApproval && <Link href="/swiggy" className="mt-3 flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-900">
          Compare nearby menus on Swiggy
          <ArrowRight size={16} aria-hidden="true" />
        </Link>}
      </div>

      {activeOrder && activeStatusMeta && (
        <Link
          href={`/order/${encodeURIComponent(activeOrder.id)}`}
          className="mt-3 flex items-center gap-3 rounded-xl border border-orange-100 bg-primary-soft px-3.5 py-3 transition-colors hover:bg-orange-100/70"
        >
          <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', activeStatusMeta.dotClass)} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-text">
              {activeOrder.id} · {activeStatusMeta.label}
            </p>
            <p className="truncate text-[12px] text-text-secondary">
              {activeOrder.mealName} · Pickup at {activeOrder.pickupLocation}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-swiggy-dark">
            Track
            <ArrowRight size={14} aria-hidden="true" />
          </span>
        </Link>
      )}

      <section className="relative mt-4 overflow-hidden rounded-2xl bg-gradient-to-r from-swiggy to-swiggy-dark p-4 text-white shadow-card">
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
              <Sparkles size={11} aria-hidden="true" />
              {t.pickup} · {localPlan ? "Demo" : "Today"}
            </span>
            <h2 className="mt-1.5 text-lg font-extrabold leading-tight">
              {specials.length ? t.from+' '+money(specials[0].price) : 'Find your next meal'}
            </h2>
            <p className="mt-1 text-[12px] font-medium text-white/90">
              {localPlan ? t.points.join(' / ') : 'Choose a pickup window at checkout'}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-bold text-swiggy-dark">
              <Timer size={12} aria-hidden="true" />
              {plan ? <BatchClock key={plan.cutoff} cutoff={plan.cutoff} now={plan.now}/> : 'Check availability at checkout'}
            </span>
          </div>
          <div className="relative h-[104px] w-[104px] shrink-0 overflow-hidden rounded-full border-4 border-white/25 shadow-lg sm:h-[120px] sm:w-[120px]">
            <Image
              src={UNSPLASH_MEALS.thali}
              alt="Fresh campus thali"
              fill
              placeholder="blur"
              blurDataURL={BLUR_DATA_URL}
              sizes="120px"
              className="object-cover"
            />
          </div>
        </div>
        <span className="absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
        <span className="absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/10" aria-hidden="true" />
      </section>

      {awaitingApproval && <p className="mt-2 text-xs text-stone-600">Campus demo · Swiggy live menus need an approved connection. No payment or real order.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {['All prices','Under ₹100','Campus combos',...(plan?.wallet.active?['Daily budget']:[])].map((f,i)=>
          <button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)} className="rounded-full border bg-white px-3 py-2 text-xs font-bold aria-pressed:bg-stone-900 aria-pressed:text-white">{t.filters[i]}{f==='Daily budget'?' · '+money(daily):''}</button>)}
        <button aria-pressed={protein} onClick={()=>setProtein(!protein)} className="rounded-full border bg-white px-3 py-2 text-xs font-bold aria-pressed:bg-stone-900 aria-pressed:text-white">{t.filters[4]}</button>
        <button aria-pressed={calories} onClick={()=>setCalories(!calories)} className="rounded-full border bg-white px-3 py-2 text-xs font-bold aria-pressed:bg-stone-900 aria-pressed:text-white">{t.filters[5]}</button>
        {localPlan && <label className="rounded-full border bg-white px-3 py-2 text-xs font-bold">{t.group} <select value={group} onChange={e=>setGroup(Number(e.target.value))}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>}
      </div>
      {localPlan && <p className="mt-2 text-xs text-stone-600">{t.sample}</p>}
      {localPlan && <PickupGuide lang={lang}/>}
      {suggestions.length>0 && <section className="mt-5 rounded-2xl bg-emerald-50 p-4 text-emerald-950">
        <h2 className="font-bold">Based on your pickups</h2>
        <p className="text-xs">Similar cuisine, price and protein within your credit. Check ingredients before ordering.</p>
        <div className="mt-2 flex flex-wrap gap-2">{suggestions.map(m=>
          <button key={m.id} className="rounded-xl bg-white p-3 text-left text-sm font-bold" onClick={()=>openBooking(m.original)}>{m.name} · {money(m.price)}</button>)}</div>
      </section>}
      <CategoryTabs categories={MEAL_CATEGORIES.map((c,i)=>({...c,label:t.diets[i]}))} active={category} onChange={setCategory} className="mt-4"/>
      {specials.length>0 && <section className="mt-6">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-text">{t.filters[2]}</h2>
            <p className="text-[12px] text-text-secondary">Lowest prices first · up to ₹119 per person</p>
          </div>
          <span className="rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-swiggy-dark">
            {count(specials.length,'dish','dishes')}
          </span>
        </div>

        <div className="scrollbar-hide -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {specials.map((meal, index) => (
            <div key={meal.id} className="w-[248px] shrink-0 snap-start sm:w-[272px]">
              <MealCard lang={lang} meal={meal} preload={index < 2} remaining={meal.remaining} onSelect={() => openBooking(meal.original)} />
            </div>
          ))}
        </div>
      </section>}

      {(rest.length>0 || recommended.length===0) && <section className="mt-7">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-text">{t.more}</h2>
            <p className="text-[12px] text-text-secondary">
              {searchTerm ? `Results for “${searchTerm.trim()}”` : 'Sorted by price per meal'}
            </p>
          </div>
          <span className="shrink-0 text-[12px] font-medium text-text-secondary">
            {count(rest.length,'item')}
          </span>
        </div>



        {recommended.length === 0 ? (
          <EmptyState
            title="No dishes found"
            description={filter==='Daily budget'?'Try fewer planned days or a smaller group, or view all prices.':'Try another dish, cuisine or restaurant at your campus.'}
            action={
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('')
                  setCategory('all'); setFilter('All prices'); setGroup(1); setProtein(false); setCalories(false)
                }}
                className="rounded-button bg-swiggy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-swiggy-dark"
              >
                {t.clear}
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {rest.map((meal) => (
              <MealCard lang={lang} key={meal.id} meal={meal} remaining={meal.remaining} onSelect={() => openBooking(meal.original)} />
            ))}
          </div>
        )}
      </section>}

      {!localPlan && <BookingSheet
        meal={selectedMeal}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />}
    </main>
  )
}
