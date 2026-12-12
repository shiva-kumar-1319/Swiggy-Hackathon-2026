import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '@/lib/supabase'
import type { Session } from '@/lib/auth'

interface UserState {
  user: User | null
  session: Session | null
  isLoading: boolean
  isAuthenticated: boolean
  profileComplete: boolean
  
  // Actions
  setUser: (user: User | null) => void
  setSession: (session: Session | null) => void
  setLoading: (loading: boolean) => void
  updateProfile: (updates: Partial<User>) => void
  clearAuth: () => void
  checkAuth: () => Promise<void>
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      user: null,
      session: null,
      isLoading: true,
      isAuthenticated: false,
      profileComplete: false,

      setUser: (user) => {
        const profileComplete = !!(
          user?.name &&
          user?.dietary_pref &&
          user?.budget_range
        )
        set({ 
          user, 
          isAuthenticated: !!user,
          profileComplete 
        })
      },

      setSession: (session) => {
        set({ session, isLoading: false })
      },

      setLoading: (isLoading) => {
        set({ isLoading })
      },

      updateProfile: (updates) => {
        const currentUser = get().user
        if (!currentUser) return
        
        const updatedUser = { ...currentUser, ...updates }
        const profileComplete = !!(
          updatedUser.name &&
          updatedUser.dietary_pref &&
          updatedUser.budget_range
        )
        
        set({ 
          user: updatedUser,
          profileComplete 
        })
      },

      clearAuth: () => {
        set({ 
          user: null, 
          session: null, 
          isAuthenticated: false, 
          profileComplete: false,
          isLoading: false 
        })
      },

      checkAuth: async () => {
        // This will be called on app initialization
        // Actual session check happens in middleware and layout
        set({ isLoading: false })
      }
    }),
    {
      name: 'messmate-user-storage',
      partialize: (state) => ({
        user: state.user,
        session: state.session,
        isAuthenticated: state.isAuthenticated,
        profileComplete: state.profileComplete
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.user) state.setUser(state.user)
      }
    }
  )
)

// Selector hooks for common use cases
export const useUser = () => useUserStore((state) => state.user)
export const useSession = () => useUserStore((state) => state.session)
export const useIsAuthenticated = () => useUserStore((state) => state.isAuthenticated)
export const useProfileComplete = () => useUserStore((state) => state.profileComplete)
export const useAuthLoading = () => useUserStore((state) => state.isLoading)