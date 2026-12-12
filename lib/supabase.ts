import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: false
  }
})

export type User = {
  id: string
  email?: string | null
  phone: string | null
  name: string | null
  hostel_block: string | null
  dietary_pref: string | null
  budget_range: string | null
  created_at: string
}

export type Subscription = {
  id: string
  user_id: string
  plan_type: string
  status: string
  qr_code: string | null
  start_date: string | null
  end_date: string | null
  created_at: string
}

export type Meal = {
  id: string
  restaurant_id: string
  name: string
  price: number
  cuisine_type: string | null
  nutrition_info: Record<string, unknown> | null
  available_slots: number
  time_slots: string[]
  max_capacity: number
  hygiene_score: number
  dietary_pref: 'veg' | 'non_veg' | 'vegan'
  image_url: string
  avg_rating: number
  rating_count: number
  delivery_eta_minutes: number
  created_at: string
}

export type MealRating = {
  id: string
  meal_id: string
  user_id: string
  rating: number
  feedback: string | null
  created_at: string
}

export type DeliveryBatch = {
  id: string
  hostel_block: string
  meal_ids: string[]
  partner_id: string | null
  status: string
  scheduled_time: string
  delivered_at: string | null
  created_at: string
}

export type Restaurant = {
  id: string
  name: string
  address: string
  fssai_license: string
  avg_hygiene_score: number
  created_at: string
}