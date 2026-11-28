'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import toast from 'react-hot-toast'
import { isSupabaseConfigured, supabase } from '@/lib/supabase/client'
import { useChartStore } from '@/store/chartStore'
import { useWatchlistStore } from '@/store/watchlistStore'
import { AuthContext } from './auth-context'
import AuthModal from './AuthModal'
import WorkspaceSync from '@/components/providers/WorkspaceSync'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginMessage, setLoginMessage] = useState<string | undefined>()

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        setSession(data.session)
        setUser(data.session?.user ?? null)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(false)

      if (event === 'SIGNED_OUT') {
        useChartStore.getState().resetUserData()
        useWatchlistStore.getState().resetToDefaults()
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (user) setLoginOpen(false)
  }, [user])

  const openLogin = useCallback((message?: string) => {
    setLoginMessage(message)
    setLoginOpen(true)
  }, [])

  const closeLogin = useCallback(() => setLoginOpen(false), [])

  const requireAuth = useCallback(
    (message?: string) => {
      if (user) return true
      openLogin(message)
      return false
    },
    [user, openLogin]
  )

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase is not configured. Add your project keys to .env.local first.')
      return
    }

    const next = `${window.location.pathname}${window.location.search}`
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: { prompt: 'select_account' },
      },
    })

    if (error) toast.error(error.message)
  }, [])

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      toast.error(error.message)
      return
    }
    useChartStore.getState().resetUserData()
    useWatchlistStore.getState().resetToDefaults()
    toast.success('Signed out')
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        isConfigured: isSupabaseConfigured,
        signInWithGoogle,
        signOut,
        openLogin,
        closeLogin,
        requireAuth,
      }}
    >
      {children}
      <AuthModal open={loginOpen} message={loginMessage} onClose={closeLogin} />
      <WorkspaceSync />
    </AuthContext.Provider>
  )
}
