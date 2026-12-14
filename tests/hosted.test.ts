import { afterEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetModules()})

it('does not send hosted sign-in attempts to an unapproved callback',async()=>{
  vi.stubEnv('NEXT_PUBLIC_HOSTED_DEMO','1')
  vi.stubEnv('NEXT_PUBLIC_SWIGGY_MCP_APPROVED','0')
  const {publicOrigin:origin}=await import('@/lib/swiggy/hosted')
  const {POST}=await import('@/app/api/swiggy/route')
  const http=vi.fn()
  vi.stubGlobal('fetch',http)
  const response=await POST(new NextRequest(origin+'/api/swiggy',{
    method:'POST', headers:{origin,host:new URL(origin).host,'content-type':'application/json'},
    body:JSON.stringify({action:'connect'})
  }))
  expect(response.status).toBe(403)
  expect(http).not.toHaveBeenCalled()
})

it('completes hosted PKCE, reserves from a signed menu and settles only in the same demo',async()=>{
  vi.stubEnv('NEXT_PUBLIC_HOSTED_DEMO','1')
  vi.stubEnv('NEXT_PUBLIC_SWIGGY_MCP_APPROVED','1')
  const {publicOrigin:origin,hostedMenu,verifyMenu,unpack}=await import('@/lib/swiggy/hosted')
  const swiggy=await import('@/app/api/swiggy/route')
  const plan=await import('@/app/api/swiggy/plan/route')
  const ops=await import('@/app/api/operations/route')
  const {restore, snapshot}=await import('@/lib/plan/preview')
  const now=Date.now()
  const clock=vi.spyOn(Date,'now').mockReturnValue(now)
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>Response.json(url.endsWith('register')?{client_id:'demo'}:
    { access_token:'test-access',expires_in:3600,refresh_token:'never-return-this' })))
  const cookies:Record<string,string>={}
  let state:unknown=null
  const headers=()=>({origin,host:new URL(origin).host,cookie:Object.entries(cookies).map(([k,v])=>k+'='+v).join('; '),'content-type':'application/json'})
  function remember(response:Response) {
    const pair=response.headers.get('set-cookie')?.split(';')[0].split('=')
    if(pair)cookies[pair[0]]=pair[1]
  }
  async function send(type:'swiggy'|'plan'|'ops',command:object){
    const service=type==='swiggy'?swiggy:type==='ops'?ops:plan
    const req=new NextRequest(origin+'/api/'+type,{method:'POST',headers:headers(),
      body:JSON.stringify(type==='swiggy'?command:{command,snapshot:state})})
    const r=await service.POST(req)
    remember(r)
    const json=await r.json()
    if(json.snapshot)state=json.snapshot
    return json
  }
  const connect=await send('swiggy',{action:'connect'})
  const auth=new URL(connect.url)
  expect(auth.searchParams.get('redirect_uri')).toBe(origin+'/api/swiggy')
  const callback=await swiggy.GET(new NextRequest(origin+'/api/swiggy?code=demo&state='+auth.searchParams.get('state'),{headers:headers()}))
  expect(callback.headers.get('set-cookie')).toMatch(/HttpOnly.*Secure|Secure.*HttpOnly/)
  remember(callback)
  expect(unpack(cookies['__Host-mm_swiggy'])).not.toHaveProperty('tokens.refresh_token')
  expect(await send('swiggy',{action:'status'})).toEqual({connected:true})
  const menu=hostedMenu({mode:'categories',hasMore:false,groups:[{title:'Lunch',items:[{name:'Rice',price:85}]}]},'rice','test-access')
  const offer=menu.groups[0].items[0].offer!
  expect(verifyMenu(offer,'wrong')).toBeUndefined()
  await send('plan',{action:'state'})
  await send('plan',{action:'subscribe',amount:2499,attempt:crypto.randomUUID()})
  const book=await send('plan',{action:'book',quantity:1,offer,restaurant:'Test kitchen',attempt:crypto.randomUUID(),pickup:'Campus gate',expected:85})
  expect(book.wallet).toMatchObject({held:85,balance:2499})
  clock.mockReturnValue(now+16000)
  const token=(await send('plan',{action:'state'})).orders[0].pickupToken
  expect((await send('plan',{action:'pickup',token})).error).toMatch(/delivery key/)
  expect((await send('ops',{action:'preview'})).report.sales).toBe(0)
  expect((await send('plan',{action:'pickup',token})).alreadyPickedUp).toBe(false)
  expect((await send('plan',{action:'pickup',token})).alreadyPickedUp).toBe(true)
  expect((await send('ops',{action:'report'})).report.sales).toBe(85)
  expect((await send('plan',{action:'state'})).wallet.balance).toBe(2414)
  const fresh=restore(null)
  expect(snapshot(fresh).meals).toHaveLength(0)
  fresh.close()
  expect(()=>restore({unexpected:[]})).toThrow()
})
