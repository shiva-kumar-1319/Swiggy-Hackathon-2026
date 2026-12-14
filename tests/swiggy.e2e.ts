import { expect, test } from '@playwright/test'

test('demo checkout, partner scanner and pickup confirmation', async ({ page, context }) => {
  let collected = false
  const token = 'MMD1.' + 'x'.repeat(43)
  const order = { id: 'DEMO-TEST', meal: 'Rice bowl', unitPrice: 80, quantity: 2, total: 160,
    pickup: 'Hostel lobby', restaurant: 'Test kitchen' }
  await context.route('**/api/swiggy', async route => {
    const body = route.request().postDataJSON()
    const send = (json: object) => route.fulfill({ json })
    switch (body.action) {
      case 'status': return send({ connected: true })
      case 'search': return send({ restaurants: [{ id: 'r', name: order.restaurant, cuisines: [], availabilityStatus: 'OPEN' }] })
      case 'menu': return send({ mode: 'matches', query: 'rice', groups: [{ title: 'Dishes', items: [
        { name: order.meal, offer: 'test', price: 80, inStock: true },
        { name: 'Soup', price: 90, inStock: false },
      ] }] })
      default: return route.abort()
    }
  })
  let active = false, booked = false
  await context.route('**/api/swiggy/plan', async route => {
    const body=route.request().postDataJSON()
    if(body.action==='subscribe') {
      expect(body.amount).toBe(2499)
      active=true
    }
    if(body.action==='book') {
      expect(body).toMatchObject({quantity:2,pickup:order.pickup,expected:80,offer:'test'})
      expect(body).not.toHaveProperty('payment')
      booked=true
    }
    if(body.action==='pickup') {
      expect(body.token).toBe(token)
      const alreadyPickedUp=collected
      collected=true
      return route.fulfill({json:{order,alreadyPickedUp}})
    }
    return route.fulfill({json:{
      wallet:{active,until:active?Date.now()+86400000:0,balance:active?collected?2339:2499:0,held:booked&&!collected?160:0,available:booked?2339:active?2499:0},
      orders:booked?[{...order,expires:Date.now()+1800000,createdAt:Date.now(),step:collected?4:3,
        status:collected?'Picked up':'Ready for pickup',pickupToken:collected?undefined:token}]:[],
      id:body.action==='book'?order.id:undefined
    }})
  })
  await page.goto('/swiggy')
  await page.getByText('MVSR Engineering College', { exact: true }).click()
  await page.getByRole('searchbox').fill('rice')
  await page.getByRole('searchbox').press('Enter')
  await page.getByText(order.restaurant).click()
  await expect(page.getByRole('button', { name: /Soup/ })).toBeDisabled()
  await page.getByText('Book this meal').click()
  await page.getByLabel('Increase quantity').click()
  await page.getByLabel('Pickup point').selectOption(order.pickup)
  await expect(page.getByText('Simulated payment method')).toHaveCount(0)
  await page.getByRole('button',{name:'₹2,499'}).click()
  await page.getByRole('button',{name:'Reserve meal · ₹160'}).click()
  await expect(page.getByText('Verified pickup code')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Pickup QR for order DEMO-TEST' })).toBeVisible()
  const [scanner] = await Promise.all([context.waitForEvent('page'), page.getByText(/Open partner scanner/).click()])
  await scanner.waitForSelector('body[data-hydrated="true"]')
  await scanner.getByLabel('QR code payload').fill(token)
  await scanner.getByText('Verify QR').click()
  await expect(scanner.getByText('Demo pickup confirmed')).toBeVisible()
  await scanner.getByText('Verify QR').click()
  await expect(scanner.getByText(/Already collected/)).toBeVisible()
  await expect(page.getByText(/Pickup confirmed. This QR/)).toBeVisible()
  await expect(page.getByText('Verified pickup code')).toHaveCount(0)
})

test('Swiggy discovery requires a location and an open restaurant, then allows disconnect', async ({ page }) => {
  const actions: string[] = []
  await page.route('**/api/swiggy', async route => {
    const { action, query, addressId, restaurantId } = route.request().postDataJSON()
    actions.push(action)
    if (action === 'status') return route.fulfill({ json: { connected: true } })
    if (action === 'addresses') return route.fulfill({ json: {
      addresses: [{ id: 'a', addressLine: 'Hostel gate' }, { id: 'b', addressLine: 'Library' }],
      pagination: { total: 2, hasMore: false },
    } })
    if (action === 'search' && query === 'thali' && addressId === 'a') return route.fulfill({ json: {
      restaurants: [
        { id: 'r', name: 'Campus Kitchen', cuisines: ['Indian'], distanceKm: 1.2, availabilityStatus: 'OPEN' },
        { id: 's', name: 'Other Kitchen', cuisines: [], availabilityStatus: 'CLOSED' },
      ],
    } })
    if (action === 'menu' && restaurantId === 'r' && addressId === 'a') return route.fulfill({ json: {
      mode: 'categories', groups: [{ title: 'Lunch', items: [{ id: 'i', name: 'Veg thali', price: 85, isVeg: true }] }],
    } })
    if (action === 'disconnect') return route.fulfill({ json: { connected: false } })
    return route.fulfill({ status: 400, json: { error: 'Unexpected action' } })
  })
  await page.goto('/swiggy')
  await page.getByRole('button', { name: 'Show saved addresses' }).click()
  await expect(page.getByText('Hostel gate')).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
  await page.getByText('Hostel gate').click()
  await page.getByRole('searchbox').fill('thali')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('button', { name: /Other Kitchen/ })).toBeDisabled()
  await page.getByRole('button', { name: /Campus Kitchen/ }).click()
  await expect(page.getByText('₹85')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByRole('button', { name: 'Connect Swiggy' })).toBeVisible()
  expect(actions.filter(action => action !== 'status')).toEqual(['addresses', 'search', 'menu', 'disconnect'])
})

test('empty address list allows a typed place, menu, change and local shortcuts', async ({ page }) => {
  const point = { latitude: 17.3, longitude: 78.5 }
  await page.route('**/api/swiggy', async route => {
    const body = route.request().postDataJSON()
    if (body.action === 'status') return route.fulfill({ json: { connected: true } })
    if (body.action === 'addresses') return route.fulfill({ json: {
      addresses: [], pagination: { total: 0, hasMore: false },
    } })
    if (body.action === 'places') {
      expect(body.query).toBe('Campus gate')
      return route.fulfill({ json: { places: [{ label: 'Campus gate, Hyderabad', ...point }] } })
    }
    expect(body).toMatchObject(point)
    expect(body).not.toHaveProperty('addressId')
    if (body.action === 'search') return route.fulfill({ json: {
      restaurants: [{ id: 'r', name: 'Local Kitchen', availabilityStatus: 'OPEN', cuisines: [] }],
    } })
    expect(body).toMatchObject({ action: 'menu', restaurantId: 'r' })
    expect(body).not.toHaveProperty('page')
    const name = body.query === 'paneer' ? 'Kaju Paneer' : body.offset === 10 ? 'Curd rice' : 'Dal rice'
    return route.fulfill({ json: { mode: 'matches', query: body.query,
      hasMore: !body.offset && body.query === 'rice', nextOffset: 10,
      groups: [{ title: 'Meals', items: [{ id: name, name }] }] } })
  })
  await page.goto('/swiggy')
  await page.getByText('Show saved addresses').click()
  await expect(page.getByText(/No saved Swiggy/)).toBeVisible()
  const area = page.getByRole('textbox', { name: 'Area, college or landmark' })
  await area.fill('Campus gate')
  await area.press('Enter')
  await page.getByText('Campus gate, Hyderabad').click()
  await page.getByRole('searchbox').fill('rice')
  await page.getByRole('searchbox').press('Enter')
  await page.getByText('Local Kitchen').click()
  await expect(page.getByText('Dal rice')).toBeVisible()
  await page.getByText('More dishes').click()
  await expect(page.getByText('Curd rice')).toBeVisible()
  await expect(page.getByText('Dal rice')).toBeVisible()
  await page.getByRole('searchbox').fill('paneer')
  await page.getByRole('button', { name: 'Find dishes' }).click()
  await expect(page.getByText('Kaju Paneer')).toBeVisible()
  await expect(page.getByText('Dal rice')).toHaveCount(0)
  await page.getByText(/All restaurants/).click()
  await page.getByRole('button',{name:'Change',exact:true}).click()
  await expect(page.getByText('Local Kitchen')).toHaveCount(0)
  await area.fill('Balapur')
  await page.getByRole('button', { name: 'Find' }).click()
  await page.getByText('Balapur, Hyderabad').click()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.getByRole('button',{name:'Change',exact:true}).click()
  await page.getByText('MVSR Engineering College', { exact: true }).click()
  await expect(page.getByText('MVSR Engineering College, Nadergul')).toBeVisible()
})

test('browser location is optional and only used on request', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'], { origin: 'http://localhost:3000' })
  await context.setGeolocation({ latitude: 17.3, longitude: 78.5 })
  await page.route('**/api/swiggy', async route => {
    const body = route.request().postDataJSON()
    if (body.action === 'status') return route.fulfill({ json: { connected: true } })
    expect(body).toEqual({ action: 'search', query: 'rice', latitude: 17.3, longitude: 78.5 })
    return route.fulfill({ json: { restaurants: [] } })
  })
  await page.goto('/swiggy')
  await page.getByRole('button', { name: 'Use current location' }).click()
  await page.getByRole('searchbox').fill('rice')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByText(/No matching restaurants/)).toBeVisible()
})
