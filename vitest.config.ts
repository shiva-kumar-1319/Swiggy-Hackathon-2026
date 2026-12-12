import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import path from 'path'

export default defineConfig(({ mode }) => {
  // Load .env.local for test environment
  const env = loadEnv(mode, process.cwd(), 'NEXT_PUBLIC_')
  
  return {
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
      exclude: ['tests/e2e.test.ts', 'node_modules/**'],
      setupFiles: ['./tests/setup.ts'],
      testTimeout: 10000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './'),
      },
    },
  }
})