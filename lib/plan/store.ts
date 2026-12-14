import { batchSize, cutoffAt, interval, plans } from './batch'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import type { Offer } from '../swiggy/demo'

export const hash = (value: string) => createHash('sha256').update(value).digest('hex')
export const secret = () => randomBytes(32).toString('base64url')
const local = globalThis as typeof globalThis & { messmateDB?: DatabaseSync }
export function database() {
  if (!local.messmateDB) {
    const dir = path.join(process.cwd(), '.messmate')
    mkdirSync(dir, { recursive: true })
    local.messmateDB = openStore(path.join(dir, 'subscriptions.sqlite'))
  }
  return local.messmateDB
}
export function openStore(file = ':memory:') {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS plans(student TEXT PRIMARY KEY, amount INTEGER, until INTEGER);
    CREATE TABLE IF NOT EXISTS funding(student TEXT, attempt TEXT, amount INTEGER, created INTEGER,
      kind TEXT, PRIMARY KEY(student,attempt));
    CREATE TABLE IF NOT EXISTS kitchens(id TEXT PRIMARY KEY, name TEXT, active INTEGER DEFAULT 1,
      discount INTEGER DEFAULT 0, staff TEXT, scanner TEXT, seen INTEGER);
    CREATE TABLE IF NOT EXISTS meals(id TEXT PRIMARY KEY, student TEXT, attempt TEXT, kitchen TEXT,
      meal TEXT, photo TEXT, quantity INTEGER, unit INTEGER, total INTEGER, pickup TEXT,
      created INTEGER, expires INTEGER, token TEXT UNIQUE, collected INTEGER, cancelled INTEGER,
      UNIQUE(student,attempt));
    CREATE INDEX IF NOT EXISTS batch_usage ON meals(kitchen, created);
    CREATE INDEX IF NOT EXISTS meals_by_student ON meals(student, created);
    CREATE TABLE IF NOT EXISTS overhead(id TEXT PRIMARY KEY, kitchen TEXT, day TEXT,
      cost INTEGER, grams INTEGER, wasteCost INTEGER, UNIQUE(kitchen,day));
    CREATE TABLE IF NOT EXISTS operators(token TEXT PRIMARY KEY, scope TEXT, until INTEGER);
  `)
  return db
}
export type DB = DatabaseSync
export class PlanError extends Error {
  constructor(message: string, public status = 409) { super(message) }
}

export function transaction<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function register(db: DB, id: string, name: string, now = Date.now()) {
  db.prepare('INSERT INTO kitchens(id,name,seen) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,seen=excluded.seen')
    .run(id, name, now)
  return db.prepare('SELECT active,discount FROM kitchens WHERE id=?').get(id) as { active: number; discount: number }
}

export function wallet(db: DB, student: string, now = Date.now()) {
  const plan = db.prepare('SELECT * FROM plans WHERE student=?').get(student)
  const row = db.prepare(`SELECT COALESCE(SUM(CASE WHEN collected IS NOT NULL THEN total ELSE 0 END),0) spent,
    COALESCE(SUM(CASE WHEN collected IS NULL AND cancelled IS NULL AND expires>? THEN total ELSE 0 END),0) held
    FROM meals WHERE student=?`).get(now, student)!
  const credit = Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM funding WHERE student=?').get(student)!.amount)
  const until = Number(plan?.until || 0)
  const balance = credit - Number(row.spent)
  return { active: until > now, until, plan: Number(plan?.amount || 0) / 100,
    balance: balance / 100, held: Number(row.held) / 100, available: (balance - Number(row.held)) / 100 }
}

export function fund(db: DB, student: string, kind: 'subscribe' | 'topup', amount: number, attempt: string, now = Date.now()) {
  return transaction(db, () => {
    const previous = db.prepare('SELECT * FROM funding WHERE student=? AND attempt=?').get(student, attempt)
    if (previous) {
      if (previous.amount !== amount * 100 || previous.kind !== kind) throw new PlanError('Conflicting request. Refresh the balance.')
      return
    }
    const { active } = wallet(db, student, now)
    if (kind === 'subscribe') {
      if (active) throw new PlanError('Your plan is already active. Use a top-up instead.')
      if (!plans.includes(amount)) throw new PlanError('Choose a valid plan.')
      db.prepare('INSERT OR REPLACE INTO plans VALUES(?,?,?)').run(student, amount * 100, now + 30 * 86400000)
    } else {
      if (!active) throw new PlanError('Renew your plan before adding funds.')
      if (![250, 500, 1000].includes(amount)) throw new PlanError('Choose a valid top-up.')
    }
    db.prepare('INSERT INTO funding VALUES(?,?,?,?,?)').run(student, attempt, amount * 100, now, kind)
  })
}

type Row = {
  id: string; kitchen: string; restaurant: string; meal: string; photo: string | null
  quantity: number; unit: number; total: number; pickup: string; created: number; expires: number
  token: string; collected: number | null; cancelled: number | null
}
const selectMeals = 'SELECT m.*,k.name restaurant FROM meals m JOIN kitchens k ON m.kitchen=k.id'
export const stages = ['Reserved', 'Preparing', 'On the way', 'Ready for pickup', 'Picked up', 'Cancelled', 'Expired']
function present(row: Row, now: number, showCode = false) {
  const step = row.collected ? 4 : row.cancelled ? 5 : row.expires <= now ? 6
    : Math.max(0, Math.min(3, Math.floor((now - row.created) / 5000)))
  return {
    id: row.id, meal: row.meal, restaurant: row.restaurant, pickup: row.pickup,
    quantity: row.quantity, unitPrice: row.unit / 100, total: row.total / 100,
    imageUrl: row.photo ?? undefined, step, status: stages[step], createdAt: row.created,
    expires: row.expires, pickupToken: showCode && step === 3 ? row.token : undefined,
  }
}
export type PlanOrder = ReturnType<typeof present>

export function overview(db: DB, student: string, now = Date.now()) {
  const rows = db.prepare(selectMeals + ' WHERE student=? ORDER BY created DESC').all(student) as Row[]
  return { wallet: wallet(db, student, now), orders: rows.map(row => present(row, now, true)) }
}
export type Overview = ReturnType<typeof overview>

// Prepared meals still consume kitchen capacity if the student cancels.
export function remaining(db: DB, kitchen: string, now: number) {
  const cutoff = cutoffAt(now)
  const row = db.prepare(`SELECT COALESCE(SUM(quantity),0) used FROM meals
    WHERE kitchen=? AND created>=? AND created<? AND (cancelled IS NULL OR cancelled>=created+5000)`)
    .get(kitchen, cutoff - interval, cutoff)!
  return Math.max(0, batchSize - Number(row.used))
}

export type Reservation = { cutoff?: number; quantity: number; pickup: string; attempt: string; expected: number }
export function reserve(db: DB, student: string, offer: Offer | undefined, input: Reservation, now = Date.now()) {
  return transaction(db, () => {
    const prior = db.prepare('SELECT id FROM meals WHERE student=? AND attempt=?').get(student, input.attempt)
    if (prior) return String(prior.id)
    if (!offer || offer.validUntil <= now) throw new PlanError('This price has expired. Reopen the menu.')
    const kitchen = db.prepare('SELECT * FROM kitchens WHERE id=?').get(offer.kitchen)
    if (!kitchen?.active) throw new PlanError('This kitchen is closed for new bookings.')
    const unit = Math.round(offer.basePrice * (100 - Number(kitchen.discount)))
    if (unit !== Math.round(input.expected * 100) || unit <= 0) throw new PlanError('Price changed. Reopen the menu before booking.')
    if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 4) throw new PlanError('Select 1 to 4 meals.')
    if (offer.kitchen.startsWith('campus:')) {
      if (input.cutoff !== cutoffAt(now)) throw new PlanError('Batch closed. Review the next window and reserve again.')
      if (input.quantity > remaining(db, offer.kitchen, now)) throw new PlanError('Insufficient kitchen capacity for this batch.')
    }
    const total = unit * input.quantity
    const plan = wallet(db, student, now)
    if (!plan.active) throw new PlanError('Activate or renew your monthly plan.')
    if (total > Math.round(plan.available * 100)) throw new PlanError('Insufficient available balance. Add funds or release another reservation.')
    const id = 'MM-' + randomBytes(6).toString('hex').toUpperCase()
    db.prepare(`INSERT INTO meals(id,student,attempt,kitchen,meal,photo,quantity,unit,total,pickup,created,expires,token)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,student,input.attempt,offer.kitchen,offer.meal,offer.imageUrl ?? null,
        input.quantity,unit,total,input.pickup,now,now + 30 * 60000,'MMD1.' + secret())
    return id
  })
}

export function cancel(db: DB, student: string, id: string, now = Date.now()) {
  const result = db.prepare('UPDATE meals SET cancelled=? WHERE student=? AND id=? AND collected IS NULL AND cancelled IS NULL AND expires>?')
    .run(now, student, id, now)
  if (!result.changes) throw new PlanError('This order is no longer open. Refresh your orders.')
}

// One transaction transitions a hold into a debit. Completed rows are the spend ledger.
export function collect(db: DB, token: string, scope: string, now = Date.now()) {
  return transaction(db, () => {
    const row = db.prepare(selectMeals + ' WHERE token=?').get(token) as Row | undefined
    if (!row || (scope !== 'admin' && scope !== row.kitchen)) throw new PlanError('Unknown pickup code for this kitchen.', 404)
    if (row.collected) return { order: present(row, now), alreadyPickedUp: true }
    if (row.cancelled || row.expires <= now) throw new PlanError('Cancelled or expired. No deduction was made.')
    if (now < row.created + 15000) throw new PlanError('This meal is not ready yet.')
    db.prepare('UPDATE meals SET collected=? WHERE id=? AND collected IS NULL').run(now, row.id)
    return { order: present({ ...row, collected: now }, now), alreadyPickedUp: false }
  })
}
