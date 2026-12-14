import { expect, test, type Page, type Route } from '@playwright/test'

const mockUser = {
  id: 'user_e2e',
  email: 'esha@example.com',
  phone: null,
  name: null,
  hostel_block: null,
  dietary_pref: null,
  budget_range: null,
  created_at: '2026-01-01T00:00:00.000Z'
}

const completedUser = {
  ...mockUser,
  name: 'Esha Student',
  hostel_block: null,
  dietary_pref: 'veg',
  budget_range: '2000-2500'
}

const mockMeals = [
  {
    id: 'meal_e2e',
    restaurant_id: 'rest_e2e',
    name: 'Paneer Butter Masala with Jeera Rice',
    price: 180,
    created_at: '2026-01-01T00:00:00.000Z',
    cuisine_type: 'North Indian',
    nutrition_info: { calories: 650 },
    time_slots: ['lunch'],
    available_slots: 10,
    max_capacity: 50,
    hygiene_score: 4.8,
    dietary_pref: 'veg',
    image_url: '/images/meals/curry-rice.jpg',
    avg_rating: 4.7,
    rating_count: 186,
    delivery_eta_minutes: 25,
    restaurants: { name: 'Green Leaf Kitchen', address: 'Block A, Campus Food Court' }
  }
]

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS'
}

// Browser Supabase calls need permissive CORS in Playwright route mocks
async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    headers: corsHeaders,
    contentType: 'application/json',
    body: JSON.stringify(body)
  })
}

async function gotoHydrated(page: Page, path: string) {
  await page.goto(path)
  await page.waitForSelector('body[data-hydrated="true"]')
}

async function mockSupabaseUsers(page: Page) {
  await page.route('**/rest/v1/users**', async (route) => {
    const method = route.request().method()
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders })
      return
    }
    if (method === 'PATCH') {
      await fulfillJson(route, completedUser)
      return
    }
    if (method === 'POST') {
      await fulfillJson(route, mockUser, 201)
      return
    }
    await fulfillJson(route, mockUser)
  })
}

test('the main link opens login with both phone and email available', async ({ page }) => {
  await gotoHydrated(page, '/')
  await expect(page).toHaveURL(/\/login$/)
  const methods = page.getByRole('navigation', { name: 'Sign-in method' })
  const phone = methods.getByRole('link', { name: /^Phone( demo)?$/ })
  const email = methods.getByRole('link', { name: 'Email' })
  await expect(phone).toBeVisible()
  await expect(email).toBeVisible()
  await phone.click()
  await expect(page.getByRole('button', { name: /Continue with Swiggy|Get demo OTP/ })).toBeVisible()
  await email.click()
  await expect(page.locator('#email')).toBeVisible()
  await expect(page.locator('#password')).toBeVisible()
  await gotoHydrated(page, '/?method=phone')
  await expect(page).toHaveURL(/\/login\?method=phone$/)
  await expect(phone).toHaveAttribute('aria-current', 'page')
})

test('failed Swiggy connection offers email login and preserves the destination', async ({page})=>{
  await page.route('**/api/swiggy',route=>fulfillJson(route,{error:'Unavailable'},502))
  await page.route('**/auth/v1/token**',async route=>{
    if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:corsHeaders})
    expect(route.request().postDataJSON().email).toBe(completedUser.email)
    await fulfillJson(route,{access_token:'test-login',refresh_token:'test-refresh',expires_in:3600,
      token_type:'bearer',user:{...completedUser,app_metadata:{provider:'email'},user_metadata:{}}})
  })
  await page.route('**/rest/v1/users**',async route=>{
    if(route.request().method()==='OPTIONS') return route.fulfill({status:204,headers:corsHeaders})
    await fulfillJson(route,completedUser)
  })
  await page.route('**/api/swiggy/plan',route=>fulfillJson(route,{wallet:{active:false,until:0},orders:[],campus:[]}))
  await gotoHydrated(page,'/login?method=phone&redirect=%2Forders')
  await page.getByRole('button',{name:'Continue with Swiggy'}).click()
  await expect(page.getByText(/Swiggy sign-in didn’t connect/)).toBeVisible()
  await expect(page.getByRole('link',{name:'Email',exact:true})).toHaveAttribute('aria-current','page')
  await page.locator('#email').fill(completedUser.email)
  await page.locator('#password').fill('test-account-only')
  await page.getByRole('button',{name:'Log in',exact:true}).click()
  await page.waitForURL('**/orders')
})

test('student signs up, onboards, subscribes and books a meal', async ({ page }) => {
  await mockSupabaseUsers(page)

  await page.route('**/auth/v1/signup*', async (route) => {
    await fulfillJson(route, {
      access_token: 'e2e-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'e2e-refresh-token',
      user: {
        id: 'user_e2e',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'esha@example.com',
        phone: null,
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: '2026-01-01T00:00:00.000Z'
      }
    })
  })

  await page.route('**/rest/v1/meals**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders })
      return
    }
    await fulfillJson(route, mockMeals)
  })

  let active = false
  await page.route('**/api/swiggy/plan',async route=>{
    const body=route.request().postDataJSON()
    if(body.action==='subscribe') {expect(body.amount).toBe(2499);active=true}
    const booked=body.action==='book'
    if(booked) expect(body.offer).toMatch(/^campus:/)
    await fulfillJson(route,{
      wallet:{active,available:active?2499:0,balance:active?2499:0,held:0,until:active?Date.now()+86400000:0},
      orders:booked?[{id:'MM-TEST',meal:mockMeals[0].name,quantity:1,total:180,step:0,status:'Reserved',expires:Date.now()+1800000,createdAt:Date.now()}]:[],
      id:booked?'MM-TEST':undefined
    })
  })

  await gotoHydrated(page, '/login?mode=signup')
  await expect(page.getByRole('heading',{name:'Log in with your phone'})).toBeVisible()
  await page.getByRole('link',{name:'Email',exact:true}).click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await page.locator('#email').fill('esha@example.com')
  await page.locator('#password').fill('correct-horse-9')
  await page.locator('#confirm-password').fill('correct-horse-9')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.waitForURL('**/onboarding')

  await expect(page.getByText('Hostel Block')).toHaveCount(0)
  await page.locator('#name').fill('Esha Student')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByTestId('dietary-option-veg').click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Budget Range' })).toBeVisible()
  await page.getByTestId('budget-option-2000-2500').click()
  await page.getByRole('button', { name: 'Complete Setup' }).click()

  await page.waitForURL('**/dashboard')
  await expect(page.getByRole('heading', { name: /Hi, Esha Student/ })).toBeVisible()

  await gotoHydrated(page, '/subscribe')
  await expect(page.getByRole('heading', { name: 'Choose your plan' })).toBeVisible()
  await page.getByRole('button',{name:'Choose plan'}).click()
  await page.getByRole('button',{name:'₹2,499'}).click()
  await expect(page.getByText('₹2,499 available')).toBeVisible()
  await gotoHydrated(page, '/today')
  await expect(page.getByRole('banner').getByText('MVSR Engineering College', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Recommended for You' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Paneer Butter Masala with Jeera Rice' }).first()).toBeVisible()

  await page.getByRole('searchbox', { name: 'Search for dishes, restaurants or cuisines' }).fill('tofu')
  await expect(page.getByText('No dishes found')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()

  await page.getByRole('button', { name: 'Book' }).first().click()
  await expect(page.getByText('Review booking')).toBeVisible()
  await page.getByRole('button',{name:/Reserve meal/}).click()
  await expect(page.getByRole('heading',{name:'Track order'})).toBeVisible()
})

test('delivery partner marks a batch delivered and admin analytics require sign-in', async ({ page }) => {
  await page.route('**/api/subscriptions/sub_delivery', async (route) => {
    if (route.request().method() === 'PATCH') {
      const body = route.request().postDataJSON() as { status: string }
      await fulfillJson(route, {
        success: true,
        subscription: {
          id: 'sub_delivery',
          user_id: 'user_e2e',
          plan_type: 'pro',
          status: body.status,
          start_date: '2026-12-01',
          end_date: '2026-12-31'
        }
      })
      return
    }

    await fulfillJson(route, {
      subscription: {
        id: 'sub_delivery',
        user_id: 'user_e2e',
        plan_type: 'pro',
        status: 'picked_up',
        start_date: '2026-12-01',
        end_date: '2026-12-31'
      }
    })
  })

  await gotoHydrated(page, '/partner/delivery')
  await page.getByTestId('qr-manual-input').fill('sub_delivery')
  await page.getByRole('button', { name: 'Verify QR' }).click()
  await expect(page.getByRole('heading', { name: 'Subscription verified' })).toBeVisible()
  await page.getByRole('button', { name: 'Mark meal delivered' }).click()
  await expect(page.getByRole('button', { name: 'Already delivered' })).toBeVisible()

  await gotoHydrated(page, '/admin')
  await expect(page.getByRole('heading',{name:'Admin sign in'})).toBeVisible()
  await expect(page.getByText('Meal sales')).toHaveCount(0)
})
