import { create } from 'zustand'
import { subscribeWithSelector, persist } from 'zustand/middleware'
import type { KlineData } from '@/lib/websocket/binance'
import { UNKNOWN_SOURCE, type MarketSourceMeta } from '@/lib/market/config'

export type Timeframe = '1m' | '3m' | '5m' | '15m' | '30m' | '1h' | '2h' | '4h' | '6h' | '12h' | '1d' | '3d' | '1w' | '1M'

export type DrawingTool =
  | 'cursor' | 'crosshair'
  | 'trend_line' | 'ray' | 'extended_line' | 'info_line'
  | 'horizontal_line' | 'vertical_line' | 'cross_line'
  | 'parallel_channel'
  | 'rectangle' | 'ellipse' | 'triangle'
  | 'fibonacci_retracement' | 'fibonacci_extension' | 'trend_based_fib_extension'
  | 'fib_channel' | 'fib_time_zone' | 'fib_resistance_fan' | 'trend_based_fib_time'
  | 'fib_circles' | 'fib_spiral' | 'fib_resistance_arcs' | 'fib_wedge'
  | 'pitchfork' | 'gann_fan' | 'gann_box' | 'gann_square_fixed' | 'gann_square'
  | 'long_position' | 'short_position'
  | 'text' | 'arrow' | 'callout'
  | 'measure' | 'price_range' | 'date_range'

export type ChartType = 'candlestick' | 'hollow' | 'heikin_ashi' | 'bar' | 'line' | 'area'

export type LayoutMode = '1x1' | '2x1' | '2x2'

export type ActiveIndicator = {
  id: string
  type: string
  params: Record<string, number>
  visible: boolean
  color: string
}

export type ChartDrawing = {
  id: string
  symbol: string
  tool: DrawingTool
  p1: { time: number; price: number }
  p2: { time: number; price: number }
  /** Third anchor for trend-based Fibonacci tools. */
  p3?: { time: number; price: number }
  color: string
  lineWidth?: number
  lineStyle?: 'solid' | 'dashed' | 'dotted'
  text?: string
  stopPrice?: number
  targetPrice?: number
  /** Fibonacci retracement levels (fractions between p1 and p2). */
  fibLevels?: number[]
  fibShowLabels?: boolean
  /** 'both' = percent + price (TradingView default), 'percent', 'price'. */
  fibLabelFormat?: 'both' | 'percent' | 'price'
  fibLineStyle?: 'solid' | 'dashed' | 'dotted'
  fibFontSize?: number
  /** Per-level colour overrides keyed by the ratio (e.g. "0.618"). */
  fibColors?: Record<string, string>
}

/** The 24 retracement/extension ratios offered by the Fibonacci dialog. */
export const FIBONACCI_PRESETS = [
  -0.618, -0.382, -0.236, 0, 0.095, 0.146, 0.236, 0.382,
  0.5, 0.618, 0.705, 0.786, 0.886, 1, 1.146, 1.272,
  1.382, 1.5, 1.618, 1.786, 2, 2.236, 2.618, 3.618,
]

/** Default visible levels of a Fibonacci retracement drawing. */
export const FIBONACCI_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

/** Retracement + projection levels used by Fibonacci extension (low → high). */
export const FIBONACCI_EXTENSION_LEVELS = [
  0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.382, 1.618, 2, 2.618,
]

export function fibColorFor(level: number, index: number): string {
  const i = FIBONACCI_PRESETS.indexOf(level)
  const palette = [
    '#787b86', '#f23645', '#ff7b1c', '#089981', '#2962ff', '#8957e5',
    '#787b86', '#f23645', '#ff7b1c', '#089981', '#2962ff', '#8957e5',
  ]
  return palette[(i >= 0 ? i : index) % palette.length]
}

export type BacktestTrade = {
  id: number
  type: 'LONG' | 'SHORT'
  entryTime: number
  entryPrice: number
  exitTime: number
  exitPrice: number
  pnlPercent: number
  reason: string
}

export type BacktestResult = {
  strategyName: string
  netProfitPercent: number
  winRate: number
  profitFactor: number
  maxDrawdownPercent: number
  totalTrades: number
  trades: BacktestTrade[]
}

export type SavedStrategy = {
  id: string
  name: string
  description: string
  code: string
  updatedAt: string
  lastResult?: {
    symbol: string
    netProfitPercent: number
    winRate: number
  }
}

export type PriceAlert = {
  id: string
  symbol: string
  condition: 'above' | 'below'
  price: number
  note?: string
  triggered: boolean
  createdAt: string
}

type ChartState = {
  symbol: string
  exchange: string
  timeframe: Timeframe
  chartType: ChartType
  layoutMode: LayoutMode

  currentPrice: number
  prevClose: number
  /** Session/24h open from the real ticker — not the current bar's open. */
  dayOpen: number
  ohlc: { open: number; high: number; low: number; close: number }
  volume: number
  change: number
  changePercent: number
  high24h: number
  low24h: number
  volume24h: number
  klines: KlineData[]

  isConnected: boolean
  dataSource: MarketSourceMeta
  isLoading: boolean
  activeTool: DrawingTool
  activeDrawingColor: string
  activeLineWidth: number
  isMagnet: boolean
  drawingsLocked: boolean
  drawingsHidden: boolean
  activeIndicators: ActiveIndicator[]
  drawings: ChartDrawing[]
  /** Undo history: last drawing removed for each symbol, with its original index. */
  redoStack: { symbol: string; drawing: ChartDrawing; index: number }[]
  selectedDrawingId: string | null
  backtestResult: BacktestResult | null
  savedStrategies: SavedStrategy[]
  priceAlerts: PriceAlert[]
  brandLogo: string | null
  brandName: string

  setSymbol: (symbol: string) => void
  setTimeframe: (tf: Timeframe) => void
  setChartType: (type: ChartType) => void
  setLayoutMode: (mode: LayoutMode) => void
  setCurrentPrice: (price: number) => void
  setPrevClose: (price: number) => void
  setOHLC: (o: number, h: number, l: number, c: number) => void
  setVolume: (vol: number) => void
  set24hStats: (
    high: number,
    low: number,
    vol: number,
    change: number,
    pct: number,
    dayOpen?: number
  ) => void
  setKlines: (klines: KlineData[]) => void
  setConnected: (connected: boolean) => void
  setDataSource: (meta: MarketSourceMeta) => void
  setLoading: (loading: boolean) => void
  setActiveTool: (tool: DrawingTool) => void
  setActiveDrawingColor: (color: string) => void
  setActiveLineWidth: (width: number) => void
  toggleMagnet: () => void
  toggleDrawingsLocked: () => void
  toggleDrawingsHidden: () => void

  addIndicator: (indicator: Omit<ActiveIndicator, 'id'>) => void
  removeIndicator: (id: string) => void
  toggleIndicator: (id: string) => void
  updateIndicatorParams: (id: string, params: Record<string, number>) => void
  updateIndicatorColor: (id: string, color: string) => void

  addDrawing: (drawing: Omit<ChartDrawing, 'id'>) => string
  updateDrawing: (id: string, updates: Partial<ChartDrawing>) => void
  removeDrawing: (id: string) => void
  duplicateDrawing: (id: string) => void
  setSelectedDrawingId: (id: string | null) => void
  undoDrawing: (symbol: string) => void
  redoDrawing: (symbol: string) => void
  clearDrawings: (symbol: string) => void

  setBacktestResult: (result: BacktestResult | null) => void
  saveStrategy: (strategy: Omit<SavedStrategy, 'id' | 'updatedAt'>) => void
  deleteStrategy: (id: string) => void

  setBrandLogo: (logo: string | null) => void
  setBrandName: (name: string) => void
  setBrandPreferences: (prefs: { brandLogo: string | null; brandName: string; priceAlerts?: PriceAlert[] }) => void
  addPriceAlert: (alert: Omit<PriceAlert, 'id' | 'triggered' | 'createdAt'>) => void
  removePriceAlert: (id: string) => void
  markAlertTriggered: (id: string) => void

  applyCloudLayout: (
    symbol: string,
    layout: {
      drawings: ChartDrawing[]
      indicators: ActiveIndicator[]
      timeframe: Timeframe
      chartType: ChartType
    }
  ) => void
  resetUserData: () => void
}

const DEFAULT_INDICATORS: ActiveIndicator[] = [
  { id: 'default_ema_20', type: 'EMA', params: { period: 20 }, visible: true, color: '#2962ff' },
  { id: 'default_ema_50', type: 'EMA', params: { period: 50 }, visible: true, color: '#f0883e' },
]

const DEFAULT_STRATEGIES: SavedStrategy[] = [
  {
    id: 'strat_ema_cross',
    name: 'EMA 9/21 Momentum Cross',
    description: 'Trend-following crossover with RSI confirmation filter',
    code: `// Strategy: EMA 9/21 Momentum Cross
const fastPeriod = 9;
const slowPeriod = 21;
const rsiFilter = 50;
// Long when EMA(9) crosses above EMA(21) and RSI > 50
// Exit when EMA(9) crosses below EMA(21)`,
    updatedAt: '2026-11-26',
  },
  {
    id: 'strat_rsi_reversion',
    name: 'RSI Oversold Mean Reversion',
    description: 'Buys deep oversold RSI < 30 and takes profit at RSI > 65',
    code: `// Strategy: RSI Mean Reversion
const rsiPeriod = 14;
const oversold = 30;
const overbought = 65;
// Long when RSI crosses above 30
// Exit when RSI >= 65`,
    updatedAt: '2026-11-26',
  },
  {
    id: 'strat_bb_squeeze',
    name: 'Bollinger Band Breakout',
    description: 'Captures volatility expansion above upper/lower Bollinger Bands',
    code: `// Strategy: Bollinger Breakout
const bbPeriod = 20;
const stdDev = 2;
// Long on close > upper band
// Exit on close < middle band`,
    updatedAt: '2026-11-26',
  },
]

export const useChartStore = create<ChartState>()(
  subscribeWithSelector(
    persist(
      (set) => ({
        symbol: 'BTCUSDT',
        exchange: 'BINANCE',
        timeframe: '1h',
        chartType: 'candlestick',
        layoutMode: '1x1',

        currentPrice: 0,
        prevClose: 0,
        dayOpen: 0,
        ohlc: { open: 0, high: 0, low: 0, close: 0 },
        volume: 0,
        change: 0,
        changePercent: 0,
        high24h: 0,
        low24h: 0,
        volume24h: 0,
        klines: [],

        isConnected: false,
        dataSource: UNKNOWN_SOURCE,
        isLoading: true,
        activeTool: 'crosshair',
        activeDrawingColor: '#2962ff',
        activeLineWidth: 2,
        isMagnet: false,
        drawingsLocked: false,
        drawingsHidden: false,
        activeIndicators: DEFAULT_INDICATORS,
        drawings: [],
        redoStack: [],
        selectedDrawingId: null,
        backtestResult: null,
        savedStrategies: DEFAULT_STRATEGIES,
        priceAlerts: [],
        brandLogo: null,
        brandName: '',

        setSymbol: (symbol) =>
          set({ symbol, dayOpen: 0, change: 0, changePercent: 0, dataSource: UNKNOWN_SOURCE }),
        setTimeframe: (timeframe) => set({ timeframe, isLoading: true }),
        setChartType: (chartType) => set({ chartType }),
        setLayoutMode: (layoutMode) => set({ layoutMode }),

        setCurrentPrice: (currentPrice) =>
          set((state) => {
            // TradingView-style 24h change: always measured from the session
            // open, never from the previous *bar* close.
            if (state.dayOpen > 0) {
              const change = currentPrice - state.dayOpen
              return {
                currentPrice,
                change,
                changePercent: (change / state.dayOpen) * 100,
              }
            }
            return { currentPrice }
          }),

        setPrevClose: (prevClose) => set({ prevClose }),
        setOHLC: (open, high, low, close) => set({ ohlc: { open, high, low, close } }),
        setVolume: (volume) => set({ volume }),
        set24hStats: (high24h, low24h, volume24h, change, changePercent, dayOpen) =>
          set({
            high24h,
            low24h,
            volume24h,
            change,
            changePercent,
            ...(dayOpen && dayOpen > 0 ? { dayOpen } : {}),
          }),
        setKlines: (klines) => set({ klines }),

        setConnected: (isConnected) => set({ isConnected }),
        setDataSource: (dataSource) => set({ dataSource }),
        setLoading: (isLoading) => set({ isLoading }),
        setActiveTool: (activeTool) => set({ activeTool }),
        setActiveDrawingColor: (activeDrawingColor) => set({ activeDrawingColor }),
        setActiveLineWidth: (activeLineWidth) => set({ activeLineWidth }),
        toggleMagnet: () => set((s) => ({ isMagnet: !s.isMagnet })),
        toggleDrawingsLocked: () => set((s) => ({ drawingsLocked: !s.drawingsLocked })),
        toggleDrawingsHidden: () => set((s) => ({ drawingsHidden: !s.drawingsHidden })),

        addIndicator: (indicator) =>
          set((state) => ({
            activeIndicators: [
              ...state.activeIndicators,
              { ...indicator, id: `${indicator.type}_${Date.now()}` },
            ],
          })),

        removeIndicator: (id) =>
          set((state) => ({
            activeIndicators: state.activeIndicators.filter((i) => i.id !== id),
          })),

        toggleIndicator: (id) =>
          set((state) => ({
            activeIndicators: state.activeIndicators.map((i) =>
              i.id === id ? { ...i, visible: !i.visible } : i
            ),
          })),

        updateIndicatorParams: (id, params) =>
          set((state) => ({
            activeIndicators: state.activeIndicators.map((i) =>
              i.id === id ? { ...i, params: { ...i.params, ...params } } : i
            ),
          })),

        updateIndicatorColor: (id, color) =>
          set((state) => ({
            activeIndicators: state.activeIndicators.map((i) =>
              i.id === id ? { ...i, color } : i
            ),
          })),

        addDrawing: (drawing) => {
          const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
          set((state) => ({
            drawings: [...state.drawings, { ...drawing, id: newId }],
            redoStack: [],
            selectedDrawingId: newId,
          }))
          return newId
        },

        updateDrawing: (id, updates) =>
          set((state) => ({
            drawings: state.drawings.map((d) => (d.id === id ? { ...d, ...updates } : d)),
          })),

        removeDrawing: (id) =>
          set((state) => ({
            drawings: state.drawings.filter((d) => d.id !== id),
            redoStack: [],
            selectedDrawingId: state.selectedDrawingId === id ? null : state.selectedDrawingId,
          })),

        duplicateDrawing: (id) =>
          set((state) => {
            const target = state.drawings.find((d) => d.id === id)
            if (!target) return state
            const newId = `draw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
            const priceOffset = (target.p2.price - target.p1.price) * 0.1 || target.p1.price * 0.005
            const clone: ChartDrawing = {
              ...target,
              id: newId,
              p1: { ...target.p1, price: target.p1.price + priceOffset },
              p2: { ...target.p2, price: target.p2.price + priceOffset },
              ...(target.p3
                ? { p3: { ...target.p3, price: target.p3.price + priceOffset } }
                : {}),
            }
            return {
              drawings: [...state.drawings, clone],
              redoStack: [],
              selectedDrawingId: newId,
            }
          }),

        setSelectedDrawingId: (selectedDrawingId) => set({ selectedDrawingId }),

        undoDrawing: (symbol) =>
          set((state) => {
            const idx = [...state.drawings].reverse().findIndex((d) => d.symbol === symbol)
            if (idx === -1) return state
            const targetIdx = state.drawings.length - 1 - idx
            const removed = state.drawings[targetIdx]
            return {
              drawings: state.drawings.filter((_, i) => i !== targetIdx),
              redoStack: [...state.redoStack, { symbol, drawing: removed, index: targetIdx }],
              selectedDrawingId: state.selectedDrawingId === removed.id ? null : state.selectedDrawingId,
            }
          }),

        redoDrawing: (symbol) =>
          set((state) => {
            const stackIdx = [...state.redoStack].reverse().findIndex((e) => e.symbol === symbol)
            if (stackIdx === -1) return state
            const entryIndex = state.redoStack.length - 1 - stackIdx
            const entry = state.redoStack[entryIndex]
            const drawings = [...state.drawings]
            drawings.splice(Math.min(entry.index, drawings.length), 0, entry.drawing)
            return {
              drawings,
              redoStack: state.redoStack.filter((_, i) => i !== entryIndex),
              selectedDrawingId: entry.drawing.id,
            }
          }),

        clearDrawings: (symbol) =>
          set((state) => ({
            drawings: state.drawings.filter((d) => d.symbol !== symbol),
            redoStack: state.redoStack.filter((e) => e.symbol !== symbol),
            selectedDrawingId: null,
          })),

        setBacktestResult: (backtestResult) => set({ backtestResult }),

        saveStrategy: (strategy) =>
          set((state) => ({
            savedStrategies: [
              {
                ...strategy,
                id: `strat_${Date.now()}`,
                updatedAt: new Date().toISOString().slice(0, 10),
              },
              ...state.savedStrategies,
            ],
          })),

        deleteStrategy: (id) =>
          set((state) => ({
            savedStrategies: state.savedStrategies.filter((s) => s.id !== id),
          })),

        setBrandLogo: (brandLogo) => set({ brandLogo }),
        setBrandName: (brandName) => set({ brandName }),
        setBrandPreferences: ({ brandLogo, brandName, priceAlerts }) =>
          set((state) => ({
            brandLogo,
            brandName,
            ...(Array.isArray(priceAlerts) ? { priceAlerts } : {}),
          })),

        addPriceAlert: (alert) =>
          set((state) => ({
            priceAlerts: [
              {
                ...alert,
                id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                triggered: false,
                createdAt: new Date().toISOString(),
              },
              ...state.priceAlerts,
            ],
          })),

        removePriceAlert: (id) =>
          set((state) => ({
            priceAlerts: state.priceAlerts.filter((a) => a.id !== id),
          })),

        markAlertTriggered: (id) =>
          set((state) => ({
            priceAlerts: state.priceAlerts.map((a) =>
              a.id === id ? { ...a, triggered: true } : a
            ),
          })),

        applyCloudLayout: (symbol, layout) =>
          set((state) => ({
            drawings: [
              ...state.drawings.filter((d) => d.symbol !== symbol),
              ...layout.drawings.map((d) => ({ ...d, symbol })),
            ],
            activeIndicators:
              layout.indicators.length > 0 ? layout.indicators : state.activeIndicators,
            timeframe: layout.timeframe,
            chartType: layout.chartType,
            redoStack: [],
            selectedDrawingId: null,
          })),

        resetUserData: () =>
          set({
            drawings: [],
            redoStack: [],
            selectedDrawingId: null,
            activeIndicators: DEFAULT_INDICATORS,
            backtestResult: null,
            savedStrategies: DEFAULT_STRATEGIES,
            priceAlerts: [],
            brandLogo: null,
            brandName: '',
          }),
      }),
      {
        name: 'chartflow-pro-storage',
        version: 2,
        // Drawings live in Supabase per account now. Keeping them out of
        // localStorage avoids leaking one user's analysis to the next guest.
        partialize: (state) => ({
          activeIndicators: state.activeIndicators,
          savedStrategies: state.savedStrategies,
          timeframe: state.timeframe,
          chartType: state.chartType,
        }),
        migrate: (persistedState) => {
          if (persistedState && typeof persistedState === 'object') {
            const rest = { ...(persistedState as Record<string, unknown>) }
            delete rest.drawings
            return rest as any
          }
          return persistedState as any
        },
      }
    )
  )
)
