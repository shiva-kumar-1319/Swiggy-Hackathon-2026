import { supabase } from '@/lib/supabase'

export const hostedDemo = process.env.NEXT_PUBLIC_HOSTED_DEMO === '1'

// Serialize mutations and polling across tabs. The hosted sample is per browser
// and stores only disposable meal data, never OAuth or Supabase credentials.
export async function demoRequest(path:string, command:object, headers:Record<string,string>={}) {
  const send=(body:object)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)})
  if(!hostedDemo) return send(command)
  const {data}=await supabase.auth.getSession()
  const key='messmate:preview:v1:'+(data.session?.user.id ?? 'guest')
  if(!navigator.locks) throw new Error('Open the demo in a browser that supports Web Locks.')
  return navigator.locks.request(key,async()=>{
    const stored=localStorage.getItem(key)
    const res=await send({command,snapshot:stored?JSON.parse(stored):null})
    if(!res.ok) return res
    const {snapshot,...result}=await res.json()
    const next=JSON.stringify(snapshot)
    if(next && next!==stored) localStorage.setItem(key,next)
    return Response.json(result)
  })
}
