'use client'

import { useState } from 'react'

import { count, header, money as rupees, parseSurvey, results, routeModel, type ResponseRow } from './pilotModel'
import { batchSize } from '@/lib/plan/batch'
const field = 'mt-1 w-full rounded-lg border border-stone-300 bg-white p-2 text-base'

export function Pilot() {
  const [price,setPrice] = useState(100)
  const [route,setRoute] = useState(320)
  const [orders,setOrders] = useState(40)
  const [missed,setMissed] = useState(0)
  const [quote,setQuote] = useState(80)
  const [responses,setResponses] = useState<ResponseRow[]>([])
  const [error,setError] = useState('')
  const {paid,net,kitchen,minimum,floor,aboveCap,viable}=routeModel(price,route,orders,missed,quote)
  const summary=results(responses,price)
  return <details className="rounded-2xl border border-stone-200 bg-white p-5">
    <summary className="cursor-pointer font-bold">Pilot tools · Route economics and student research</summary>
    <p className="my-3">Illustrative single-meal orders. Change the inputs to test a shared drop. Only pickups earn sales. Every prepared portion incurs cost.</p>
    <div className="mb-4 flex flex-wrap gap-2">{[69,79,89,99,100,119].map(n=>
      <button className="rounded-full border px-3 py-2 aria-pressed:bg-stone-900 aria-pressed:text-white" key={n} aria-pressed={price===n} onClick={()=>setPrice(n)}>{rupees(n)}</button>)}</div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {([
        ['Meal price (₹)',price,setPrice,1,500],
        ['Route cost (₹)',route,setRoute,0,5000],
        ['Meals prepared',orders,(n:number)=>{setOrders(n);setMissed(Math.min(n,missed))},1,batchSize],
        ['No-shows',missed,setMissed,0,orders],
        ['Cost per portion (₹)',quote,setQuote,0,500],
      ] as const).map(([label,value,set,min,max])=><label key={label}>{label}
        <input type="range" className="block w-full accent-orange-700" min={min} max={max} value={value} onChange={e=>set(+e.target.value)}/>
        <b>{value}</b></label>)}
    </div>
    <div className="my-4 rounded-xl bg-orange-50 p-4" aria-live="polite">
      <b>{count(paid,'pickup')} · {paid ? rupees(route/paid)+' each for delivery' : 'No successful deliveries'}</b>
      <p>Platform after route cost {rupees(net)} · Kitchen after preparation {rupees(kitchen)}</p>
      <p className="mt-2 font-bold">{viable?'Both sides cover direct costs with a surplus':aboveCap?'Break-even exceeds the '+batchSize+'-portion limit':minimum>orders?'This batch cannot cover both costs':paid===0?'No collections':minimum>paid?'Below break-even':'At least one side has zero margin'}</p>
      <p>Both sides need at least {count(minimum,'pickup')} at this price for the selected preparation cost and volume.</p>
      <p>{floor!==null ? 'Minimum whole-rupee price at this turnout is '+rupees(floor)+'.' : 'No price covers positive costs without a pickup.'} Assumes a 10% fee. Excludes support, tax and overhead.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {[69,99,119].map(n=>{
          const m=routeModel(n,route,orders,missed,quote)
          return <div key={n} className="rounded-xl bg-white p-3"><b>{rupees(n)} meal</b><p>Route {rupees(m.net)}</p><p>Kitchen {rupees(m.kitchen)}</p></div>
        })}
      </div>
    </div>
    <h3 className="font-bold">Would students switch?</h3>
    <p className="my-2">Ask consenting students about one comparable meal bought outside last week. Enter anonymous answers only. This session clears on reload. Export before leaving.</p>
    <div className="my-4 space-y-2 rounded-xl bg-stone-50 p-3">
      <a className="font-bold text-orange-800" download="interview-template.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(header+'\n')}>Download blank CSV</a>
      <p>Use whole rupees, then 1 for compulsory fees or 0 for optional. No names or contact information. Import into an empty session to avoid counting rows twice.</p>
      <label className="block">Load anonymous responses locally
        <input className="block w-full py-2" type="file" accept=".csv" disabled={responses.length>0} onChange={async e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if(!file)return
          try {
            if(file.size>100000)throw Error('Choose a CSV under 100 KB.')
            const rows=parseSurvey(await file.text())
            setResponses(previous=>previous.length?previous:rows)
            setError('')
          } catch(err){setError(err instanceof Error?err.message:'Unable to read CSV.')}
        }}/>
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
    <form className="grid gap-3 sm:grid-cols-3" onSubmit={event=>{
      event.preventDefault()
      const form=event.currentTarget
      const values=new FormData(form)
      setResponses([...responses,[Number(values.get('paid')),Number(values.get('limit')),Number(values.get('required'))]])
      setError('')
      form.reset()
    }}>
      <label>Last meal including fees (₹)<input className={field} name="paid" required type="number" min="1" max="5000"/></label>
      <label>Maximum for pickup (₹)<input className={field} name="limit" required type="number" min="0" max="5000"/></label>
      <label>Compulsory mess fee?<select required name="required" className={field} defaultValue=""><option value="" disabled>Select</option><option value="1">Yes</option><option value="0">No</option></select></label>
      <button disabled={responses.length>=2000} className="rounded-xl bg-stone-900 p-3 font-bold text-white">Add response</button>
    </form>
    {responses.length>0 && <div className="mt-3 flex flex-wrap gap-4">
      <div aria-live="polite" className="w-full rounded-xl bg-emerald-50 p-4">
        <b>{summary.matches} of {responses.length} could save at {rupees(price)} within their stated limit.</b>
        <p>Compulsory fee group · {summary.eligibleMandatory} of {summary.mandatory} qualify.</p>
        {summary.median!==null && <p>Median potential saving among matching respondents · {rupees(summary.median)} per outside meal.</p>}
        <p>Self-reported intent only. Actual savings depend on replacing a purchase.</p>
      </div>
      <button onClick={()=>setResponses(responses.slice(0,-1))}>Undo last entry</button>
      <a className="font-bold text-orange-800" download="campus-interviews.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent([header,...responses.map(row=>row.join(','))].join('\n'))}>Export CSV</a>
    </div>}
  </details>
}
