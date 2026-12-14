import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { Session } from './oauth'
import type { Menu } from './food'

export const hosted = process.env.NEXT_PUBLIC_HOSTED_DEMO === '1'
export const publicOrigin = 'https://swiggy-hackathon-2026.vercel.app'
export const swiggyCookie = hosted ? '__Host-mm_swiggy' : 'mm_swiggy'

// A serverless callback may land on a different instance. Retain only the
// PKCE challenge state or the short-lived access token in a Secure HttpOnly
// host-only cookie. Never use this as proof of a MessMate account or role.
const common = { owner:z.string().max(100), until:z.number().int() }
const schema = z.union([
  z.strictObject({ ...common, pending:z.strictObject({
    state:z.string().length(43), verifier:z.string().length(43), clientId:z.string().min(1).max(256)
  }) }),
  z.strictObject({ ...common, tokens:z.strictObject({
    access_token:z.string().min(1).max(2800).regex(/^[!-~]+$/), expires_in:z.number().positive()
  }) })
])
export function pack(session: Session) {
  const text = Buffer.from(JSON.stringify(schema.parse(session))).toString('base64url')
  if (text.length > 3900) throw new Error('Session too large')
  return text
}
export function unpack(key: string): Session | undefined {
  if (!key || key.length>3900) return
  try {
    const value = schema.parse(JSON.parse(Buffer.from(key,'base64url').toString()))
    if (value.until > Date.now()) return value
  } catch { return }
}

const offer = z.object({
  kitchen:z.string().min(1).max(300), meal:z.string().min(1).max(500),
  basePrice:z.number().positive().max(100000), validUntil:z.number().int(),
  imageUrl:z.string().max(1800).optional()
})
function mac(key:string, text:string) {
  return createHmac('sha256',key).update('MessMate menu v1:'+text).digest('base64url')
}
export function hostedMenu(menu:Menu, restaurantId:string, token:string) {
  return {...menu,groups:menu.groups.map(g=>({...g,items:g.items.map(item=>{
    if (!item.price || item.price<0 || (item.inStock!=null && !item.inStock)) return item
    const payload=Buffer.from(JSON.stringify({kitchen:'swiggy:'+restaurantId,meal:item.name,
      basePrice:item.price,imageUrl:item.imageUrl,validUntil:Date.now()+900000})).toString('base64url')
    return {...item,offer:payload+'.'+mac(token,payload)}
  })}))}
}
export function verifyMenu(value:string, token:string) {
  const parts=value.split('.')
  if(parts.length!==2 || !token) return
  const sig=Buffer.from(parts[1])
  const expected=Buffer.from(mac(token,parts[0]))
  if(sig.length!==expected.length || !timingSafeEqual(sig,expected)) return
  try { return offer.parse(JSON.parse(Buffer.from(parts[0],'base64url').toString())) }
  catch { return }
}
