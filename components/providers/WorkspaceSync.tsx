'use client'

import { useEffect, useRef } from 'react'
import { useAuth } from '@/components/auth/auth-context'
import { useChartStore } from '@/store/chartStore'
import { useWatchlistStore } from '@/store/watchlistStore'
import { loadWorkspace, saveWorkspace, saveWorkspacePreferences } from '@/lib/supabase/sync'

/**
 * Keeps the per-user watchlist and brand preferences in sync with Supabase.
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
      if (workspace) {
        skipSave.current = true
        if (workspace.watchlist.length > 0) {
          useWatchlistStore.getState().setGroups(workspace.watchlist)
        }
        useChartStore.getState().setBrandPreferences({
          brandLogo: workspace.preferences?.brandLogo ?? null,
          brandName: workspace.preferences?.brandName ?? '',
          priceAlerts: Array.isArray(workspace.preferences?.priceAlerts)
            ? workspace.preferences.priceAlerts
            : [],
        })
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
    let prefTimer: ReturnType<typeof setTimeout> | null = null

    const unsubscribeWatchlist = useWatchlistStore.subscribe((state, prev) => {
      if (state.groups === prev.groups) return
      if (skipSave.current) return
      if (hydratedFor.current !== userId) return

      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        void saveWorkspace(userId, useWatchlistStore.getState().groups)
      }, 800)
    })

    const unsubscribePrefs = useChartStore.subscribe((state, prev) => {
      if (
        state.brandLogo === prev.brandLogo &&
        state.brandName === prev.brandName &&
        state.priceAlerts === prev.priceAlerts
      ) {
        return
      }
      if (skipSave.current) return
      if (hydratedFor.current !== userId) return

      if (prefTimer) clearTimeout(prefTimer)
      prefTimer = setTimeout(() => {
        const s = useChartStore.getState()
        void saveWorkspacePreferences(userId, {
          brandLogo: s.brandLogo,
          brandName: s.brandName,
          priceAlerts: s.priceAlerts,
        })
      }, 500)
    })

    return () => {
      unsubscribeWatchlist()
      unsubscribePrefs()
      if (timer) {
        clearTimeout(timer)
        void saveWorkspace(userId, useWatchlistStore.getState().groups)
      }
      if (prefTimer) {
        clearTimeout(prefTimer)
        const s = useChartStore.getState()
        void saveWorkspacePreferences(userId, {
          brandLogo: s.brandLogo,
          brandName: s.brandName,
          priceAlerts: s.priceAlerts,
        })
      }
    }
  }, [user])

  return null
}
