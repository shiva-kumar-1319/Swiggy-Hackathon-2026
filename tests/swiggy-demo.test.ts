import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/swiggy/plan/route'
import { newStore, withOffers } from '@/lib/swiggy/demo'
import { forget, save } from '@/lib/swiggy/oauth'

import { database, fund, wallet, cancel, reserve, openStore, register, collect, overview, hash } from '@/lib/plan/store'
import { report, dayIST } from '@/lib/plan/report'
import { POST as operations } from '@/app/api/operations/route'
vi.mock('@/lib/plan/store', async original => {
  const actual = await original<typeof import('@/lib/plan/store')>()
  const db = actual.openStore()
  return { ...actual, database: () => db }
})

describe('MessMate local demo bookings', () => {
  it('enforces session pricing, readiness, one-time pickup and replay protection without calling Swiggy', async () => {
    const http = vi.fn()
    vi.stubGlobal('fetch', http)
    const store = newStore()
    const start = Date.now()
    const time = vi.spyOn(Date, 'now').mockReturnValue(start)
    const key = save({ owner: 'local-preview', until: start + 3600000,
      tokens: { access_token: 'test-only', expires_in: 3600 }, demo: store })
    const send = (body: object, partner = '') => POST(new NextRequest('http://localhost:3000/api/swiggy', {
      method: 'POST', headers: { origin: 'http://localhost:3000', host: 'localhost:3000',
        cookie: 'mm_student=browser; mm_swiggy=' + key, 'x-partner-key':partner, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }))
    try {
      withOffers(store, { restaurants: [{ id: 'r', name: 'Test kitchen', availabilityStatus: 'OPEN', cuisines: [] }] })
      withOffers(store, { mode: 'categories', hasMore: false, groups: [{ title: 'Lunch', items: [
        { name: 'Rice', price: 85.5, inStock: true },
        { name: 'Sold out', price: 82, inStock: 0 },
        { name: 'Unpriced' },
      ] }] }, 'r')
      expect(store.offers.size).toBe(1)
      const body = { action:'book',offer:[...store.offers.keys()][0],quantity:2,
        expected:85.5,pickup:'Campus gate',attempt:crypto.randomUUID() }
      expect((await send(body)).status).toBe(409)
      expect((await send({action:'subscribe',amount:2499,attempt:crypto.randomUUID()})).status).toBe(200)
      expect((await send({...body, total:1})).status).toBe(400)
      expect((await send({...body, expected:1})).status).toBe(409)
      expect((await send({...body, quantity:5})).status).toBe(400)
      const {id,orders,wallet} = await (await send(body)).json()
      expect(orders[0]).toMatchObject({restaurant:'Test kitchen',meal:'Rice',total:171,step:0})
      expect(wallet).toMatchObject({balance:2499,held:171,available:2328})
      expect((await (await send(body)).json()).id).toBe(id)
      expect(orders[0].pickupToken).toBeUndefined()
      database().prepare("UPDATE kitchens SET scanner=? WHERE id='swiggy:r'").run(hash('rider'))
      const pickup = {action:'pickup',token:database().prepare('SELECT token FROM meals').get()!.token}
      expect((await send(pickup)).status).toBe(401)
      expect((await send(pickup,'rider')).status).toBe(409)
      forget(key)
      time.mockReturnValue(start+16000)
      expect((await (await send({action:'state'})).json()).orders[0].pickupToken).toBe(pickup.token)
      const first = await (await send(pickup,'rider')).json()
      expect(first).toMatchObject({alreadyPickedUp:false,order:{step:4}})
      expect(first.order.pickupToken).toBeUndefined()
      expect((await (await send(pickup,'rider')).json()).alreadyPickedUp).toBe(true)
      expect((await (await send({action:'state'})).json()).wallet).toMatchObject({balance:2328,held:0,available:2328})
      expect(http).not.toHaveBeenCalled()
    } finally {
      forget(key)
      time.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('restricts managers to their own restaurant and separates rider credentials',async()=>{
    const db=database()
    register(db,'one','One');register(db,'two','Two')
    db.prepare("UPDATE kitchens SET staff=?,scanner=? WHERE id='one'").run(hash('staff'),hash('scan'))
    const send=(body:object,cookie='')=>operations(new Request('http://localhost:3000/api/operations',{
      method:'POST',headers:{origin:'http://localhost:3000',host:'localhost:3000',cookie,'content-type':'application/json'},
      body:JSON.stringify(body)
    }))
    expect((await send({action:'report'})).status).toBe(401)
    expect((await send({action:'partner',key:'scan'})).status).toBe(401)
    const r=await send({action:'partner',key:'staff'})
    const session=r.headers.get('set-cookie')!.split(';')[0]
    expect((await r.json()).report.rows).toHaveLength(1)
    expect((await send({action:'status',kitchen:'two',active:false},session)).status).toBe(403)
    expect((await send({action:'access',kitchen:'one',role:'delivery'},session)).status).toBe(403)
    expect((await send({action:'status',kitchen:'one',active:false},session)).status).toBe(200)
    await send({action:'logout'},session)
    expect((await send({action:'report'},session)).status).toBe(401)
  })
})

const now=Date.parse('2026-12-13T10:00:00Z')
const offer={kitchen:'one',meal:'Meal',basePrice:500,validUntil:now+60000}
const input={quantity:1,pickup:'Campus gate',attempt:'a',expected:500}
function setup() {
  const db=openStore()
  register(db,'one','One',now)
  fund(db,'student','subscribe',1999,'sub',now)
  return db
}
it('prevents overspend, expires holds, carries balance over and deduplicates funding',()=>{
  const db=setup()
  const book=(attempt:string)=>reserve(db,'student',offer,{...input,attempt,quantity:4},now)
  expect(()=>book('a')).toThrow(/Insufficient/)
  for(let i=0;i<2;i++)fund(db,'student','topup',250,'t',now)
  book('a')
  expect(()=>book('b')).toThrow(/Insufficient/)
  expect(wallet(db,'student',now).available).toBe(249)
  const code=overview(db,'student',now+20000).orders[0].pickupToken!
  expect(()=>collect(db,code,'one',now+1800000)).toThrow(/expired/)
  expect(wallet(db,'student',now+1800000).available).toBe(2249)
  const end=now+30*86400000
  expect(()=>fund(db,'student','topup',250,'q',end)).toThrow(/Renew/)
  fund(db,'student','subscribe',2499,'b',end)
  expect(wallet(db,'student',end).available).toBe(4748)
  db.close()
})
it('blocks stale prices and new reservations after closure, honours existing holds and refuses cancelled or wrong-kitchen codes',()=>{
  const db=setup()
  const id=reserve(db,'student',offer,input,now)
  const code=overview(db,'student',now+16000).orders[0].pickupToken!
  expect(()=>collect(db,code,'two',now+16000)).toThrow(/Unknown/)
  expect(()=>cancel(db,'other',id,now)).toThrow()
  cancel(db,'student',id,now+16001)
  expect(()=>collect(db,code,'one',now+17000)).toThrow(/Cancelled/)
  db.exec('UPDATE kitchens SET discount=20')
  expect(()=>reserve(db,'student',offer,{...input,attempt:'b'},now+17000)).toThrow(/Price changed/)
  reserve(db,'student',offer,{...input,attempt:'b',expected:400},now+17000)
  db.exec('UPDATE kitchens SET active=0')
  expect(()=>reserve(db,'student',offer,{...input,attempt:'c'},now+18000)).toThrow(/closed/)
  const date=dayIST(now)
  expect(report(db,'admin','month',date,now+33000).sales).toBe(0)
  collect(db,overview(db,'student',now+33000).orders[0].pickupToken!,'one',now+33000)
  expect(report(db,'admin','month',date,now+33000).missing).toBe(1)
  db.prepare("INSERT INTO overhead VALUES('x','one',?,38000,500,2500)").run(date)
  expect(report(db,'admin','month',date,now+33000)).toMatchObject({sales:400,booked:2,cancelled:1,pickups:1,fees:40,
    profit:-45,loss:25,waste:500,contribution:32,funded:1999,outstanding:1599,missing:0})
  expect(report(db,'one','week',date,now+33000)).toMatchObject({sales:400,funded:null,first:'2026-12-07'})
  expect(report(db,'one','week','2026-12-14',now+33000).sales).toBe(0)
  db.close()
})
