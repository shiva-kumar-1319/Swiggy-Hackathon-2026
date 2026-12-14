import type { NextRequest } from 'next/server'
import { hosted, swiggyCookie, verifyMenu } from '@/lib/swiggy/hosted'
import { withPreview } from '@/lib/plan/preview'
import { z } from 'zod'
import { requireUser } from '@/lib/apiAuth'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'
import { findMealSnapshot } from '@/lib/orders'
import { sessionFor } from '@/lib/swiggy/oauth'
import { cutoffAt, pickupPoints } from '@/lib/plan/batch'
import { remaining, cancel, collect, database, fund, hash, overview, PlanError, register, reserve, secret } from '@/lib/plan/store'
import { failure, localPost, operator, respond } from '@/lib/plan/auth'

const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('state') }),
  z.strictObject({ action: z.enum(['subscribe','topup']), amount: z.number().int(), attempt: z.uuid() }),
  z.strictObject({ action: z.literal('book'), offer: z.string().min(1).max(5000), restaurant:z.string().max(250).optional(), expected: z.number().positive(),
    attempt: z.uuid(), quantity: z.number().int().min(1).max(4), cutoff: z.number().int().optional(), pickup: z.enum(pickupPoints) }),
  z.strictObject({ action: z.literal('cancel'), id: z.string().max(40) }),
  z.strictObject({ action: z.literal('pickup'), token: z.string().regex(/^MMD1\.[A-Za-z0-9_-]{43}$/) }),
])

export async function POST(req: NextRequest) {
  try {
    localPost(req)
    return await withPreview(req,hosted,async(body,preview)=>{
      const parsed = command.safeParse(body)
      if (!parsed.success) throw new PlanError('Check your selection or pickup code.',400)
      const input = parsed.data
      const db = preview ?? database()
      if (input.action === 'pickup') return respond(collect(db,input.token,operator(req,true,preview)))
      const account = req.headers.has('authorization') ? await requireUser(req).catch(() => {
        throw new PlanError('Sign in to MessMate again.',401)
      }) : null
      const cookie = req.cookies.get('mm_student')?.value
      if (!account && !cookie && input.action !== 'state') throw new PlanError('Refresh your plan before continuing.')
      const key = cookie || secret()
      const student = preview ? 'sample' : hash(account ? 'student:'+account.user.id : 'guest:'+key)
      let id: string | undefined
      if (input.action === 'subscribe' || input.action === 'topup') {
        fund(db,student,input.action,input.amount,input.attempt)
      } else if (input.action === 'cancel') {
        cancel(db,student,input.id)
      } else if (input.action === 'book') {
        if (input.offer.startsWith('campus:')) {
          const mealId = input.offer.slice(7)
          const example = DEMO_MENU_MEALS.find(m=>m.id===mealId)
          if (!example && !account) throw new PlanError('Sign in to access campus meals.',401)
          const meal = example ? { name:example.name, price:example.price, imageUrl:example.image_url ?? undefined,
            restaurantName:example.restaurant_name, restaurantId:example.restaurant_id }
            : await findMealSnapshot(account!.supabase,mealId)
          if (!meal) throw new PlanError('This meal is no longer available.')
          const kitchen = 'campus:' + (meal.restaurantId || meal.restaurantName)
          register(db,kitchen,meal.restaurantName)
          id = reserve(db,student,{ kitchen, meal: meal.name, basePrice: meal.price, imageUrl: meal.imageUrl,
            validUntil: Date.now()+60000 },input)
        } else {
          const session = sessionFor(req.cookies.get(swiggyCookie)?.value ?? '')
          if (!session || session.owner !== (account?.user.id ?? 'local-preview') || !('tokens' in session)) {
            throw new PlanError('Reconnect Swiggy and open the menu again.',401)
          }
          const offer = preview ? verifyMenu(input.offer,session.tokens.access_token) : session.demo?.offers.get(input.offer)
          if(preview && offer) register(db,offer.kitchen,input.restaurant || 'Swiggy kitchen')
          id = reserve(db,student,offer,input)
        }
      }
      const now = Date.now()
      const campus = db.prepare("SELECT id,discount,active FROM kitchens").all().map(k => ({
        ...k, remaining: remaining(db, String(k.id), now)
      }))
      const response = respond({ ...overview(db,student,now), now, cutoff:cutoffAt(now), id, campus, guest: !account })
      if (!account && !cookie) response.cookies.set('mm_student',key,{ httpOnly:true, secure:hosted, sameSite:'strict',path:'/api/swiggy',maxAge:7776000 })
      return response
    })
  } catch (error) { return failure(error) }
}
