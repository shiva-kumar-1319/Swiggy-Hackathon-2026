import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { hosted, pack, unpack } from './hosted'
import { issuer } from './food'
import type { DemoStore } from './demo'

export const randomKey = () => randomBytes(32).toString('base64url')
const tokenSchema = z.object({
  access_token: z.string().min(1), refresh_token: z.string().optional(), expires_in: z.number().positive(),
})
type Tokens = z.infer<typeof tokenSchema>
type Pending = { state: string; verifier: string; clientId: string }
export type Session = { owner: string; until: number } & (
  | { pending: Pending }
  | { tokens: Tokens; refresh?: Promise<void>; demo?: DemoStore }
)

// Local sessions stay in one Next.js process. Hosted sessions use a Secure HttpOnly cookie.
// Keep active sign-ins across Next.js development module reloads within this process.
const runtime = globalThis as typeof globalThis & { messmateSwiggySessions?: Map<string, Session> }
const sessions = runtime.messmateSwiggySessions ??= new Map<string, Session>()
let registration: Promise<string> | undefined
export function sessionFor(key: string) {
  if (hosted) return unpack(key)
  const session = sessions.get(key)
  if (session && session.until > Date.now()) return session
  sessions.delete(key)
}
export function forget(key: string) { sessions.delete(key) }
export function save(session: Session) {
  if (hosted) return pack(session)
  for (const key of sessions.keys()) sessionFor(key)
  if (sessions.size >= 200) throw new Error('Too many local sessions')
  const key = randomKey()
  sessions.set(key, session)
  const timer = setTimeout(() => forget(key), Math.max(0, session.until - Date.now()))
  timer.unref()
  return key
}

async function post(path: 'register' | 'token', body: object) {
  const response = await fetch(issuer + '/auth/' + path, {
    method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Swiggy OAuth failed')
  return response.json()
}

export async function start(owner: string, redirect_uri: string) {
  registration ??= post('register', {
    client_name: 'MessMate', redirect_uris: [redirect_uri], token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope: 'mcp:tools',
  }).then(data => z.string().min(1).parse(data.client_id)).catch(error => {
    registration = undefined
    throw error
  })
  const clientId = await registration
  const state = randomKey()
  const verifier = randomKey()
  const url = new URL('/auth/authorize', issuer)
  url.search = new URLSearchParams({
    response_type: 'code', scope: 'mcp:tools', client_id: clientId, redirect_uri, state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  const key = save({ pending: { state, verifier, clientId }, owner, until: Date.now() + 600000 })
  return { url: url.href, key }
}

export async function exchange(pending: Pending, redirect_uri: string, code: string) {
  return tokenSchema.parse(await post('token', {
    client_id: pending.clientId, grant_type: 'authorization_code', code,
    redirect_uri, code_verifier: pending.verifier,
  }))
}

export async function refresh(session: Extract<Session, { tokens: Tokens }>) {
  const refresh_token = session.tokens.refresh_token
  if (!refresh_token) throw new Error('Sign in again')
  session.refresh ??= post('token', { grant_type: 'refresh_token', refresh_token })
    .then(data => { session.tokens = tokenSchema.parse(data) })
    .finally(() => { session.refresh = undefined })
  return session.refresh
}
