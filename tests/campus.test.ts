import { expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { neighbours } from '@/lib/plan/matches'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { allowance, cutoffAt, interval } from '@/lib/plan/batch'
import { cancel, fund, openStore, register, remaining, reserve } from '@/lib/plan/store'
import { report, dayIST } from '@/lib/plan/report'

const now = Date.UTC(2026,11,14,10,31)
const cutoff = cutoffAt(now)

it('limits recommendations to matching diets, credit and the filtered selection',()=>{
  const catalog=DEMO_MENU_MEALS
  const options=catalog.filter(m=>m.price>69)
  expect(neighbours(catalog,options,[],100)).toEqual([])
  expect(neighbours(catalog,options,['Mini South Indian Thali'],99).map(m=>m.name)).toEqual(['Dal Rice Combo'])
})

it('rounds the daily limit down to paise and never allocates expired credit',()=>{
  expect(allowance(2499,now+30*86400000,now)).toEqual({days:30,daily:83.3})
  expect(allowance(499,now+30*86400000,now,5).daily).toBe(99.8)
  expect(allowance(499,now,now)).toEqual({days:0,daily:0})
  expect(allowance(499,now+3*86400000,now).daily).toBe(166.33)
})

it('shares kitchen capacity across groups and releases only unprepared portions',()=>{
  const db=openStore()
  const kitchen='campus:test'
  register(db,kitchen,'Kitchen',now)
  const offer={kitchen,meal:'Thali',basePrice:69,validUntil:now+2*interval}
  const book=(i:number,t=now)=>reserve(db,String(i),offer,{
    expected:69,attempt:'attempt',pickup:'Hostel lobby',quantity:4,cutoff
  },t)
  try {
    for(let i=0;i<11;i++) fund(db,String(i),'subscribe',499,'fund',now)
    const ids=Array.from({length:10},(_,i)=>book(i))
    expect(remaining(db,kitchen,now)).toBe(0)
    expect(book(1)).toBe(ids[1])
    expect(()=>book(10)).toThrow(/capacity/)
    cancel(db,'0',ids[0],now+4999)
    expect(remaining(db,kitchen,now+4999)).toBe(4)
    cancel(db,'1',ids[1],now+5000)
    expect(remaining(db,kitchen,now+5000)).toBe(4)
    expect(report(db,'admin','week',dayIST(now),now+5000).rows[0].atRisk).toBe(4)
    expect(()=>book(10,cutoff)).toThrow(/Batch closed/)
    expect(remaining(db,kitchen,cutoff)).toBe(40)
  } finally {db.close()}
})

it('runs the hosted campus routes through trial, booking, staff pickup, replay and sales',async()=>{
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_HOSTED_DEMO','1')
  const time=vi.spyOn(Date,'now').mockReturnValue(now)
  try {
    const {publicOrigin:origin}=await import('@/lib/swiggy/hosted')
    const plan=await import('@/app/api/swiggy/plan/route')
    const ops=await import('@/app/api/operations/route')
    let snapshot:unknown
    let cookie='mm_student=demo'
    async function send(command:object,staff=false) {
      const response=await (staff?ops:plan).POST(new NextRequest(origin+(staff?'/api/operations':'/api/swiggy/plan'),{
        method:'POST',headers:{origin,host:new URL(origin).host,cookie,'content-type':'application/json'},
        body:JSON.stringify({command,snapshot})
      }))
      const result=await response.json()
      expect(response.status,result.error).toBe(200)
      snapshot=result.snapshot
      const token=response.headers.get('set-cookie')?.match(/mm_ops=([^;]+)/)?.[1]
      if(token) cookie+='; mm_ops='+token
      return result
    }
    await send({action:'subscribe',amount:499,attempt:crypto.randomUUID()})
    const booking=await send({action:'book',offer:'campus:demo-mini-thali',expected:69,cutoff,
      quantity:2,attempt:crypto.randomUUID(),pickup:'Campus gate'})
    expect(booking.wallet).toMatchObject({available:361,held:138,balance:499})
    expect(booking.campus[0].remaining).toBe(38)
    time.mockReturnValue(now+16000)
    const token=(await send({action:'state'})).orders[0].pickupToken
    expect((await send({action:'preview'},true)).report.sales).toBe(0)
    expect((await send({action:'pickup',token})).alreadyPickedUp).toBe(false)
    expect((await send({action:'pickup',token})).alreadyPickedUp).toBe(true)
    expect((await send({action:'state'})).wallet).toMatchObject({available:361,held:0,balance:361})
    expect((await send({action:'report'},true)).report).toMatchObject({sales:138,pickups:1,meals:2})
  } finally {vi.restoreAllMocks();vi.unstubAllEnvs();vi.resetModules()}
})
