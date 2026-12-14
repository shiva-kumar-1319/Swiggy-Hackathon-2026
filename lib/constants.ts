import type { DietaryPreference } from './types/meal'
import type { MealSlotId, Order, OrderStatus } from './types/order'

export const APP_NAME = 'MessMate'
export const CAMPUS_NAME = 'MVSR Engineering College'
export const DEFAULT_PICKUP_LOCATION = 'A-Block Lobby'

export const BLUR_DATA_URL =
  'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4IiBoZWlnaHQ9IjgiPjxyZWN0IHdpZHRoPSI4IiBoZWlnaHQ9IjgiIGZpbGw9IiNmM2U4ZGMiLz48L3N2Zz4='

export const FALLBACK_MEAL_IMAGE =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80'

export const UNSPLASH_MEALS = {
  thali:
    'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80',
  paneer:
    'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80',
  butterChicken:
    'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80',
  biryani:
    'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80',
  dosa:
    'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80',
  salad:
    'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80',
  buddhaBowl:
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80',
  grilledChicken:
    'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=900&q=80',
  noodles:
    'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=80',
  friedRice:
    'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80',
  chickpea:
    'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80',
  idli:
    'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=900&q=80',
  wrap:
    'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=900&q=80',
  fishCurry:
    'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=900&q=80',
  quinoa:
    'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=80',
  avocado:
    'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&q=80',
  chickenSalad:
    'https://images.unsplash.com/photo-1547496502-affa22d38842?auto=format&fit=crop&w=900&q=80',
  khichdi:
    'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80',
} as const

export interface MealCategory {
  id: 'all' | DietaryPreference
  label: string
  emoji: string
}

export const MEAL_CATEGORIES: readonly MealCategory[] = [
  { id: 'all', label: 'All', emoji: '🍽️' },
  { id: 'veg', label: 'Veg', emoji: '🟢' },
  { id: 'non_veg', label: 'Non-Veg', emoji: '🍗' },
  { id: 'vegan', label: 'Vegan', emoji: '🟣' },
] as const

export interface MealSlot {
  id: MealSlotId
  label: string
  window: string
  pickupTime: string
  cutoff: string
}

export const MEAL_SLOTS: readonly MealSlot[] = [
  {
    id: 'lunch',
    label: 'Lunch',
    window: '12:00 – 2:00 PM',
    pickupTime: 'Today, 12:30 PM',
    cutoff: 'Order before 11:15 AM',
  },
  {
    id: 'dinner',
    label: 'Dinner',
    window: '7:00 – 9:00 PM',
    pickupTime: 'Today, 7:30 PM',
    cutoff: 'Order before 6:15 PM',
  },
] as const

export const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    label: string
    badgeClass: string
    dotClass: string
    step: number
  }
> = {
  booked: {
    label: 'Booked',
    badgeClass: 'border-orange-100 bg-orange-50 text-swiggy-dark',
    dotClass: 'bg-swiggy',
    step: 0,
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'border-amber-100 bg-amber-50 text-amber-700',
    dotClass: 'bg-amber-500',
    step: 1,
  },
  ready: {
    label: 'Ready',
    badgeClass: 'border-green-100 bg-green-50 text-veg',
    dotClass: 'bg-veg',
    step: 2,
  },
  picked_up: {
    label: 'Picked Up',
    badgeClass: 'border-gray-200 bg-gray-100 text-gray-500',
    dotClass: 'bg-gray-400',
    step: 3,
  },
}

export const ORDER_STATUS_STEPS = ['Booked', 'Preparing', 'Ready', 'Picked Up'] as const

export const DIET_META: Record<
  DietaryPreference,
  { label: string; emoji: string; dotClass: string; badgeClass: string }
> = {
  veg: {
    label: 'Veg',
    emoji: '🥗',
    dotClass: 'bg-veg',
    badgeClass: 'border-green-200 bg-green-50 text-green-700',
  },
  non_veg: {
    label: 'Non-Veg',
    emoji: '🍗',
    dotClass: 'bg-non-veg',
    badgeClass: 'border-red-200 bg-red-50 text-non-veg',
  },
  vegan: {
    label: 'Vegan',
    emoji: '🌱',
    dotClass: 'bg-vegan',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-700',
  },
}

export function resolvePickupLocation(hostelBlock?: string | null): string {
  if (!hostelBlock) return DEFAULT_PICKUP_LOCATION
  const trimmed = hostelBlock.trim()
  if (!trimmed) return DEFAULT_PICKUP_LOCATION
  if (/\blobby\b/i.test(trimmed)) return trimmed
  return `${trimmed} Lobby`
}

export function formatRupees(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

export function todayAt(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.toISOString()
}

export interface DemoStudent {
  id: string
  name: string
  phone: string
  block: string
  dietaryPref: DietaryPreference
  plan: 'basic' | 'pro' | 'gym'
  mealsThisMonth: number
  status: 'active' | 'paused' | 'expired'
}

export const DEMO_STUDENTS: readonly DemoStudent[] = [
  { id: 'MMS-1042', name: 'Aarav Mehta', phone: '+91 98110 24531', block: 'Block A', dietaryPref: 'veg', plan: 'pro', mealsThisMonth: 42, status: 'active' },
  { id: 'MMS-1043', name: 'Priya Sharma', phone: '+91 99103 55218', block: 'Block B', dietaryPref: 'vegan', plan: 'gym', mealsThisMonth: 38, status: 'active' },
  { id: 'MMS-1044', name: 'Rohan Verma', phone: '+91 98992 71403', block: 'Block C', dietaryPref: 'non_veg', plan: 'pro', mealsThisMonth: 36, status: 'active' },
  { id: 'MMS-1045', name: 'Ananya Iyer', phone: '+91 98718 60024', block: 'Block B', dietaryPref: 'veg', plan: 'basic', mealsThisMonth: 28, status: 'active' },
  { id: 'MMS-1046', name: 'Kabir Singh', phone: '+91 97015 44390', block: 'Block A', dietaryPref: 'non_veg', plan: 'gym', mealsThisMonth: 44, status: 'active' },
  { id: 'MMS-1047', name: 'Sneha Nair', phone: '+91 96548 11732', block: 'Block D', dietaryPref: 'vegan', plan: 'pro', mealsThisMonth: 31, status: 'paused' },
  { id: 'MMS-1048', name: 'Dev Patel', phone: '+91 98186 32975', block: 'Block C', dietaryPref: 'veg', plan: 'basic', mealsThisMonth: 22, status: 'active' },
  { id: 'MMS-1049', name: 'Isha Gupta', phone: '+91 99877 21540', block: 'Block A', dietaryPref: 'non_veg', plan: 'pro', mealsThisMonth: 39, status: 'expired' },
] as const

export const DEMO_ORDERS: readonly Order[] = [
  {
    id: 'MM-1042',
    mealId: 'demo-paneer-rice',
    mealName: 'Paneer Butter Masala with Jeera Rice',
    imageUrl: UNSPLASH_MEALS.paneer,
    dietaryPref: 'veg',
    restaurantName: 'Green Leaf Kitchen',
    quantity: 1,
    unitPrice: 180,
    totalPrice: 180,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'A-Block Lobby',
    status: 'preparing',
    studentName: 'Aarav Mehta',
    studentPhone: '+91 98110 24531',
    createdAt: todayAt('09:12'),
    timeLabel: '9:12 AM',
  },
  {
    id: 'MM-1043',
    mealId: 'demo-quinoa-buddha-bowl',
    mealName: 'Quinoa Buddha Bowl',
    imageUrl: UNSPLASH_MEALS.buddhaBowl,
    dietaryPref: 'vegan',
    restaurantName: 'Healthy Bowl Co.',
    quantity: 1,
    unitPrice: 220,
    totalPrice: 220,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'B-Block Lobby',
    status: 'ready',
    studentName: 'Priya Sharma',
    studentPhone: '+91 99103 55218',
    createdAt: todayAt('09:18'),
    timeLabel: '9:18 AM',
  },
  {
    id: 'MM-1044',
    mealId: 'demo-butter-chicken',
    mealName: 'Butter Chicken with Jeera Rice',
    imageUrl: UNSPLASH_MEALS.butterChicken,
    dietaryPref: 'non_veg',
    restaurantName: 'Green Leaf Kitchen',
    quantity: 1,
    unitPrice: 240,
    totalPrice: 240,
    slot: 'dinner',
    pickupTime: 'Today, 7:30 PM',
    pickupLocation: 'C-Block Lobby',
    status: 'booked',
    studentName: 'Rohan Verma',
    studentPhone: '+91 98992 71403',
    createdAt: todayAt('09:24'),
    timeLabel: '9:24 AM',
  },
  {
    id: 'MM-1045',
    mealId: 'demo-masala-dosa',
    mealName: 'Masala Dosa with Sambar & Chutney',
    imageUrl: UNSPLASH_MEALS.dosa,
    dietaryPref: 'veg',
    restaurantName: 'Spice Route',
    quantity: 2,
    unitPrice: 120,
    totalPrice: 240,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'B-Block Lobby',
    status: 'booked',
    studentName: 'Ananya Iyer',
    studentPhone: '+91 98718 60024',
    createdAt: todayAt('09:31'),
    timeLabel: '9:31 AM',
  },
  {
    id: 'MM-1046',
    mealId: 'demo-chicken-biryani',
    mealName: 'Chicken Dum Biryani',
    imageUrl: UNSPLASH_MEALS.biryani,
    dietaryPref: 'non_veg',
    restaurantName: 'Spice Route',
    quantity: 1,
    unitPrice: 240,
    totalPrice: 240,
    slot: 'dinner',
    pickupTime: 'Today, 7:30 PM',
    pickupLocation: 'A-Block Lobby',
    status: 'preparing',
    studentName: 'Kabir Singh',
    studentPhone: '+91 97015 44390',
    createdAt: todayAt('09:42'),
    timeLabel: '9:42 AM',
  },
  {
    id: 'MM-1047',
    mealId: 'demo-tofu-stir-fry',
    mealName: 'Tofu Stir-Fry Protein Bowl',
    imageUrl: UNSPLASH_MEALS.quinoa,
    dietaryPref: 'vegan',
    restaurantName: 'Healthy Bowl Co.',
    quantity: 1,
    unitPrice: 210,
    totalPrice: 210,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'D-Block Lobby',
    status: 'ready',
    studentName: 'Sneha Nair',
    studentPhone: '+91 96548 11732',
    createdAt: todayAt('09:48'),
    timeLabel: '9:48 AM',
  },
  {
    id: 'MM-1048',
    mealId: 'demo-chole-bhature',
    mealName: 'Chole Bhature',
    imageUrl: UNSPLASH_MEALS.thali,
    dietaryPref: 'veg',
    restaurantName: 'Green Leaf Kitchen',
    quantity: 1,
    unitPrice: 140,
    totalPrice: 140,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'C-Block Lobby',
    status: 'booked',
    studentName: 'Dev Patel',
    studentPhone: '+91 98186 32975',
    createdAt: todayAt('09:55'),
    timeLabel: '9:55 AM',
  },
  {
    id: 'MM-1049',
    mealId: 'demo-grilled-chicken-salad',
    mealName: 'Grilled Chicken Salad Bowl',
    imageUrl: UNSPLASH_MEALS.grilledChicken,
    dietaryPref: 'non_veg',
    restaurantName: 'Healthy Bowl Co.',
    quantity: 1,
    unitPrice: 250,
    totalPrice: 250,
    slot: 'lunch',
    pickupTime: 'Today, 12:30 PM',
    pickupLocation: 'A-Block Lobby',
    status: 'picked_up',
    studentName: 'Isha Gupta',
    studentPhone: '+91 99877 21540',
    createdAt: todayAt('08:58'),
    timeLabel: '8:58 AM',
  },
] as const

export const DEMO_REVENUE_SERIES = [
  { label: '6 Dec', revenue: 8200 },
  { label: '7 Dec', revenue: 10600 },
  { label: '8 Dec', revenue: 9400 },
  { label: '9 Dec', revenue: 12800 },
  { label: '10 Dec', revenue: 11500 },
  { label: '11 Dec', revenue: 14200 },
  { label: 'Today', revenue: 16850 },
] as const

export const DEMO_HOSTEL_DELIVERIES = [
  { hostel_block: 'Block A', meals: 46 },
  { hostel_block: 'Block B', meals: 38 },
  { hostel_block: 'Block C', meals: 31 },
  { hostel_block: 'Block D', meals: 24 },
] as const

export const DEMO_WASTE_KG = 2.5
export const DEMO_WASTE_DELTA_KG = -0.5
export const WASTE_ALERT_THRESHOLD_KG = 5
