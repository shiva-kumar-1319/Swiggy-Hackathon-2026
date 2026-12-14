import { hosted } from '@/lib/swiggy/hosted'
import { withPreview } from '@/lib/plan/preview'
import { z } from 'zod'
import { failure, localPost, login, logout, operator, respond, staffCookie } from '@/lib/plan/auth'
import { database, hash, PlanError, secret, transaction } from '@/lib/plan/store'
import { dayIST, report } from '@/lib/plan/report'
import { DEMO_MENU_MEALS } from '@/lib/demoMenu'

const kitchen = z.string().min(1).max(200)
const money = z.number().min(0).max(10000000)
const command = z.union([
  z.object({action:z.literal('preview')}),
  z.object({ action: z.literal('login'), name: z.string().max(60), password: z.string().max(150) }),
  z.object({ action: z.literal('partner'), key: z.string().max(100) }),
  z.object({ action: z.literal('report') }),
  z.object({ action: z.literal('logout') }),
  z.object({ action: z.literal('access'), kitchen, role: z.enum(['manager','delivery']) }),
  z.object({ action: z.literal('status'), kitchen, active: z.boolean() }),
  z.object({ action: z.literal('discount'), kitchen, percent: z.number().int().min(0).max(90) }),
  z.object({ action: z.literal('expenses'), kitchen, cost: money, grams: z.number().int().min(0).max(10000000), wasteCost: money }),
]).and(z.object({ period: z.enum(['week','month']).default('month'), date: z.iso.date().optional() }))

export async function POST(req: Request) {
  try {
    localPost(req)
    return await withPreview(req,hosted,async(body,preview)=>{
      const parsed = command.safeParse(body)
      if (!parsed.success) throw new PlanError('Check the date and amounts.', 400)
      const input = parsed.data
      if (input.action==='preview' && !preview || input.action==='login' && preview) throw new PlanError('Unavailable sign-in method.',403)
      const db = preview ?? database()
      if (input.action === 'logout') return logout(req,db)
      if (preview) db.prepare('DELETE FROM operators WHERE until<=?').run(Date.now())
      const auth = input.action === 'login' || input.action === 'partner' || input.action === 'preview' ? login(db,req,input) : null
      const scope = auth?.scope ?? operator(req,false,preview)
      const date = input.date ?? dayIST(Date.now())
      if (date > dayIST(Date.now()) || date < '2000-01-01') throw new PlanError('Select today or a past date.')
      let issued: string | undefined
      if (scope === 'admin') {
        for (const [id,name] of new Map(DEMO_MENU_MEALS.map(m=>[m.restaurant_id,m.restaurant_name]))) {
          db.prepare('INSERT OR IGNORE INTO kitchens(id,name,seen) VALUES(?,?,0)').run('campus:'+id,name)
        }
      }
      if ('kitchen' in input) {
        const id = input.kitchen
        if (scope !== 'admin' && scope !== id) throw new PlanError('Access denied.',403)
        if (!db.prepare('SELECT id FROM kitchens WHERE id=?').get(id)) throw new PlanError('Unknown kitchen.',404)
        if (input.action === 'access') {
          if (scope !== 'admin') throw new PlanError('Admin access required.',403)
          const key = secret()
          transaction(db, () => {
            if (input.role === 'manager') {
              db.prepare('DELETE FROM operators WHERE scope=?').run(id)
              db.prepare('UPDATE kitchens SET staff=? WHERE id=?').run(hash(key),id)
            } else db.prepare('UPDATE kitchens SET scanner=? WHERE id=?').run(hash(key),id)
          })
          issued = key
        } else if (input.action === 'status') {
          db.prepare('UPDATE kitchens SET active=? WHERE id=?').run(+input.active,id)
        } else if (input.action === 'discount') {
          db.prepare('UPDATE kitchens SET discount=? WHERE id=?').run(input.percent,id)
        } else {
          db.prepare('INSERT OR REPLACE INTO overhead VALUES(?,?,?,?,?,?)').run(secret(),id,date,
            Math.round(input.cost*100),input.grams,Math.round(input.wasteCost*100))
        }
      }
      const response = respond({ report: report(db,scope,input.period,date), issued })
      return auth ? staffCookie(response,auth.token) : response
    })
  } catch (error) { return failure(error) }
}
