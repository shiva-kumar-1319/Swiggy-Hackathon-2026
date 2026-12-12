import { expect, test, type Page, type Route } from '@playwright/test'

const mockUser = {
  id: 'user_e2e',
  phone: '+919876543210',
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

test('student signs up, onboards, subscribes, views menu and rates a meal', async ({ page }) => {
  await mockSupabaseUsers(page)

  await page.route('**/api/subscribe', async (route) => {
    if (route.request().method() === 'PUT') {
      await fulfillJson(route, { success: true, subscription: { id: 'sub_e2e' } })
      return
    }
    await fulfillJson(route, {
      order_id: 'order_e2e',
      amount: 249900,
      plan: { name: 'Pro' },
      user: { id: 'user_e2e', name: 'Esha Student', phone: '+919876543210' }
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

  await page.route('**/api/today-menu*', async (route) => {
    await fulfillJson(route, { error: 'No active subscription found' }, 404)
  })

  await page.route('**/api/ratings', async (route) => {
    await fulfillJson(route, {
      success: true,
      hygiene_score: 4.7,
      meal_name: 'Paneer Butter Masala with Jeera Rice'
    })
  })

  await gotoHydrated(page, '/login')
  await page.locator('#phone').fill('9876543210')

  const otpConsole = page.waitForEvent('console', (message) =>
    message.text().includes('[DEV MODE] OTP for')
  )
  await page.getByRole('button', { name: 'Send OTP' }).click()
  const otpMessage = await otpConsole
  const otp = otpMessage.text().match(/(\d{6})\s*$/)?.[1]
  expect(otp, 'dev OTP should be printed to the console').toBeTruthy()

  for (let index = 0; index < 6; index += 1) {
    await page.getByTestId(`otp-input-${index}`).fill(otp![index])
  }
  await page.getByRole('button', { name: 'Verify & Continue' }).click()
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

  await page.getByRole('link', { name: /Your plan/ }).click()
  await gotoHydrated(page, '/subscribe')
  await expect(page.getByRole('heading', { name: 'Choose Your Plan' })).toBeVisible()
  await page.waitForFunction(() => 'Razorpay' in window)
  await page.getByRole('button', { name: 'Get Pro Plan' }).click()
  await expect(page.getByRole('heading', { name: 'Subscription Activated!' })).toBeVisible()

  await gotoHydrated(page, '/today')
  await expect(page.getByRole('heading', { name: 'Recommended for You' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Paneer Butter Masala with Jeera Rice' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Butter Chicken with Jeera Rice/ })).toHaveCount(0)
  await expect(page.getByText('Arrives in ~25 min').first()).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search dishes or restaurant locations' }).fill('tofu')
  await expect(page.getByText('No matching dishes')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await page.getByRole('button', { name: /Mark as Picked Up/i }).click()
  await page.getByTestId('rating-star-5').click()
  await page.getByRole('button', { name: 'Submit rating' }).click()
  await expect(page.getByText('Rating saved for Paneer Butter Masala with Jeera Rice')).toBeVisible()
  await expect(page.getByText(/Kitchen hygiene score: 4.7/)).toBeVisible()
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
  await expect(page.getByText(/2,499/)).toBeVisible()
})
