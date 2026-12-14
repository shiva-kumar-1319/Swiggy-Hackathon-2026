import { remaining } from './store'
import type { DB } from './store'

export const dayIST = (t: number) => new Date(t + 19800000).toISOString().slice(0, 10)
export function periodBounds(period: 'week' | 'month', day: string) {
  const date = new Date(day + 'T00:00:00Z')
  if (period === 'month') date.setUTCDate(1)
  else date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  const start = date.getTime() - 19800000
  if (period === 'month') date.setUTCMonth(date.getUTCMonth() + 1)
  else date.setUTCDate(date.getUTCDate() + 7)
  return { start, end: date.getTime() - 19800000 }
}

export function report(db: DB, scope: string, period: 'week' | 'month', date: string, now = Date.now()) {
  const { start, end } = periodBounds(period, date)
  const admin = scope === 'admin'
  const kitchens = db.prepare('SELECT id,name,active,discount,seen FROM kitchens WHERE ? OR id=? ORDER BY name')
    .all(+admin, scope) as {id: string; name: string; active: number; discount: number; seen: number}[]
  const orders = db.prepare(`SELECT m.id,kitchen,meal,quantity,total,created,expires,collected,cancelled
    FROM meals m WHERE (? OR kitchen=?) AND ((created>=? AND created<?) OR (collected>=? AND collected<?))
    ORDER BY created DESC`).all(+admin, scope, start, end, start, end) as {
      id:string; kitchen:string; meal:string; quantity:number; total:number; created:number; expires:number; collected:number|null; cancelled:number|null
    }[]
  const expenses = db.prepare('SELECT * FROM overhead WHERE (? OR kitchen=?) AND day>=? AND day<?')
    .all(+admin, scope, dayIST(start), dayIST(end)) as {kitchen:string;day:string;cost:number;grams:number;wasteCost:number}[]
  const paid = orders.filter(o => o.collected && o.collected >= start && o.collected < end)
  const rows = kitchens.map(k => {
    const settled = paid.filter(o => o.kitchen === k.id)
    const sales = settled.reduce((s, o) => s + o.total, 0)
    const fees = settled.reduce((s, o) => s + Math.round(o.total * 0.10), 0)
    const entries = expenses.filter(e => e.kitchen === k.id)
    const cost = entries.reduce((s, e) => s + e.cost, 0)
    const waste = entries.reduce((s, e) => s + e.grams, 0)
    const loss = entries.reduce((s, e) => s + e.wasteCost, 0)
    const missing = new Set(settled.map(o=>dayIST(o.collected!)).filter(day=>!entries.some(e=>e.day===day))).size
    const current = entries.find(e => e.day === date)
    const atRisk = orders.filter(o => o.kitchen === k.id && o.created >= start && o.created < end &&
      (o.cancelled ? o.cancelled >= o.created + 5000 : !o.collected && o.expires <= now))
      .reduce((s,o) => s + o.quantity, 0)
    return { ...k, atRisk, remaining: remaining(db,k.id,now), missing, sales: sales / 100, count: settled.length, meals: settled.reduce((s,o)=>s+o.quantity,0),
      fees: fees / 100, payout: (sales - fees) / 100, waste, loss: loss / 100, cost: cost / 100,
      profit: (sales - fees - cost - loss) / 100, logged: entries.length,
      entry: current ? { cost: current.cost / 100, grams: current.grams, wasteCost: current.wasteCost / 100 } : null }
  }).sort((a,b) => b.sales - a.sales || b.seen - a.seen)

  const sum = (field: 'sales'|'meals'|'fees'|'waste'|'loss'|'profit'|'logged'|'missing') =>
    Math.round(rows.reduce((s,r) => s + r[field], 0) * 100) / 100
  const trend = []
  for (let t = start; t < end; t += 86400000) {
    const hits = paid.filter(o => o.collected! >= t && o.collected! < t + 86400000)
    trend.push({ day: dayIST(t), sales: hits.reduce((s,o) => s + o.total, 0) / 100, count: hits.length })
  }
  const booked = orders.filter(o => o.created >= start && o.created < end)
  const activePlans = admin ? Number(db.prepare('SELECT COUNT(*) n FROM plans WHERE until>?').get(now)!.n) : null
  const funded = admin ? Number(db.prepare('SELECT SUM(amount) n FROM funding WHERE created>=? AND created<?').get(start,end)!.n) / 100 : null
  const outstanding = admin ? Number(db.prepare('SELECT (SELECT COALESCE(SUM(amount),0) FROM funding) - (SELECT COALESCE(SUM(total),0) FROM meals WHERE collected IS NOT NULL) AS n').get()!.n)/100 : null
  return { admin, outstanding, period, date, first: dayIST(start), last: dayIST(end - 1), rows, trend, activePlans, funded,
    sales: sum('sales'), fees: sum('fees'), contribution: sum('fees') - 8 * paid.length, waste: sum('waste'),
    missing:sum('missing'), logged: sum('logged'), loss: sum('loss'), meals: sum('meals'), profit: sum('profit'),
    booked: booked.length, pickups: paid.length, cancelled: booked.filter(o => o.cancelled).length,
    expired: booked.filter(o => !o.cancelled && !o.collected && o.expires <= now).length,
    open: booked.filter(o => !o.cancelled && !o.collected && o.expires > now).length,
    recent: orders.slice(0,50).map(o => ({ ...o, restaurant: kitchens.find(k=>k.id===o.kitchen)?.name, total:o.total / 100,
      status: o.collected ? 'Collected' : o.cancelled ? 'Cancelled' : o.expires <= now ? 'Expired' : 'Reserved' })) }
}
export type Report = ReturnType<typeof report>
