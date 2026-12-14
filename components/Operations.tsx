'use client'

import { Pilot } from './Pilot'
import { batchSize } from '@/lib/plan/batch'
import { demoRequest, hostedDemo } from '@/lib/plan/client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, RefreshCw, Store } from 'lucide-react'
import type { Report } from '@/lib/plan/report'

const box = 'rounded-2xl border border-stone-200 bg-white p-5 shadow-sm'
const input = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm text-stone-900'
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-orange-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-800 disabled:opacity-50'
const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold text-stone-800 hover:bg-orange-50 disabled:opacity-50'
const label = 'text-xs font-bold uppercase tracking-wider text-stone-500'
const money = (n: number) => n.toLocaleString('en-IN',{ style:'currency', currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2 })
const displayDate = (s:string) => new Date(s).toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'UTC'})
const nowIST = () => new Date(Date.now()+19800000).toISOString().slice(0,10)
type Action = {action:string; [k:string]:unknown}

export default function Operations({ admin }:{admin:boolean}) {
  const [data,setData] = useState<Report>()
  const [busy,setBusy] = useState(true)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [key,setKey] = useState('')
  const [selected,setSelected] = useState('')
  const serial = useRef(0)
  const run = useCallback(async (body:Action) => {
    const seq = ++serial.current
    setBusy(true); setError(''); setMessage(''); setKey('')
    try {
      const res = await demoRequest('/api/operations',body)
      const json = await res.json()
      if (seq !== serial.current) return
      if (!res.ok) {
        if (res.status===401) {
          setData(undefined)
          if (body.action==='report') return
        }
        throw new Error(json.error)
      }
      if (body.action==='logout') {setData(undefined);setSelected('');return}
      if (json.report.admin !== admin) {setData(undefined);return}
      setData(json.report)
      if (json.issued) setKey(body.role+' · '+json.issued)
      if (['expenses','discount','status'].includes(body.action)) setMessage('Saved')
    } catch(e) { if (seq===serial.current) setError(e instanceof Error ? e.message : 'Could not load report.') }
    finally { if (seq===serial.current) setBusy(false) }
  },[admin])
  useEffect(()=>{
    const timer = setTimeout(()=>void run({action:'report'}),0)
    return ()=>clearTimeout(timer)
  },[run])
  if (!data) return <main className="mx-auto w-full max-w-md px-5 py-16">
    <form className={box+' space-y-5 sm:p-8'} onSubmit={e=>{
      e.preventDefault()
      const fields = Object.fromEntries(new FormData(e.currentTarget))
      void run({action:admin?(hostedDemo?'preview':'login'):'partner', ...fields})
    }}>
      <div className="inline-flex rounded-2xl bg-orange-100 p-3 text-orange-800"><Store/></div>
      <div><p className={label}>MessMate · {hostedDemo?'Browser demo':'Local demo'}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{admin?'Admin sign in':'Restaurant sales'}</h1></div>
      {admin && hostedDemo ? <p>Explore sales and issue scanner keys for this browser’s sample orders. No other users’ records are accessible.</p> : admin ? <>
        <label className="block">Username<input className={input+' mt-1'} name="name" autoComplete="username" required /></label>
        <label className="block">Password<input className={input+' mt-1'} name="password" autoComplete="current-password" type="password" required /></label>
      </> : <label className="block">Manager key<input className={input+' mt-1'} name="key" autoComplete="off" type="password" required />
        <small>Use the manager key issued by the admin for your kitchen.</small></label>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button disabled={busy} className={button+' w-full'}>{busy?'Checking access…':admin&&hostedDemo?'Open demo dashboard':'Sign in'}</button>
      <Link className="block text-center text-sm font-bold text-orange-800" href={admin?'/partner/sales':'/admin'}>{admin?'Restaurant sign in':'Admin sign in'} →</Link>
    </form>
  </main>
  const d = data
  const k = d.rows.find(r=>r.id===selected) ?? d.rows[0]
  const refresh = (body:Action={action:'report'})=>run({date:d.date,period:d.period,kitchen:k?.id,...body})
  const max = Math.max(1,...d.trend.map(t=>t.sales))
  const estimates = d.missing || !d.logged ? 'Pending costs' : money(d.profit)
  const metrics = [
    ['Meal sales',money(d.sales),d.meals+' meals collected'],
    ['Orders',d.booked,d.open+' open · '+d.cancelled+' cancelled · '+d.expired+' expired'],
    ['Kitchen profit / loss',estimates,d.missing ? d.missing+' kitchen-days missing costs' : 'Estimate after fees and recorded costs'],
    ['Food waste',d.logged ? (d.waste/1000).toLocaleString('en-IN')+' kg' : 'No entries',money(d.loss)+' recorded loss'],
    ...(admin ? [
      ['Plan funds added',money(d.funded!),d.activePlans+' active plans now'],
      ['Unused credit',money(d.outstanding!),'Current student balances, including holds'],
      ['Platform fees',money(d.fees),'Modelled at 10% of meal sales'],
      ['Platform contribution',money(d.contribution),'Fees less ₹8 per pickup, before overhead'],
    ] : [['Kitchen payout',money(d.sales-d.fees),money(d.fees)+' platform fees']])
  ]
  return <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-7 text-sm text-stone-900 sm:px-7">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className={label}>MessMate / {admin?'Admin':'Partner'} · {hostedDemo?'Browser demo':'Local demo'}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">{admin?'Sales & operations':k?.name}</h1></div>
      <div className="flex gap-2"><Link className={secondary} href="/partner/delivery">Scan pickup <ArrowUpRight size={15}/></Link>
        <button className={secondary} disabled={busy} onClick={()=>run({action:'logout'})}>Sign out</button></div>
    </header>
    <section className="flex flex-wrap items-center justify-between gap-3">
      <div><b className="text-lg">{displayDate(d.first)} – {displayDate(d.last)} {d.last.slice(0,4)}</b>
        <p className="text-xs text-stone-600">{d.pickups} pickups · Sales on scan date · Orders on booking date · IST</p></div>
      <div className="flex flex-wrap items-center gap-2">
        {['week','month'].map(period=><button key={period} disabled={busy} onClick={()=>refresh({action:'report',period})} className={period===d.period?button:secondary}>{period==='week'?'Weekly':'Monthly'}</button>)}
        <input aria-label="Report date" className={input+' max-w-40'} type="date" min="2000-01-01" max={nowIST()} value={d.date} disabled={busy}
          onChange={e=>{if(e.target.value)void refresh({action:'report',date:e.target.value})}}/>
        <button className={secondary} aria-label="Refresh sales" disabled={busy} onClick={()=>refresh()}><RefreshCw size={16}/></button>
      </div>
    </section>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map(([title,value,note],i)=>
      <div key={title} className={i===0?'rounded-2xl bg-stone-900 p-5 text-white':box}>
        <p className="text-xs font-semibold opacity-80">{title}</p><p className="my-1 break-words text-xl font-extrabold tracking-tight sm:text-2xl">{value}</p>
        <p className="text-xs opacity-75">{note}</p>
      </div>)}</section>
    {admin && <Pilot/>}
    <section className={box}>
      <h2 className="text-lg font-bold">Daily meal sales</h2>
      {d.pickups===0 ? <p className="mt-3 rounded-xl bg-stone-50 p-4">No pickups in this period. Reservations and plan deposits are excluded from sales.</p> :
        <div className="mt-4 flex h-36 gap-1">{d.trend.map(t=><div key={t.day} className="group relative flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
          <div tabIndex={0} className="w-full max-w-12 rounded-t-md bg-orange-600 hover:bg-orange-800" style={{height:Math.max(2,110*t.sales/max),opacity:t.sales?1:0.12}} aria-label={t.day+' '+money(t.sales)}/>
          <small className="text-[9px] sm:text-xs">{+t.day.slice(8)}</small>
          <span className="pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-stone-900 p-2 text-xs text-white group-focus-within:block group-hover:block">{displayDate(t.day)} · {money(t.sales)}</span>
        </div>)}</div>}
    </section>
    {admin && <section className={box}>
      <h2 className="text-lg font-bold">Restaurants · {d.rows.filter(r=>r.active).length} active / {d.rows.length} listed</h2>
      <p className="my-2 text-xs text-stone-600">Campus examples and viewed Swiggy menus. Status controls demo reservations only. Select a kitchen to manage it.</p>
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left">
        <thead><tr>{['Kitchen','Status','Pickups','Sales','Payout','Profit / loss','Waste'].map(h=><th className="p-2 text-xs text-stone-600" key={h}>{h}</th>)}</tr></thead>
        <tbody>{d.rows.map(r=><tr key={r.id} className={r.id===k?.id?'bg-orange-50':'border-t border-stone-100'}>
          <td className="p-2"><button className="font-bold text-orange-800 hover:underline" disabled={busy} onClick={()=>{setSelected(r.id);setKey('');setMessage('')}}>{r.name} →</button></td>
          <td className={r.active?'text-emerald-800':'text-red-800'}>{r.active?'Active':'Closed'}</td>
          {[r.count,money(r.sales),money(r.payout),r.logged&&!r.missing?money(r.profit):'—',r.logged?r.waste+' g':'—'].map((v,i)=><td className="p-2" key={i}>{v}</td>)}
        </tr>)}</tbody>
      </table></div>
    </section>}
    {k && <section className={box+' space-y-4'} key={k.id+d.date+JSON.stringify(k.entry)+k.discount}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">{k.name} · {k.active?'Active':'Closed'}</h2>
        {k.id.startsWith('campus:') && <p className="my-2">Current batch · {k.remaining} of {batchSize} portions left at last refresh</p>}
        <p className="my-2 text-stone-600">{k.atRisk} portions at risk from late cancellations or expired holds in this period. Record actual unsold food below. Students receive their full hold back.</p>
        <button className={secondary} disabled={busy} onClick={()=>refresh({action:'status',active:!k.active})}>{k.active?'Close for new orders':'Reopen kitchen'}</button>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void refresh({action:'discount',percent:Number(new FormData(e.currentTarget).get('percent'))})}}>
        <label>Campus discount (%)<input className={input+' mt-1 block max-w-32'} type="number" name="percent" required min="0" max="90" defaultValue={k.discount}/></label>
        <button className={secondary} disabled={busy}>Update discount</button>
        <small>New bookings only. Existing reservations keep their price.</small>
      </form>
      <h3 className="border-t border-stone-200 pt-4 font-bold">Costs & waste · {d.date}</h3>
      <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e=>{
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        void refresh({action:'expenses',cost:Number(form.get('cost')),grams:Number(form.get('grams')),wasteCost:Number(form.get('wasteCost'))})
      }}>
        {([['cost','Costs excluding waste (₹)'],['grams','Food discarded (g)'],['wasteCost','Waste loss (₹)']] as const).map(([field,title])=>
          <label key={field}>{title}<input className={input+' mt-1'} name={field} type="number" required min="0" max="10000000" step={field==='grams'?1:0.01} defaultValue={k.entry?.[field]} /></label>)}
        <button className={button} disabled={busy}>{k.entry?'Update daily totals':'Save daily totals'}</button>
      </form>
      <p className="text-xs leading-5 text-stone-600">Select the report date above to edit a day. Each save replaces that day’s totals. Estimated kitchen profit equals sales less a 10% demo fee, costs and waste loss. Record waste separately from cancellations. Platform rates are illustrative.</p>
      {message && <p role="status" className="font-bold text-emerald-800">{message}</p>}
      {admin && <div className="space-y-3 border-t border-stone-200 pt-4">
        <h3 className="font-bold">Staff access</h3>
        <p className="text-xs">Generating a new key revokes the previous key for that role. Managers use <Link className="underline" href="/partner/sales">Restaurant sales</Link>. Delivery keys work only at <Link className="underline" href="/partner/delivery">Scan pickup</Link>. {hostedDemo && 'Use the same browser profile for all demo roles.'}</p>
        <div className="flex flex-wrap gap-2">{['manager','delivery'].map(role=><button className={secondary} disabled={busy} key={role} onClick={()=>refresh({action:'access',role})}>Generate {role} key</button>)}</div>
        {key && <p className="break-all rounded-xl bg-amber-50 p-3">{key.split(' · ')[0]} key · Copy now, shown once<br/><code>{key.split(' · ')[1]}</code></p>}
      </div>}
    </section>}
    <section className={box}>
      <h2 className="text-lg font-bold">Recent orders</h2>
      {!d.recent.length && <p className="mt-2 text-stone-600">No orders for these dates.</p>}
      {d.recent.map(o=><div key={o.id} className="flex justify-between gap-4 border-b border-stone-100 py-3">
        <div><b>{o.quantity} × {o.meal}</b><p className="text-xs text-stone-600">{o.restaurant} · {o.id} · {new Date(o.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</p></div>
        <div className="text-right"><b>{money(o.total)}</b><p className="text-xs">{o.status}</p></div>
      </div>)}
    </section>
  </main>
}
