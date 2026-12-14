'use client'

import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { demoRequest, hostedDemo } from '@/lib/plan/client'
import { allowance, batchSize, clockIST, pickupPoints, plans } from '@/lib/plan/batch'
import { Copy, Minus, Plus, Wallet, X } from 'lucide-react'
import type { Overview } from '@/lib/plan/store'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { supabase } from '@/lib/supabase'
import { QRDisplay } from '@/components/QRDisplay'
import { MealPhoto } from './MealPhoto'

export const localPlan = hostedDemo || /^http:\/\/localhost(:\d+)?$/.test(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000')
import { count, money } from '@/components/pilotModel'
import { copy, type Language } from '@/components/campusCopy'
const date = (n: number) => new Date(n).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
const cta = 'rounded-xl bg-orange-700 px-4 py-3 text-sm font-bold text-white hover:bg-orange-800 disabled:opacity-50'
const link = 'text-sm font-bold text-orange-800 hover:underline disabled:opacity-50'
const chip = 'rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold hover:bg-orange-50 disabled:opacity-40'
export type PlanData = Overview & { now:number; cutoff:number; id?: string; guest: boolean; campus: {id:string; active:number; remaining:number; discount:number}[] }
type Data = PlanData
export type CheckoutView = { dish: { name:string; price?: number | null; offer?: string; imageUrl?: string | null }; restaurant:string; kitchen?:string }

async function update(body: object): Promise<Data> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const response = await demoRequest('/api/swiggy/plan',body,token ? { Authorization:'Bearer '+token } : {})
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

type Props = { lang?:Language; planned?:number; setPlanned?:(n:number|undefined)=>void; group?:number; onPlan?:(data:Data)=>void; view?: CheckoutView; close?: () => void; history?: boolean; examples?: boolean }
export function PlanPanel(props: Props) {
  const [owner,setOwner] = useState<string>()
  useEffect(()=>{
    if (!localPlan) return
    const { data } = supabase.auth.onAuthStateChange((_,session)=>setOwner(session?.user.id ?? 'guest'))
    return ()=>data.subscription.unsubscribe()
  },[])
  if (!localPlan || !owner) return null
  return <StudentPlan key={owner} owner={owner} {...props}/>
}

function StudentPlan({ owner, lang='en', planned, setPlanned, group=1, onPlan, view: supplied, close, history = false, examples = false }: Props & {owner:string}) {
  const t=copy[lang]
  const [example,setExample] = useState<CheckoutView>()
  const view = supplied ?? example
  const [mode,setMode] = useState<'fund'|'orders'|'track'>()
  const [active,setActive] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [previous,setPrevious] = useState('')
  const [customQuantity,setQuantity] = useState<number>()
  const quantity = customQuantity ?? group
  const [pickup,setPickup] = useState('Campus gate')
  const [copied,setCopied] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const pending = useRef<{ body:string; key:string } | null>(null)
  const { data, error: loadError, mutate } = useSWR<Data>(['/api/swiggy/plan',owner], () => update({ action:'state' }), {
    refreshInterval: d => d?.orders.some(o => o.step < 4) ? 2000 : 30000,
    keepPreviousData:false, revalidateOnFocus:true, refreshWhenHidden: true, dedupingInterval: 900, shouldRetryOnError:false,
  })
  useEffect(() => { if (data) onPlan?.(data) }, [data, onPlan])
  useEffect(()=>{
    if (!data?.cutoff) return
    const timer=setTimeout(()=>void mutate(),Math.max(250,data.cutoff-data.now+100))
    return ()=>clearTimeout(timer)
  },[data,mutate])
  const open = Boolean((view || mode) && data)
  useEffect(() => {
    const el = dialog.current
    if (open && el && !el.open) el.showModal()
    return () => el?.close()
  }, [open])
  if (!localPlan) return null
  if (!data) return <div className="my-3 text-sm">{loadError ? <button className={link} onClick={()=>void mutate()}>Plan unavailable · Retry</button> : 'Loading monthly plan…'}</div>
  const { wallet:w, orders } = data
  const order = orders.find(o=>o.id===active)
  const kitchen = data.campus?.find(k=>k.id===view?.kitchen)
  const campus = view?.dish.offer?.startsWith('campus:')
  const left = campus ? kitchen?.remaining ?? batchSize : 4
  const limit = Math.min(4, left)
  const { days, daily } = allowance(w.available,w.until,data.now,planned)
  const unit = Math.round((view?.dish.price ?? 0) * (100-(kitchen?.discount ?? 0))) / 100
  const total = Math.round(unit*quantity*100)/100
  const short = Math.round((total-w.available)*100)/100
  const countAt = (price:number) => Math.floor(Math.round(w.available*100)/Math.round(price*100))
  const current = orders.filter(o=>o.step<4)
  function dismiss() {
    setMode(undefined); setActive(''); setError(''); setPrevious(''); setQuantity(undefined); setPickup('Campus gate'); setCopied(false)
    setExample(undefined)
    close?.()
  }
  async function send(body: { action:string; [key:string]:unknown }) {
    if (busy) return
    setBusy(true); setError('')
    const signature = JSON.stringify(body)
    if (pending.current?.body !== signature) pending.current = { body:signature, key:crypto.randomUUID() }
    try {
      const payload = body.action === 'cancel' ? body : { ...body, attempt: pending.current.key }
      const result = await mutate(update(payload), { revalidate:false, throwOnError:true })
      pending.current = null
      if (result?.id) { setActive(result.id); setMode('track') }
      else if (mode === 'fund') dismiss()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh your balance before retrying.')
      void mutate()
    } finally { setBusy(false) }
  }
  const funding = <div className="space-y-3 rounded-xl bg-orange-50 p-4">
    <p className="font-bold">{w.active ? 'Top up your plan' : w.until ? 'Renew for 30 days' : t.plan}</p>
    <p className="text-xs leading-5">{w.active ? 'A top-up adds credit without changing the expiry date.' : 'Unused credit carries over when you renew. No automatic renewal.'} Demo credit only. No real payment.</p>
    {!w.active && <p className="text-xs">Try ₹499 for occasional meals. That covers 5 meals at ₹99. Your hostel fee stays separate.</p>}
    <div className="flex flex-wrap gap-2">{(w.active ? [250,500,1000] : plans).map(n=>
      <button key={n} className={chip} disabled={busy} onClick={()=>send({action:w.active?'topup':'subscribe',amount:n})}>
        {w.active ? '+ ' : ''}{money(n)}{!w.active && n===499 && ' trial'}
      </button>)}</div>
  </div>
  const list = orders.length ? orders.map(o=><button key={o.id} className="flex w-full items-center justify-between gap-3 border-b border-stone-100 py-3 text-left" onClick={()=>{setActive(o.id);setMode('track');setError('')}}>
    <span><b className="block">{o.quantity} × {o.meal}</b><small>{o.restaurant} · {date(o.createdAt)}</small></span>
    <span className="shrink-0 text-right"><b>{money(o.total)}</b><small className="block text-orange-800">{t.status[o.step]} ›</small></span>
  </button>) : <p>No bookings yet.</p>
  return <>
    <section className="my-4 rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-white p-4 text-sm text-stone-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="flex items-center gap-2 font-bold"><Wallet size={17} /> Monthly plan · Demo</p>
          <p className="my-1 text-xl font-extrabold">{w.active ? money(w.available)+' '+t.available : w.until ? 'Plan expired' : t.pay}</p>
          <p className="text-xs text-stone-600">{w.until ? money(w.balance)+' balance · '+money(w.held)+' reserved'+(w.active ? ' · Until '+date(w.until) : ' · Renew to use your credit') : 'Reserve now. Your balance changes when staff scan your QR.'}</p>
          {hostedDemo && <p className="mt-1 text-xs text-stone-600">Demo saved in this browser. Use the same browser for pickup and reports.</p>}
          {data.guest && !hostedDemo && <p className="mt-1 text-xs text-stone-600">Guest plan saved in this browser, separate from a signed-in account.</p>}
          {w.active && w.available < 100 && <p className="mt-1 font-semibold text-red-800">Low balance · Top up or release a reservation.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className={cta} onClick={()=>setMode('fund')}>{w.active ? t.top : w.until ? 'Renew plan' : t.plans}</button>
          {!history && <button className={link} onClick={()=>setMode('orders')}>{t.orders} ({orders.length})</button>}
        </div>
      </div>
      {w.active && days>0 && <div className="mt-3 border-t border-orange-200 pt-3 text-sm">
        <b>{money(daily)} {t.perDay}</b> · {count(days,'day')} left · {count(countAt(99),'meal')} at ₹99
        {setPlanned && <label className="mt-2 flex flex-wrap items-center gap-2 text-xs">{t.days}
          <select className="rounded-lg border bg-white p-2" value={planned ? Math.min(planned,days) : ''} onChange={e=>setPlanned(Number(e.target.value)||undefined)}>
            <option value="">{t.allDays}</option>
            {Array.from({length:days},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
          </select>
        </label>}
        <p className="mt-1 text-xs text-stone-600">Based on available credit. Adjust planned days as your schedule changes.</p>
      </div>}
      {history ? <div className="mt-4">{list}</div> : current.length>0 && <button className={link+' mt-3'} onClick={()=>{setActive(current[0].id);setMode('track')}}>{t.track} · {t.status[current[0].step]} →</button>}
    </section>
    {examples && <section className="mb-6 space-y-2">
      <h2 className="text-lg font-bold">Try a campus meal</h2>
      <p className="text-sm text-stone-600">Lowest-priced examples from the demo menu. Each estimate assumes you keep ordering the same meal.</p>
      {DEMO_MENU_MEALS.map(meal=>{
        const kitchen = 'campus:'+meal.restaurant_id
        const terms = data.campus?.find(k=>k.id===kitchen)
        const price = Math.round(meal.price*(100-(terms?.discount??0)))/100
        return {meal, kitchen, price, closed:terms?.active===0}
      }).sort((a,b)=>Number(a.closed)-Number(b.closed)||a.price-b.price).slice(0,3).map(({meal,kitchen,price,closed})=>
        <button className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3 text-left text-sm hover:border-orange-400 disabled:opacity-60"
          key={meal.id} disabled={closed} onClick={()=>setExample({kitchen,restaurant:meal.restaurant_name,dish:{
            name:meal.name,price:meal.price,imageUrl:meal.image_url,offer:'campus:'+meal.id
          }})}>
          <MealPhoto name={meal.name} url={meal.image_url ?? undefined}/>
          <span className="flex-1"><b className="block">{meal.name}</b>{meal.restaurant_name}
            {w.active && !closed && <small className="block text-stone-600">{count(countAt(price),'meal')} within balance</small>}</span>
          <span className="text-right font-bold">{money(price)}<span className="block text-orange-800">{closed?'Closed':'Book →'}</span></span>
        </button>)}
    </section>}
    {open && <dialog ref={dialog} aria-label="Monthly plan" onCancel={e=>{e.preventDefault();if(!busy)dismiss()}}
      className="m-auto max-h-[90dvh] w-[94%] max-w-md space-y-4 overflow-auto rounded-3xl bg-white p-5 text-sm text-stone-900 shadow-xl backdrop:bg-black/50">
      <header className="flex items-center justify-between"><h2 className="text-xl font-extrabold">{mode==='track'?t.track:mode==='orders'?t.orders:mode==='fund'?'Monthly plan':t.review}</h2>
        <button className={chip} disabled={busy} aria-label={t.close} onClick={dismiss}><X size={17}/></button></header>
      {loadError && <p role="alert">Unable to refresh. Check your connection.</p>}
      {mode==='orders' ? list : mode==='track' && order ? <>
        <p className="text-xs text-stone-600">{order.id} · {order.pickup}</p>
        <p><b>{order.quantity} × {order.meal}</b><br/>{order.restaurant}</p>
        <p className="rounded-xl bg-emerald-50 p-3 font-bold text-emerald-900" role="status">{t.status[order.step]} · {money(order.total)} {order.step===4?'deducted':order.step>4?'released':'reserved'}</p>
        {order.step < 3 && <p>Demo tracking takes 15 seconds. Your pickup QR will appear here.</p>}
        {order.pickupToken && <>
          <QRDisplay mode="order" orderId={order.id} pickupToken={order.pickupToken} pickupLocation={order.pickup}/>
          {hostedDemo && <p>For a demo scan, open the <a target="_blank" rel="noreferrer" className={link} href="/admin">demo dashboard</a> first, then paste the code into the partner scanner in this browser.</p>}
          <details><summary className="cursor-pointer font-semibold">Show demo code for manual entry</summary>
            <input aria-label="Demo pickup code" className="mt-2 w-full rounded-lg border p-2" readOnly value={order.pickupToken} onFocus={e=>e.target.select()} />
          </details>
          <p>Show this code to delivery staff to collect your meal and deduct {money(order.total)} once.</p>
          <div className="flex flex-wrap justify-between gap-2">
            <button className={link} onClick={async()=>{try {await navigator.clipboard.writeText(order.pickupToken!);setCopied(true)} catch {setError('Use the QR code above.')}}}><Copy className="inline" size={14}/> {copied?'Copied':'Copy pickup code'}</button>
            <a className={link} target="_blank" rel="noreferrer" href="/partner/delivery">Open partner scanner ↗</a>
          </div>
        </>}
        {order.step<4 && <><p>Held until {date(order.expires)}. Cancellation or expiry releases the full amount. Once cooking starts, the kitchen still counts those portions.</p>
          <button className={chip} disabled={busy} onClick={()=>send({action:'cancel',id:order.id})}>{t.cancel}</button></>}
        {order.step===4 && <p>Pickup confirmed. This QR can’t be used again.</p>}
        <p className="font-bold">{money(w.available)} {t.available}</p>
      </> : mode==='fund' ? funding : view && <>
        <div className="flex items-center gap-3"><MealPhoto name={view.dish.name} url={view.dish.imageUrl ?? undefined}/>
          <div><b>{view.dish.name}</b><p>{view.restaurant}</p><p>{money(unit)} each</p></div></div>
        {!!kitchen?.discount && <p className="font-semibold text-emerald-800">{kitchen.discount}% campus discount applied</p>}
        {campus && <p className="rounded-xl bg-orange-50 p-3">Book by {clockIST(data.cutoff)} IST · {count(left,'portion')} left in this kitchen batch. Demo pickup unlocks in 15 seconds.</p>}
        <div className="flex items-center justify-between">{t.group} · 1× <div className="flex items-center gap-3">
          <button className={chip} aria-label="Decrease quantity" disabled={busy||quantity===1} onClick={()=>setQuantity(quantity-1)}><Minus size={16}/></button>{quantity}
          <button className={chip} aria-label="Increase quantity" disabled={busy||quantity>=limit} onClick={()=>setQuantity(quantity+1)}><Plus size={16}/></button>
        </div></div>
        <label className="flex items-center justify-between">{t.point}<select className={chip} value={pickup} disabled={busy} onChange={e=>setPickup(e.target.value)}>{pickupPoints.map((point,i)=><option value={point} key={point}>{t.points[i]}</option>)}</select></label>
        <div className="space-y-1 border-t border-stone-200 pt-3">
          <p className="flex justify-between font-bold">{t.total} <span>{money(total)}</span></p>
          {w.active && <p>{money(w.available)} available · {short>0 ? money(short)+' short' : money(Math.max(0,-short))+' left after booking'}</p>}
          {w.active && unit>0 && <p className="text-xs font-semibold text-orange-800">At this price, your available balance covers {count(countAt(unit),'meal')}.</p>}
          {campus && <details className="rounded-xl border border-stone-200 p-3">
            <summary className="cursor-pointer font-semibold">Compare with your usual outside meal</summary>
            <label className="mt-2 block text-xs">Previous price per person, including fees (₹)
              <input className="mt-1 w-full rounded-lg border p-2 text-base" type="number" inputMode="decimal" min={0} max={5000} step="0.01" value={previous} onChange={e=>setPrevious(e.target.value)}/>
            </label>
            {previous!=='' && Number(previous)>=0 && Number(previous)<=5000 && <p className="mt-2 font-bold" aria-live="polite">
              {money(Math.abs(Number(previous)*quantity-total))} {Number(previous)>=unit?'less':'more'} for {count(quantity,'person','people')} compared with buying outside.
            </p>}
            <p className="text-xs">If you would have eaten a prepaid mess meal, this adds {money(total)}. Your mess fee stays the same.</p>
          </details>}
          {quantity>1 && <p className="text-xs">One QR for {quantity} people. Collect all meals together.</p>}
          <p className="text-xs leading-5 text-stone-600">{t.hold}</p>
        </div>
        {quantity>limit ? <p role="alert">{left ? 'Reduce your group size.' : 'Batch full. Try the next window.'}</p> : kitchen?.active===0 ? <p>This kitchen is closed for new bookings.</p> : !w.active || short>0 ? funding :
          <button className={cta+' w-full'} disabled={busy} onClick={()=>send({action:'book',cutoff:campus?data.cutoff:undefined,offer:view.dish.offer,restaurant:view.restaurant,quantity,pickup,expected:unit})}>{t.reserve} · {money(total)}</button>}
      </>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">{error}</p>}
    </dialog>}
  </>
}
