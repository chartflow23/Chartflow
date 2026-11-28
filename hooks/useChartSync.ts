'use client'

import { useEffect, useRef } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '@/components/auth/auth-context'
import { useChartStore } from '@/store/chartStore'
import { loadChartLayout, saveChartLayout } from '@/lib/supabase/sync'

/**
 * Loads the signed-in user's drawings/layout for the current symbol and
 * auto-saves changes with a short debounce. Guests keep working locally
 * but nothing is written to the database until they sign in.
 */
export function useChartSync(symbol: string) {
  const { user, loading } = useAuth()
  const hydratedFor = useRef<string | null>(null)
  const skipSave = useRef(false)

  useEffect(() => {
    if (loading) return
    if (!user) {
      hydratedFor.current = null
      return
    }

    const key = `${user.id}:${symbol}`
    if (hydratedFor.current === key) return
    hydratedFor.current = key

    let cancelled = false
    ;(async () => {
      const row = await loadChartLayout(user.id, symbol)
      if (cancelled) return

      skipSave.current = true
      const store = useChartStore.getState()

      if (row) {
        store.applyCloudLayout(symbol, {
          drawings: Array.isArray(row.drawings) ? row.drawings : [],
          indicators:
            Array.isArray(row.indicators) && row.indicators.length > 0
              ? row.indicators
              : store.activeIndicators,
          timeframe: row.timeframe,
          chartType: row.chart_type,
        })
      } else {
        // A new user/symbol starts with an empty canvas; keep their current
        // indicator setup as the starting point for this layout.
        store.applyCloudLayout(symbol, {
          drawings: [],
          indicators: store.activeIndicators,
          timeframe: store.timeframe,
          chartType: store.chartType,
        })
      }

      window.setTimeout(() => {
        skipSave.current = false
      }, 0)
    })()

    return () => {
      cancelled = true
    }
  }, [user, loading, symbol])

  useEffect(() => {
    if (!user) return
    const userId = user.id
    let timer: ReturnType<typeof setTimeout> | null = null
    let lastErrorAt = 0

    const unsubscribe = useChartStore.subscribe((state, prev) => {
      const changed =
        state.drawings !== prev.drawings ||
        state.activeIndicators !== prev.activeIndicators ||
        state.timeframe !== prev.timeframe ||
        state.chartType !== prev.chartType

      if (!changed) return
      if (skipSave.current) return
      if (hydratedFor.current !== `${userId}:${symbol}`) return

      if (timer) clearTimeout(timer)
      timer = setTimeout(async () => {
        const current = useChartStore.getState()
        const saved = await saveChartLayout(userId, symbol, {
          timeframe: current.timeframe,
          chartType: current.chartType,
          indicators: current.activeIndicators,
          drawings: current.drawings.filter((d) => d.symbol === symbol),
        })

        if (!saved && Date.now() - lastErrorAt > 30000) {
          lastErrorAt = Date.now()
          toast.error('Could not save your chart to the cloud. Check your connection.')
        }
      }, 700)
    })

    return () => {
      unsubscribe()
      if (timer) {
        clearTimeout(timer)
        const current = useChartStore.getState()
        void saveChartLayout(userId, symbol, {
          timeframe: current.timeframe,
          chartType: current.chartType,
          indicators: current.activeIndicators,
          drawings: current.drawings.filter((d) => d.symbol === symbol),
        })
      }
    }
  }, [user, symbol])
}
