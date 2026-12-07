// Vitest setup file
import { beforeAll, afterAll } from 'vitest'

beforeAll(() => {
  // Verify required env vars
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL is required')
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error('NEXT_PUBLIC_SUPABASE_ANON_KEY is required')
  }
})

afterAll(() => {
  // Cleanup if needed
})