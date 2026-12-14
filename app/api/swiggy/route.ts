import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/apiAuth'
import { actionSchema, browseFood, ExpiredSession } from '@/lib/swiggy/food'
import { findPlaces } from '@/lib/swiggy/places'
import { exchange, forget, refresh, save, sessionFor, start } from '@/lib/swiggy/oauth'
import { newStore, withOffers } from '@/lib/swiggy/demo'

import { awaitingApproval } from '@/lib/swiggy/availability'
import { hosted, hostedMenu, publicOrigin, swiggyCookie } from '@/lib/swiggy/hosted'

const origin = hosted ? publicOrigin : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
const path = '/api/swiggy'
const callback = origin + path
const cookie = swiggyCookie
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }

function allowed(request: NextRequest) {
  return (hosted || /^http:\/\/localhost(:\d+)?$/.test(origin)) && request.headers.get('host') === new URL(origin).host
}
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers })
}
function setSession(response: NextResponse, value = '', maxAge = 0) {
  response.cookies.set(cookie, value, { httpOnly: true, secure: hosted, sameSite: 'lax', path: hosted ? '/' : path, maxAge })
  return response
}
function expired() {
  return setSession(reply({ error: 'Your Swiggy session ended. Connect again.' }, 401))
}

// Only Swiggy's top-level OAuth redirect uses GET. Do not render or log the code.
export async function GET(request: NextRequest) {
  if (!allowed(request)) return reply({ error: 'Open the official MessMate site.' }, 403)
  const params = request.nextUrl.searchParams
  const key = request.cookies.get(cookie)?.value ?? ''
  const session = sessionFor(key)
  const redirect = (status: string) => NextResponse.redirect(origin + '/swiggy?auth=' + status, { status: 303, headers })
  if (!session || !('pending' in session) || session.pending.state !== params.get('state')) {
    return redirect('invalid')
  }
  forget(key)
  const code = params.get('code')
  if (!code || params.has('error')) return setSession(redirect('cancelled'))
  try {
    const tokens = await exchange(session.pending, callback, code)
    const ttl = Math.min(tokens.expires_in, 3600)
    const newKey = save({ owner: session.owner, tokens: hosted ? { access_token:tokens.access_token, expires_in:ttl } : tokens, until: Date.now() + ttl * 1000 })
    return setSession(redirect('connected'), newKey, ttl)
  } catch {
    return setSession(redirect('failed'))
  }
}

export async function POST(request: NextRequest) {
  if (!allowed(request) || request.headers.get('origin') !== origin ||
      !request.headers.get('content-type')?.startsWith('application/json')) {
    return reply({ error: 'Open MessMate at ' + origin + '/swiggy to connect Swiggy.' }, 403)
  }
  const parsed = actionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return reply({ error: 'Check your location and search details.' }, 400)
  const input = parsed.data
  const key = request.cookies.get(cookie)?.value ?? ''
  if (input.action === 'disconnect') {
    forget(key)
    return setSession(reply({ connected: false }))
  }

  // Allow standalone testing on localhost. Bind signed-in students to their verified account.
  let owner = 'local-preview'
  if (request.headers.has('authorization')) {
    try { owner = (await requireUser(request)).user.id }
    catch { return reply({ error: 'Sign in to MessMate again to continue.' }, 401) }
  }
  const session = sessionFor(key)
  if (input.action === 'status') {
    if (!session || session.owner !== owner || !('tokens' in session)) return reply({ connected: false })
    return reply({ connected: true })
  }
  if (input.action === 'connect') {
    if (awaitingApproval) return reply({ error:'Swiggy sign-in requires production domain approval.' },403)
    try {
      const result = await start(owner, callback)
      forget(key)
      return setSession(reply({ url: result.url }), result.key, 600)
    } catch {
      return reply({ error: 'Swiggy registration failed. Check your connection and try again.' }, 502)
    }
  }
  if (!session || session.owner !== owner || !('tokens' in session)) return expired()
  const demo = session.demo ??= newStore()
  if (input.action === 'places') {
    try {
      return reply({ places: await findPlaces(input.query) })
    } catch {
      return reply({ error: 'Place search is unavailable. Try a campus shortcut, current location or a saved address.' }, 502)
    }
  }
  const token = session.tokens.access_token
  const browse = async (accessToken: string) => {
    const result = await browseFood(accessToken, input)
    if (hosted) return reply(input.action==='menu' && 'groups' in result ? hostedMenu(result,input.restaurantId,accessToken) : result)
    return reply(withOffers(demo, result, input.action === 'menu' ? input.restaurantId : undefined))
  }
  try {
    try {
      return await browse(token)
    } catch (error) {
      if (!(error instanceof ExpiredSession)) throw error
      try {
        if (session.tokens.access_token === token) await refresh(session)
      } catch { throw new ExpiredSession() }
      return await browse(session.tokens.access_token)
    }
  } catch (error) {
    if (error instanceof ExpiredSession) {
      forget(key)
      return expired()
    }
    const message = input.action === 'menu'
      ? 'Swiggy could not load dishes at this restaurant. Try again or choose another restaurant.'
      : input.action === 'addresses' ? 'Saved addresses are unavailable. Try searching an area instead.'
        : 'Restaurant search is unavailable. Try again in a moment.'
    return reply({ error: message }, 502)
  }
}
