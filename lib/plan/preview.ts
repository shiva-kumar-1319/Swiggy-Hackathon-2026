import { z } from 'zod'
import { openStore, PlanError, type DB } from './store'
import { respond } from './auth'

// A Vercel demo is a disposable workbook for ONE browser. Never load this
// state into the private local database, a Supabase profile or a paid API.
// Restore values with bound parameters. No client SQL, schema or DB files.
const tables = {
  plans:'student,amount,until',
  funding:'student,attempt,amount,created,kind',
  kitchens:'id,name,active,discount,staff,scanner,seen',
  meals:'id,student,attempt,kitchen,meal,photo,quantity,unit,total,pickup,created,expires,token,collected,cancelled',
  overhead:'id,kitchen,day,cost,grams,wasteCost',
  operators:'token,scope,until',
} as const
const rows = z.array(z.array(z.union([z.string().max(2500),z.number().int().min(0).max(1e14),z.null()])).max(16)).max(500)
const stateSchema = z.record(z.enum(Object.keys(tables) as (keyof typeof tables)[]),rows)
export function restore(value:unknown) {
  const db=openStore()
  try {
    if(value==null) return db
    const state=stateSchema.parse(value)
    for (const [name,columns] of Object.entries(tables)) {
      const stmt=db.prepare('INSERT INTO '+name+' ('+columns+') VALUES ('+columns.split(',').map(()=>'?').join(',')+')')
      for(const row of state[name as keyof typeof tables]) {
        if(row.length!==columns.split(',').length) throw new Error()
        stmt.run(...row)
      }
    }
    return db
  } catch {
    db.close()
    throw new PlanError('Invalid demo data in this browser.',400)
  }
}
export function snapshot(db:DB) {
  const entries=Object.entries(tables).map(([name,columns])=>{
    const records=db.prepare('SELECT '+columns+' FROM '+name).all()
    return [name,records.map(row=>columns.split(',').map(c=>row[c]))]
  })
  const state=Object.fromEntries(entries)
  if (!stateSchema.safeParse(state).success || JSON.stringify(state).length>900000) {
    throw new PlanError('This browser demo has reached capacity. Open a new private window for another demo.')
  }
  return state
}

export async function withPreview(req:Request, hosted:boolean, handle:(body:unknown,db?:DB)=>Promise<Response>) {
  const body=await req.json().catch(()=>null)
  if(!hosted) return handle(body)
  const db=restore(body?.snapshot)
  try {
    const response=await handle(body?.command,db)
    if (!response.ok) return response
    const result=respond({ ...await response.json(),snapshot:snapshot(db) })
    const cookie=response.headers.get('set-cookie')
    if(cookie) result.headers.set('set-cookie',cookie)
    return result
  } finally { db.close() }
}
