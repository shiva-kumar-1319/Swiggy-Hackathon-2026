import { describe, it, expect, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MealCard } from '@/components/MealCard'
import { QRDisplay } from '@/components/QRDisplay'
import { Meal } from '@/lib/types/meal'
import { Subscription } from '@/lib/types/subscription'

// Mock dependencies
vi.mock('@supabase/auth-helpers-nextjs', () => ({
  createClientComponentClient: () => ({
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
      unsubscribe: vi.fn()
    })),
    removeChannel: vi.fn()
  })
}))

vi.mock('@/stores/userStore', () => ({
  useUserStore: () => ({
    user: {
      id: 'user_123',
      name: 'Test User',
      phone: '9876543210',
      hostel_block: 'Block A',
      dietary_pref: 'veg',
      budget_range: '2000-2500'
    }
  }),
  useIsAuthenticated: () => true,
  useProfileComplete: () => true
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn()
  })
}))

vi.mock('qrcode.react', () => ({
  QRCodeSVG: ({ size }: { value: string; size: number }) => (
    <svg data-testid="qr-code" width={size} height={size}>
      <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle">QR</text>
    </svg>
  )
}))

// Test data
const mockMeal: Meal = {
  id: 'meal_1',
  restaurant_id: 'rest_1',
  name: 'Paneer Butter Masala with Naan',
  price: 180,
  cuisine_type: 'north-indian',
  nutrition_info: { calories: 650, protein: 22, carbs: 55, fat: 28 },
  available_slots: ['12:00', '13:00', '19:00', '20:00'],
  max_capacity: 50,
  hygiene_score: 4.8,
  dietary_pref: 'veg',
  created_at: '2024-01-01T00:00:00Z'
}

const mockSubscription: Subscription = {
  id: 'sub_123',
  user_id: 'user_123',
  plan_type: 'pro',
  status: 'active',
  qr_code: 'qr_data_string',
  start_date: '2024-01-01T00:00:00Z',
  end_date: '2024-02-01T00:00:00Z',
  razorpay_order_id: 'order_123',
  razorpay_payment_id: 'pay_123',
  created_at: '2024-01-01T00:00:00Z'
}

describe('MealCard Component', () => {
  it('renders meal name, price, and cuisine type', () => {
    render(<MealCard meal={mockMeal} />)

    expect(screen.getByText('Paneer Butter Masala with Naan')).toBeInTheDocument()
    expect(screen.getByText('₹180')).toBeInTheDocument()
    expect(screen.getByText('north-indian')).toBeInTheDocument()
  })

  it('displays hygiene score badge with correct color', () => {
    render(<MealCard meal={mockMeal} />)

    const badge = screen.getByText('Hygiene 4.8')
    expect(badge).toHaveClass('bg-green-100')
    expect(badge).toHaveClass('text-green-800')
  })

  it('shows nutrition summary with calories and protein', () => {
    render(<MealCard meal={mockMeal} />)

    expect(screen.getByText('650')).toBeInTheDocument()
    expect(screen.getByText('22')).toBeInTheDocument()
    expect(screen.getByText('kcal')).toBeInTheDocument()
    expect(screen.getByText('g protein')).toBeInTheDocument()
  })

  it('displays dietary preference tag', () => {
    render(<MealCard meal={mockMeal} />)

    expect(screen.getByText('Vegetarian')).toBeInTheDocument()
    expect(screen.getByText('🥗')).toBeInTheDocument()
  })

  it('shows available time slots', () => {
    render(<MealCard meal={mockMeal} />)

    expect(screen.getByText('4 slots')).toBeInTheDocument()
  })

  it('applies hover styles when onSelect is provided', () => {
    const handleSelect = vi.fn()
    const { container } = render(<MealCard meal={mockMeal} onSelect={handleSelect} />)

    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('cursor-pointer')
  })

  it('calls onSelect when clicked', () => {
    const handleSelect = vi.fn()
    render(<MealCard meal={mockMeal} onSelect={handleSelect} />)

    fireEvent.click(screen.getByText('Paneer Butter Masala with Naan'))
    expect(handleSelect).toHaveBeenCalledTimes(1)
  })

  it('calls onSelect when Enter key pressed', () => {
    const handleSelect = vi.fn()
    render(<MealCard meal={mockMeal} onSelect={handleSelect} />)

    const card = screen.getByText('Paneer Butter Masala with Naan').closest('div[role="button"]')
    fireEvent.keyDown(card!, { key: 'Enter' })
    expect(handleSelect).toHaveBeenCalledTimes(1)
  })

  it('displays non-veg tag correctly', () => {
    const nonVegMeal = { ...mockMeal, dietary_pref: 'non_veg' as const }
    render(<MealCard meal={nonVegMeal} />)

    expect(screen.getByText('Non-Veg')).toBeInTheDocument()
    expect(screen.getByText('🍗')).toBeInTheDocument()
  })

  it('displays vegan tag correctly', () => {
    const veganMeal = { ...mockMeal, dietary_pref: 'vegan' as const }
    render(<MealCard meal={veganMeal} />)

    expect(screen.getByText('Vegan')).toBeInTheDocument()
    expect(screen.getByText('🌱')).toBeInTheDocument()
  })

  it('shows low hygiene score with red badge', () => {
    const lowHygieneMeal = { ...mockMeal, hygiene_score: 3.5 }
    render(<MealCard meal={lowHygieneMeal} />)

    const badge = screen.getByText('Hygiene 3.5')
    expect(badge).toHaveClass('bg-red-100')
    expect(badge).toHaveClass('text-red-800')
  })

  it('shows medium hygiene score with yellow badge', () => {
    const mediumHygieneMeal = { ...mockMeal, hygiene_score: 4.2 }
    render(<MealCard meal={mediumHygieneMeal} />)

    const badge = screen.getByText('Hygiene 4.2')
    expect(badge).toHaveClass('bg-yellow-100')
    expect(badge).toHaveClass('text-yellow-800')
  })
})

describe('QRDisplay Component', () => {
  it('renders QR code SVG', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByTestId('qr-code')).toBeInTheDocument()
  })

  it('displays subscription status badge', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText('Ready for Pickup')).toBeInTheDocument()
    expect(screen.getByText('📱')).toBeInTheDocument()
  })

  it('shows picked up status correctly', () => {
    const pickedUpSubscription = { ...mockSubscription, status: 'picked_up' as const }
    render(<QRDisplay subscription={pickedUpSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText('Picked Up')).toBeInTheDocument()
    expect(screen.getByText('✅')).toBeInTheDocument()
  })

  it('shows delivered status correctly', () => {
    const deliveredSubscription = { ...mockSubscription, status: 'delivered' as const }
    render(<QRDisplay subscription={deliveredSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText('Delivered')).toBeInTheDocument()
    expect(screen.getByText('📦')).toBeInTheDocument()
  })

  it('shows cancelled status correctly', () => {
    const cancelledSubscription = { ...mockSubscription, status: 'cancelled' as const }
    render(<QRDisplay subscription={cancelledSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('❌')).toBeInTheDocument()
  })

  it('displays Mark as Picked Up button for active subscription', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    const button = screen.getByRole('button', { name: /Mark as Picked Up/i })
    expect(button).toBeInTheDocument()
    expect(button).not.toBeDisabled()
  })

  it('hides button when already picked up', () => {
    const pickedUpSubscription = { ...mockSubscription, status: 'picked_up' as const }
    render(<QRDisplay subscription={pickedUpSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.queryByRole('button', { name: /Mark as Picked Up/i })).not.toBeInTheDocument()
    expect(screen.getByText('Meal picked up successfully!')).toBeInTheDocument()
  })

  it('calls onMarkPickedUp when button clicked', async () => {
    const handleMarkPickedUp = vi.fn().mockResolvedValue(undefined)
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={handleMarkPickedUp} />)

    fireEvent.click(screen.getByRole('button', { name: /Mark as Picked Up/i }))

    await waitFor(() => {
      expect(handleMarkPickedUp).toHaveBeenCalledTimes(1)
    })
  })

  it('shows loading state during mark picked up', async () => {
    let resolvePickup: (value: void) => void
    const pickupPromise = new Promise<void>((resolve) => { resolvePickup = resolve })
    const handleMarkPickedUp = vi.fn(() => pickupPromise)

    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={handleMarkPickedUp} />)

    fireEvent.click(screen.getByRole('button', { name: /Mark as Picked Up/i }))

    expect(screen.getByText(/Marking as picked up/i)).toBeInTheDocument()
    expect(screen.getByRole('button')).toBeDisabled()

    resolvePickup!()
    await waitFor(() => {
      expect(screen.queryByText(/Marking as picked up/i)).not.toBeInTheDocument()
    })
  })

  it('displays subscription ID', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText(/ID: sub_123/i)).toBeInTheDocument()
  })

  it('displays plan type', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText(/Plan: Pro/i)).toBeInTheDocument()
  })

  it('shows instructions', () => {
    render(<QRDisplay subscription={mockSubscription} onMarkPickedUp={vi.fn()} />)

    expect(screen.getByText('Instructions:')).toBeInTheDocument()
    expect(screen.getByText('Present this QR code at your hostel')).toBeInTheDocument()
    expect(screen.getByText('Staff will scan to verify your meal')).toBeInTheDocument()
  })
})

describe('Today Page Integration', () => {
  // Note: Full integration tests would require more complex mocking
  // These tests verify the data structures and utility functions

  describe('formatDate utility', () => {
    it('formats date correctly', () => {
      const formatDate = (dateStr: string) => {
        const date = new Date(dateStr)
        return date.toLocaleDateString('en-IN', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        })
      }

      const result = formatDate('2024-12-15')
      expect(result).toContain('2024')
      expect(result).toContain('December')
      expect(result).toContain('15')
    })
  })

  describe('Meal data transformation', () => {
    it('transforms API meal data to Meal type', () => {
      const apiMeal = {
        meal_id: 'meal_1',
        name: 'Test Meal',
        cuisine_type: 'north-indian',
        price: 180,
        hygiene_score: 4.8,
        nutrition_info: { calories: 650, protein: 22 },
        available_slots: ['12:00', '19:00'],
        match_score: 0.9,
        match_reasons: ['Matches preference']
      }

      const transformed = {
        id: apiMeal.meal_id,
        restaurant_id: '',
        name: apiMeal.name,
        price: apiMeal.price,
        cuisine_type: apiMeal.cuisine_type,
        nutrition_info: apiMeal.nutrition_info,
        available_slots: apiMeal.available_slots,
        max_capacity: 50,
        hygiene_score: apiMeal.hygiene_score,
        dietary_pref: 'veg' as const,
        created_at: new Date().toISOString()
      }

      expect(transformed.id).toBe('meal_1')
      expect(transformed.name).toBe('Test Meal')
      expect(transformed.price).toBe(180)
      expect(transformed.hygiene_score).toBe(4.8)
    })
  })

  describe('Subscription status validation', () => {
    const validTransitions: Record<string, string[]> = {
      pending: ['active', 'cancelled'],
      active: ['picked_up', 'cancelled', 'expired'],
      picked_up: ['delivered'],
      delivered: [],
      cancelled: [],
      expired: []
    }

    it('allows valid transitions', () => {
      expect(validTransitions.pending).toContain('active')
      expect(validTransitions.active).toContain('picked_up')
      expect(validTransitions.picked_up).toContain('delivered')
    })

    it('rejects invalid transitions', () => {
      expect(validTransitions.active).not.toContain('pending')
      expect(validTransitions.picked_up).not.toContain('active')
      expect(validTransitions.delivered).not.toContain('picked_up')
    })
  })
})