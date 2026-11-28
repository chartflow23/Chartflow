'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/components/auth/auth-context'
import { useWatchlistStore } from '@/store/watchlistStore'
import { loadWorkspace, saveWorkspace } from '@/lib/supabase/sync'

/**
 * Keeps the per-user watchlist in sync with Supabase.
 * Mounted once by AuthProvider, so it works on every page.
 */
export default function WorkspaceSync() {
  const { user, loading } = useAuth()
  const hydratedFor = useRef<string | null>(null)
  const skipSave = useRef(false)

  useEffect(() => {
    if (loading) return
    if (!user) {
      hydratedFor.current = null
      return
    }
    if (hydratedFor.current === user.id) return
    hydratedFor.current = user.id

    let cancelled = false
    ;(async () => {
      const workspace = await loadWorkspace(user.id)
      if (cancelled) return
      if (workspace && workspace.watchlist.length > 0) {
        skipSave.current = true
        useWatchlistStore.getState().setGroups(workspace.watchlist)
        window.setTimeout(() => {
          skipSave.current = false
        }, 0)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user, loading])

  useEffect(() => {
    if (!user) return
    const userId = user.id
    let timer: ReturnType<typeof setTimeout> | null = null

    const unsubscribe = useWatchlistStore.subscribe((state, prev) => {
      if (state.groups === prev.groups) return
      if (skipSave.current) return
      if (hydratedFor.current !== userId) return

      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        void saveWorkspace(userId, useWatchlistStore.getState().groups)
      }, 800)
    })

    return () => {
      unsubscribe()
      if (timer) {
        clearTimeout(timer)
        void saveWorkspace(userId, useWatchlistStore.getState().groups)
      }
    }
  }, [user])

  return null
}
