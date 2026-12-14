import { readFileSync } from 'node:fs'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import path from 'node:path'
import { NextResponse } from 'next/server'
import { database, hash, PlanError, secret, type DB } from './store'

import { hosted, publicOrigin } from '../swiggy/hosted'

const origin = hosted ? publicOrigin : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
export function localPost(request: Request) {
  if ((!hosted && !/^http:\/\/localhost(:\d+)?$/.test(origin)) || request.headers.get('host') !== new URL(origin).host ||
      request.headers.get('origin') !== origin || !request.headers.get('content-type')?.startsWith('application/json')) {
    throw new PlanError('Open the demo at ' + origin, 403)
  }
}

export function respond(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
export function failure(error: unknown) {
  return error instanceof PlanError ? respond({ error: error.message }, error.status)
    : respond({ error: 'Could not update the demo. Refresh and try again.' }, 500)
}

const sessionHash = (req: Request) => hash(req.headers.get('cookie')?.match(/(?:^|;\s*)mm_ops=([\w-]+)/)?.[1] || '')
export function operator(req: Request, scanner = false, preview?:DB) {
  if (hosted && !preview) throw new PlanError('Local staff access required.',403)
  const db = preview ?? database()
  const key = scanner && req.headers.get('x-partner-key')
  const row = key ? db.prepare('SELECT id AS scope FROM kitchens WHERE scanner=?').get(hash(key))
    : db.prepare('SELECT scope FROM operators WHERE token=? AND until>?').get(sessionHash(req), Date.now())
  if (!row) throw new PlanError(scanner ? 'Enter a valid delivery key or sign in as staff first.' : 'Please sign in.', 401)
  return String(row.scope)
}

let failures: number[] = []
export function login(db: DB, req: Request, input: { name: string; password: string } | { key: string } | { action:'preview' }) {
  failures = failures.filter(t => t > Date.now() - 60000)
  if (!hosted && failures.length >= 10) throw new PlanError('Too many attempts. Try again in one minute.', 429)
  let scope: string | undefined
  if ('action' in input && input.action==='preview' && hosted) scope='admin'
  else if ('key' in input) {
    const kitchen = db.prepare('SELECT id FROM kitchens WHERE staff=?').get(hash(input.key))
    if (kitchen) scope = String(kitchen.id)
  } else if ('name' in input && !hosted) {
    const admin = JSON.parse(readFileSync(path.join(process.cwd(), '.messmate/admin.json'), 'utf8').replace(/^\uFEFF/, ''))
    if (timingSafeEqual(scryptSync(input.password, admin.salt, 32), Buffer.from(admin.hash, 'hex')) && input.name === admin.name) scope = 'admin'
  }
  if (!scope) {
    if (!hosted) failures.push(Date.now())
    throw new PlanError('Incorrect login details.', 401)
  }
  const token = secret()
  db.prepare('DELETE FROM operators WHERE until<=? OR token=?').run(Date.now(), sessionHash(req))
  db.prepare('INSERT INTO operators VALUES(?,?,?)').run(hash(token),scope,Date.now()+28800000)
  return { scope, token }
}
export function logout(req: Request, db=database()) {
  db.prepare('DELETE FROM operators WHERE token=?').run(sessionHash(req))
  return staffCookie(respond({}), '')
}
export function staffCookie(response: NextResponse, token: string) {
  response.cookies.set('mm_ops',token,{ path:'/api', secure:hosted, httpOnly:true, sameSite:'strict', maxAge:token ? 28800 : 0 })
  return response
}
