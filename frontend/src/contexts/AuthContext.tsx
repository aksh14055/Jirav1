import React, { createContext, useContext, useEffect, useState, useRef } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { usersApi, type UserProfile } from '../lib/api'

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: UserProfile | null
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null, session: null, profile: null, loading: true,
  signOut: async () => { }, refreshProfile: async () => { },
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  // Track which user ID we've already onboarded to avoid repeat calls
  const onboardedRef = useRef<string | null>(null)

  const refreshProfile = async () => {
    try {
      const p = await usersApi.me()
      setProfile(p)
    } catch { }
  }

  const onboardUser = async (user: User) => {
    // Only run once per user session
    if (onboardedRef.current === user.id) return
    onboardedRef.current = user.id
    try {
      await usersApi.onboard(
        user.user_metadata?.role,
        user.user_metadata?.jobType
      )
      await refreshProfile()
    } catch { }
  }

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data: { session }, error }) => {
        if (error) console.error('Supabase session error:', error);
        setSession(session)
        setUser(session?.user ?? null)
        if (session?.user) {
          onboardUser(session.user).catch(console.error)
        }
      })
      .catch((err) => console.error('Auth init error:', err))
      .finally(() => setLoading(false))

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        onboardUser(session.user).catch(console.error)
      } else {
        onboardedRef.current = null
        setProfile(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const signOut = async () => {
    await supabase.auth.signOut()
    onboardedRef.current = null
    setProfile(null)
  }

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
