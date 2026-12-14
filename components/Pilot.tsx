'use client'

import { useState } from 'react'

const rupees = (n:number) => '₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const field = 'mt-1 w-full rounded-lg border border-stone-300 bg-white p-2 text-base'

export function Pilot() {
  const [price,setPrice] = useState(100)
  const [route,setRoute] = useState(320)
  const [orders,setOrders] = useState(40)
  const [missed,setMissed] = useState(0)
  const [quote,setQuote] = useState(80)
  const [responses,setResponses] = useState<number[][]>([])
  const paid = orders-missed
  const net = paid*price*0.1-route
  const kitchen = paid*price*0.9-orders*quote
  return <details className="rounded-2xl border border-stone-200 bg-white p-5">
    <summary className="cursor-pointer font-bold">Pilot tools · Route economics and student research</summary>
    <p className="my-3">Illustrative single-meal orders. Change the inputs to test a shared drop. Only pickups earn sales. Every prepared portion incurs cost.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {([
        ['Meal price (₹)',price,setPrice,1,500],
        ['Route cost (₹)',route,setRoute,0,5000],
        ['Meals prepared',orders,(n:number)=>{setOrders(n);setMissed(Math.min(n,missed))},1,40],
        ['No-shows',missed,setMissed,0,orders],
        ['Cost per portion (₹)',quote,setQuote,0,500],
      ] as const).map(([label,value,set,min,max])=><label key={label}>{label}
        <input type="range" className="block w-full accent-orange-700" min={min} max={max} value={value} onChange={e=>set(+e.target.value)}/>
        <b>{value}</b></label>)}
    </div>
    <div className="my-4 rounded-xl bg-orange-50 p-4" aria-live="polite">
      <b>{paid} pickups · {paid ? rupees(route/paid)+' each for delivery' : 'No successful deliveries'}</b>
      <p>Platform after route cost {rupees(net)} · Kitchen after preparation {rupees(kitchen)}</p>
      <p>Platform break-even at {Math.ceil(route*10/price)} pickups with a 10% fee. Excludes support, tax and overhead.</p>
    </div>
    <h3 className="font-bold">Would students switch?</h3>
    <p className="my-2">Ask consenting students about one comparable meal bought outside last week. Enter anonymous answers only. This session clears on reload. Export before leaving.</p>
    <form className="grid gap-3 sm:grid-cols-3" onSubmit={event=>{
      event.preventDefault()
      const form=event.currentTarget
      const values=new FormData(form)
      setResponses([...responses,['paid','limit','required'].map(k=>Number(values.get(k)))])
      form.reset()
    }}>
      <label>Last meal including fees (₹)<input className={field} name="paid" required type="number" min="1" max="5000"/></label>
      <label>Maximum for pickup (₹)<input className={field} name="limit" required type="number" min="0" max="5000"/></label>
      <label>Compulsory mess fee?<select required name="required" className={field} defaultValue=""><option value="" disabled>Select</option><option value="1">Yes</option><option value="0">No</option></select></label>
      <button className="rounded-xl bg-stone-900 p-3 font-bold text-white">Add response</button>
    </form>
    {responses.length>0 && <div className="mt-3 flex flex-wrap gap-4">
      <span>{responses.filter(([paid,limit])=>limit>=price && paid>price).length} of {responses.length} could save at {rupees(price)} within their stated limit. This measures intent only.</span>
      <button onClick={()=>setResponses(responses.slice(0,-1))}>Undo last entry</button>
      <a className="font-bold text-orange-800" download="campus-interviews.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(['previous_price,max_pickup_price,compulsory_fee',...responses.map(row=>row.join(','))].join('\n'))}>Export CSV</a>
    </div>}
  </details>
}
