import { supabase } from './client'
import type { ActiveIndicator, ChartDrawing, ChartType, PriceAlert, Timeframe } from '@/store/chartStore'
import type { WatchlistGroup } from '@/store/watchlistStore'

export type ChartLayoutPayload = {
  timeframe: Timeframe
  chartType: ChartType
  indicators: ActiveIndicator[]
  drawings: ChartDrawing[]
}

export type ChartLayoutRow = {
  timeframe: Timeframe
  chart_type: ChartType
  indicators: ActiveIndicator[]
  drawings: ChartDrawing[]
}

export async function loadChartLayout(
  userId: string,
  symbol: string
): Promise<ChartLayoutRow | null> {
  const { data, error } = await supabase
    .from('chart_layouts')
    .select('timeframe, chart_type, indicators, drawings')
    .eq('user_id', userId)
    .eq('symbol', symbol)
    .maybeSingle()

  if (error) {
    console.warn('[chartflow] loadChartLayout failed:', error.message)
    return null
  }

  return (data as ChartLayoutRow | null) ?? null
}

export async function saveChartLayout(
  userId: string,
  symbol: string,
  layout: ChartLayoutPayload
): Promise<boolean> {
  const { error } = await supabase.from('chart_layouts').upsert(
    {
      user_id: userId,
      symbol,
      timeframe: layout.timeframe,
      chart_type: layout.chartType,
      indicators: layout.indicators,
      drawings: layout.drawings,
    },
    { onConflict: 'user_id,symbol' }
  )

  if (error) {
    console.warn('[chartflow] saveChartLayout failed:', error.message)
    return false
  }

  return true
}

export type WorkspacePreferences = {
  brandLogo?: string | null
  brandName?: string
  priceAlerts?: PriceAlert[]
}

export async function loadWorkspace(
  userId: string
): Promise<{ watchlist: WatchlistGroup[]; preferences: WorkspacePreferences } | null> {
  const { data, error } = await supabase
    .from('user_workspaces')
    .select('watchlist, preferences')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    console.warn('[chartflow] loadWorkspace failed:', error.message)
    return null
  }

  if (!data) return null
  const row = data as { watchlist?: WatchlistGroup[]; preferences?: WorkspacePreferences }
  return {
    watchlist: Array.isArray(row.watchlist) ? row.watchlist : [],
    preferences:
      row.preferences && typeof row.preferences === 'object' ? row.preferences : {},
  }
}

export async function saveWorkspace(userId: string, groups: WatchlistGroup[]): Promise<boolean> {
  const { error } = await supabase.from('user_workspaces').upsert(
    {
      user_id: userId,
      watchlist: groups,
    },
    { onConflict: 'user_id' }
  )

  if (error) {
    console.warn('[chartflow] saveWorkspace failed:', error.message)
    return false
  }

  return true
}

export async function saveWorkspacePreferences(
  userId: string,
  preferences: WorkspacePreferences
): Promise<boolean> {
  const { error } = await supabase.from('user_workspaces').upsert(
    {
      user_id: userId,
      preferences,
    },
    { onConflict: 'user_id' }
  )

  if (error) {
    console.warn('[chartflow] saveWorkspacePreferences failed:', error.message)
    return false
  }

  return true
}
