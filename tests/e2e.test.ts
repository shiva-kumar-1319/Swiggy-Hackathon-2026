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

  await page.route('**/api/subscribe', async (route) => {
    if (route.request().method() === 'PUT') {
      await fulfillJson(route, {
        success: true,
        subscription: {
          id: 'sub_e2e',
          user_id: 'user_e2e',
          plan_type: 'pro',
          status: 'active',
          start_date: '2026-12-01T00:00:00.000Z',
          end_date: '2026-12-31T00:00:00.000Z'
        }
      })
      return
    }
    await fulfillJson(route, {
      order_id: 'order_e2e',
      amount: 249900,
      plan: { name: 'Pro' },
      user: { id: 'user_e2e', name: 'Esha Student', email: 'esha@example.com', phone: null }
    })
  })

  await page.route('https://checkout.razorpay.com/v1/checkout.js', async (route) => {
    await route.fulfill({
      contentType: 'application/javascript',
      body: `
        window.Razorpay = function (options) {
          this.open = function () {
            setTimeout(function () {
              options.handler({
                razorpay_order_id: 'order_e2e',
                razorpay_payment_id: 'pay_e2e',
                razorpay_signature: 'sig_e2e'
              })
            }, 50)
          }
          this.close = function () {}
        }
      `
    })
  })

  await gotoHydrated(page, '/login?mode=signup')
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
  await page.waitForFunction(() => 'Razorpay' in window)
  await page.getByRole('button', { name: 'Get Pro plan' }).click()
  await expect(page.getByRole('heading', { name: 'Subscription activated!' })).toBeVisible()
  await page.getByRole('button', { name: 'Go to dashboard' }).click()
  await page.waitForURL('**/dashboard')

  await gotoHydrated(page, '/today')
  await expect(page.getByRole('heading', { name: 'Recommended for You' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Paneer Butter Masala with Jeera Rice' }).first()).toBeVisible()

  await page.getByRole('searchbox', { name: 'Search for dishes, restaurants or cuisines' }).fill('tofu')
  await expect(page.getByText('No dishes found')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()

  await page.getByRole('button', { name: 'Book' }).first().click()
  await expect(page.getByText('Choose your slot')).toBeVisible()
  await page.getByRole('button', { name: /Confirm Booking/ }).click()
  await expect(page.getByText('Order Confirmed!')).toBeVisible()
  await page.getByRole('button', { name: 'View Order QR' }).click()
  await page.waitForURL(/\/order\//)
  await expect(page.getByText('Order status')).toBeVisible()
})

test('delivery partner marks a batch delivered and admin sees analytics', async ({ page }) => {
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

  await page.route('**/api/analytics', async (route) => {
    await fulfillJson(route, {
      kpis: {
        total_active_subscriptions: 128,
        revenue_today: 2499,
        meals_delivered_today: 64,
        waste_saved_kg: 12.5
      },
      revenue_last_7_days: [
        { date: '2026-12-04', label: 'Fri', revenue: 1200 },
        { date: '2026-12-05', label: 'Sat', revenue: 1800 }
      ],
      hostel_deliveries: [{ hostel_block: 'Block A', meals: 32 }],
      hygiene_trends: [
        {
          restaurant_id: 'rest_1',
          restaurant_name: 'Green Leaf Kitchen',
          official_score: 4.6,
          meal_average: 4.5,
          meal_count: 8,
          score: 4.55,
          trend: -0.05
        }
      ],
      generated_at: '2026-12-10T12:00:00.000Z'
    })
  })

  await gotoHydrated(page, '/partner/delivery')
  await page.getByTestId('qr-manual-input').fill('sub_delivery')
  await page.getByRole('button', { name: 'Verify QR' }).click()
  await expect(page.getByRole('heading', { name: 'Subscription verified' })).toBeVisible()
  await page.getByRole('button', { name: 'Mark meal delivered' }).click()
  await expect(page.getByRole('button', { name: 'Already delivered' })).toBeVisible()

  await gotoHydrated(page, '/admin')
  await expect(page.getByText('Active subscriptions')).toBeVisible()
  await expect(page.getByText('Revenue today')).toBeVisible()
  await expect(page.getByText('₹2,499', { exact: true })).toBeVisible()
})
