'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import {
  useChartStore,
  FIBONACCI_LEVELS,
  FIBONACCI_EXTENSION_LEVELS,
  FIBONACCI_PRESETS,
  fibColorFor,
  type ChartDrawing,
} from '@/store/chartStore'
import { fetchMarketBundle, fetchTicker24h, binanceWS, GLOBAL_MARKETS, type KlineData } from '@/lib/websocket/binance'
import {
  SMA, EMA, WMA, RSI, MACD, BollingerBands, ATR, Stochastic, VWAP, Ichimoku,
  type OHLCV,
} from '@/lib/indicators/calculator'
import SymbolIcon from '@/components/chart/SymbolIcon'
import { useAuth } from '@/components/auth/auth-context'
import { Trash2, Copy, X, ZoomIn, ZoomOut, RotateCcw, Sparkles, Settings2, Plus, Spline, Type } from 'lucide-react'
import toast from 'react-hot-toast'

function hexToRgba(hex: string, alpha: number): string {
  if (!hex) return `rgba(41, 98, 255, ${alpha})`
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex
  let c = hex.replace('#', '')
  if (c.length === 3) c = c.split('').map((x) => x + x).join('')
  if (c.length !== 6) return `rgba(41, 98, 255, ${alpha})`
  const num = parseInt(c, 16)
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`
}

function nicePriceStep(span: number, targetTicks: number): number {
  const raw = span / Math.max(2, targetTicks)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  let step = 1
  if (norm < 1.4) step = 1
  else if (norm < 2.5) step = 2
  else if (norm < 3.5) step = 2.5
  else if (norm < 4.8) step = 4
  else if (norm < 7.5) step = 5
  else step = 10
  return step * pow
}

function formatAxisPrice(p: number, step: number): string {
  const s = step.toString()
  let dec = 0
  if (s.includes('e-')) {
    dec = parseInt(s.split('e-')[1], 10)
  } else if (s.includes('.')) {
    dec = s.split('.')[1].length
  }
  if (p < 1) {
    dec = Math.max(dec, 5)
  } else if (p < 10) {
    dec = Math.max(dec, 4)
  } else if (p < 100000) {
    dec = Math.max(dec, 2)
  }
  dec = Math.min(6, dec)

  if (p >= 1000) {
    return p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  }
  return p.toFixed(dec)
}

function formatPriceWithPrecision(p: number, step?: number): string {
  let dec = 2
  if (step !== undefined && step > 0) {
    const s = step.toString()
    if (s.includes('e-')) dec = parseInt(s.split('e-')[1], 10)
    else if (s.includes('.')) dec = s.split('.')[1].length
  }
  if (p < 1) dec = Math.max(dec, 4)
  else if (p < 10) dec = Math.max(dec, 4)
  else if (p < 100) dec = Math.max(dec, 2)
  else if (dec < 2 && (p % 1 !== 0)) dec = 2
  dec = Math.max(0, Math.min(6, dec))

  if (p >= 1000 && dec === 0) return Math.round(p).toLocaleString('en-US')
  if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  return p.toFixed(dec)
}

interface CustomChartEngineProps {
  symbol: string
  timeframe: string
  compact?: boolean
}

const PRICE_AXIS_W = 96
const TIME_AXIS_H = 26
const COLOR_PALETTE = ['#2962ff', '#089981', '#f23645', '#ff7b1c', '#8957e5', '#131722', '#eab308']

/** TradingView FIBONACCI / GANN drawing tools rendered on the custom canvas. */
const FIB_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]
const GANN_RATIOS = [1 / 8, 1 / 4, 3 / 8, 0.5, 5 / 8, 3 / 4, 7 / 8, 1]
const TREND_FIB_LEVELS = [0, 0.382, 0.618, 1, 1.382, 1.618, 2, 2.618]
const ADVANCED_DRAWING_TOOLS: string[] = [
  'trend_based_fib_extension', 'fib_channel', 'fib_time_zone', 'fib_resistance_fan',
  'trend_based_fib_time', 'fib_circles', 'fib_spiral', 'fib_resistance_arcs', 'fib_wedge',
  'pitchfork', 'gann_box', 'gann_square_fixed', 'gann_square', 'gann_fan',
]
/** Tools that need three anchors (click / click / click) like TradingView. */
const THREE_ANCHOR_TOOLS: string[] = [
  'trend_based_fib_extension', 'trend_based_fib_time', 'pitchfork',
]
const isFibTool = (tool: string) =>
  tool === 'fibonacci_retracement' || tool === 'fibonacci_extension' || tool === 'trend_based_fib_extension'
const isThreeAnchorTool = (tool: string) => THREE_ANCHOR_TOOLS.includes(tool)
const isClickTool = (tool: string) => isFibTool(tool) || ADVANCED_DRAWING_TOOLS.includes(tool)

function toHeikinAshi(klines: KlineData[]): KlineData[] {
  const ha: KlineData[] = []
  for (let i = 0; i < klines.length; i++) {
    const k = klines[i]
    const haClose = (k.open + k.high + k.low + k.close) / 4
    const haOpen = i === 0 ? (k.open + k.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2
    const haHigh = Math.max(k.high, haOpen, haClose)
    const haLow = Math.min(k.low, haOpen, haClose)
    ha.push({ ...k, open: haOpen, high: haHigh, low: haLow, close: haClose })
  }
  return ha
}

function formatTimeLabel(ms: number, tf: string): string {
  const d = new Date(ms)
  if (tf === '1d' || tf === '3d' || tf === '1w' || tf === '1M') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' })
}

function fmtVol(v: number): string {
  if (v >= 1e6) return (v / 1e6).toFixed(2) + ' M'
  if (v >= 1e3) return (v / 1e3).toFixed(2) + ' K'
  return v.toFixed(2)
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export default function CustomChartEngine({ symbol, timeframe, compact = false }: CustomChartEngineProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const klinesRef = useRef<KlineData[]>([])
  const viewRef = useRef({
    startIdx: 0,
    endIdx: 120,
    priceMin: 0,
    priceMax: 1,
    autoScale: true,
    isLog: false,
    isPercent: false,
  })

  const mouseRef = useRef({
    x: -1,
    y: -1,
    isPanning: false,
    isScalingPrice: false,
    panStartX: 0,
    panStartY: 0,
    panStartIdx: 0,
    panEndIdx: 0,
    panStartMin: 0,
    panStartMax: 1,
    scaleStartMin: 0,
    scaleStartMax: 1,
    dragHandle: null as 'p1' | 'p2' | 'p3' | 'stop' | 'target' | 'entry' | 'width' | 'body' | null,
    dragDrawingId: null as string | null,
    dragStartPoint: { time: 0, price: 0 },
    dragOriginalP1: { time: 0, price: 0 },
    dragOriginalP2: { time: 0, price: 0 },
    dragOriginalP3: { time: 0, price: 0 },
    dragOriginalStop: 0,
    dragOriginalTarget: 0,
  })

  const isDrawingRef = useRef(false)
  /** Committed anchor points while placing a multi-click drawing. */
  const draftAnchorsRef = useRef<{ time: number; price: number }[]>([])
  const [draftDrawing, setDraftDrawing] = useState<Omit<ChartDrawing, 'id'> | null>(null)
  const [hoverCandle, setHoverCandle] = useState<KlineData | null>(null)
  const [cursorStyle, setCursorStyle] = useState('cursor-crosshair')
  const [countdown, setCountdown] = useState<string>('00:00')
  const [orderQty, setOrderQty] = useState('0.01')
  const [utcTime, setUtcTime] = useState('')
  const [autoScaleUi, setAutoScaleUi] = useState(true)
  const [logScaleUi, setLogScaleUi] = useState(false)
  const [fibPanelOpen, setFibPanelOpen] = useState(false)
  const [fibTab, setFibTab] = useState<'levels' | 'style'>('levels')
  const [fibNewLevel, setFibNewLevel] = useState('')
  const [editingTextId, setEditingTextId] = useState<string | null>(null)
  const inlineTextInputRef = useRef<HTMLInputElement | null>(null)
  const toolbarLabelInputRef = useRef<HTMLInputElement | null>(null)

  const {
    chartType,
    activeTool,
    setActiveTool,
    activeDrawingColor,
    activeLineWidth,
    isMagnet,
    drawingsLocked,
    drawingsHidden,
    drawings,
    addDrawing,
    updateDrawing,
    removeDrawing,
    duplicateDrawing,
    selectedDrawingId,
    setSelectedDrawingId,
    activeIndicators,
    backtestResult,
    setCurrentPrice,
    setOHLC,
    setVolume,
    setPrevClose,
    set24hStats,
    setKlines,
    setConnected,
    setDataSource,
    dataSource,
    setLoading,
    currentPrice,
    change,
    changePercent,
    ohlc,
    volume,
    brandLogo,
    brandName,
  } = useChartStore()

  const brandImgRef = useRef<HTMLImageElement | null>(null)

  const { user, requireAuth } = useAuth()

  const selectedDrawing = drawings.find((d) => d.id === selectedDrawingId && d.symbol === symbol) || null

  const fibLevelsOf = (d: ChartDrawing) =>
    d.fibLevels && d.fibLevels.length > 0
      ? d.fibLevels
      : d.tool === 'fibonacci_extension'
        ? FIBONACCI_EXTENSION_LEVELS
        : FIBONACCI_LEVELS

  /**
   * Fib levels follow the direction of the two clicked anchors, like TradingView.
   * p1 is 0%, p2 is 100%, so 161.8% extends ABOVE the range when drawn low→high
   * and BELOW the range when drawn high→low. Exact clicked values are preserved.
   */
  const fibAnchors = (d: ChartDrawing) => {
    const ascending = d.p1.price <= d.p2.price
    const low = ascending ? d.p1 : d.p2
    const high = ascending ? d.p2 : d.p1
    return {
      start: d.p1,
      end: d.p2,
      low,
      high,
      range: high.price - low.price,
      dir: d.p2.price >= d.p1.price ? 1 : -1,
    }
  }
  const fibPriceAt = (d: ChartDrawing, ratio: number) =>
    d.p1.price + (d.p2.price - d.p1.price) * ratio

  /** p1/p2 define the swing; p3 only chooses the extension direction. */
  const trendFibProjection = (d: ChartDrawing) => {
    const { range } = fibAnchors(d)
    const directionPrice = d.p3?.price ?? d.p2.price
    return {
      base: d.p2.price,
      dir: directionPrice < d.p2.price ? -1 : 1,
      range,
    }
  }

  const addFibLevel = (raw: string) => {
    if (!selectedDrawing) return
    const pct = parseFloat(raw.replace(',', '.'))
    if (!Number.isFinite(pct) || pct < -500 || pct > 500) return
    const level = pct / 100
    const current = fibLevelsOf(selectedDrawing)
    if (current.some((l) => Math.abs(l - level) < 0.0005)) return
    updateDrawing(selectedDrawing.id, { fibLevels: [...current, level] })
    setFibNewLevel('')
  }

  const toggleFibLevel = (level: number) => {
    if (!selectedDrawing) return
    const current = fibLevelsOf(selectedDrawing)
    const exists = current.some((l) => Math.abs(l - level) < 0.0005)
    updateDrawing(selectedDrawing.id, {
      fibLevels: exists ? current.filter((l) => Math.abs(l - level) >= 0.0005) : [...current, level],
    })
  }

  const changeFibLevel = (oldLevel: number, raw: string) => {
    if (!selectedDrawing) return
    const value = parseFloat(raw.replace(',', '.'))
    if (!Number.isFinite(value) || value < -10 || value > 10) return
    const colors = { ...(selectedDrawing.fibColors || {}) }
    const color = colors[String(oldLevel)]
    if (color) {
      delete colors[String(oldLevel)]
      colors[String(value)] = color
    }
    updateDrawing(selectedDrawing.id, {
      fibLevels: fibLevelsOf(selectedDrawing).map((l) => (Math.abs(l - oldLevel) < 0.0005 ? value : l)),
      fibColors: colors,
    })
  }

  const setFibLevelColor = (level: number, color: string) => {
    if (!selectedDrawing) return
    updateDrawing(selectedDrawing.id, {
      fibColors: { ...(selectedDrawing.fibColors || {}), [String(level)]: color },
    })
  }

  useEffect(() => {
    setFibPanelOpen(false)
    setFibNewLevel('')
    setFibTab('levels')
    if (editingTextId && editingTextId !== selectedDrawingId) {
      setEditingTextId(null)
    }
  }, [selectedDrawingId, editingTextId])

  useEffect(() => {
    if (!editingTextId) return
    const t = setTimeout(() => {
      inlineTextInputRef.current?.focus()
      inlineTextInputRef.current?.select()
    }, 10)
    return () => clearTimeout(t)
  }, [editingTextId])

  // Switching tools or symbols must discard any half-placed multi-click anchor.
  useEffect(() => {
    isDrawingRef.current = false
    draftAnchorsRef.current = []
    setDraftDrawing(null)
  }, [activeTool, symbol])

  // Drawing hotkeys: Alt+F / F = Fib retracement, Esc = cancel, Del = remove.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey) return
      if (e.key.toLowerCase() === 'f' && user && !drawingsLocked) {
        setActiveTool('fibonacci_retracement')
      } else if (e.key === 'Escape') {
        isDrawingRef.current = false
        draftAnchorsRef.current = []
        setDraftDrawing(null)
        setActiveTool('crosshair')
        setSelectedDrawingId(null)
        setFibPanelOpen(false)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawing) {
        removeDrawing(selectedDrawing.id)
        setSelectedDrawingId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [user, drawingsLocked, setActiveTool, setSelectedDrawingId, selectedDrawing, removeDrawing])

  // Candle countdown + UTC clock
  useEffect(() => {
    const tick = () => {
      const now = Date.now()
      setUtcTime(new Date(now).toLocaleTimeString('en-US', { hour12: false, timeZone: 'UTC' }))
      let tfMs = 60 * 1000
      if (timeframe === '1m') tfMs = 60 * 1000
      else if (timeframe === '3m') tfMs = 3 * 60 * 1000
      else if (timeframe === '5m') tfMs = 5 * 60 * 1000
      else if (timeframe === '15m') tfMs = 15 * 60 * 1000
      else if (timeframe === '30m') tfMs = 30 * 60 * 1000
      else if (timeframe === '1h') tfMs = 60 * 60 * 1000
      else if (timeframe === '2h') tfMs = 2 * 60 * 60 * 1000
      else if (timeframe === '4h') tfMs = 4 * 60 * 60 * 1000
      else if (timeframe === '1d') tfMs = 24 * 60 * 60 * 1000
      else if (timeframe === '1w') tfMs = 7 * 24 * 60 * 60 * 1000

      const nextClose = Math.ceil(now / tfMs) * tfMs
      const diffSec = Math.max(0, Math.floor((nextClose - now) / 1000))
      let cd = ''
      if (diffSec >= 86400) {
        const days = Math.floor(diffSec / 86400)
        const remH = Math.floor((diffSec % 86400) / 3600)
        cd = `${days}d ${remH}h`
      } else if (diffSec >= 3600) {
        const h = Math.floor(diffSec / 3600)
        const m = Math.floor((diffSec % 3600) / 60)
        const s = diffSec % 60
        cd = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      } else {
        const m = Math.floor(diffSec / 60)
        const s = diffSec % 60
        cd = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      }
      setCountdown(cd)
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [timeframe])

  const computePriceRange = useCallback((data: KlineData[], start: number, end: number) => {
    const s = Math.max(0, Math.floor(start))
    const e = Math.min(data.length - 1, Math.ceil(end))
    if (s > e || data.length === 0) return { min: 0, max: 1 }
    let min = Infinity, max = -Infinity
    for (let i = s; i <= e; i++) {
      if (data[i].low < min) min = data[i].low
      if (data[i].high > max) max = data[i].high
    }
    // Keep projected extension targets (1.272 / 1.618 / 2.618) on screen.
    if (!drawingsHidden) {
      for (const d of drawings) {
        if (d.symbol !== symbol) continue
        const trend = d.tool === 'trend_based_fib_extension'
        const isFib = d.tool === 'fibonacci_retracement' || d.tool === 'fibonacci_extension' || trend
        if (!isFib) continue
        const projection = trend ? trendFibProjection(d) : null
        for (const lvl of fibLevelsOf(d)) {
          if (lvl < -0.7 || lvl > 2.7) continue
          const p = projection
            ? projection.base + projection.dir * projection.range * lvl
            : fibPriceAt(d, lvl)
          if (p < min) min = p
          if (p > max) max = p
        }
      }
    }
    const pad = (max - min) * 0.12 || max * 0.01
    return { min: min - pad, max: max + pad }
  }, [drawings, symbol, drawingsHidden])

  const getCoordinates = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const w = rect.width
    const h = rect.height
    if (w === 0 || h === 0) return null

    const data = chartType === 'heikin_ashi' ? toHeikinAshi(klinesRef.current) : klinesRef.current
    const subIndicators = !compact
      ? activeIndicators.filter(
          (i) => i.visible && (i.type === 'RSI' || i.type === 'MACD' || i.type === 'STOCH' || i.type === 'ATR')
        )
      : []
    const subPaneH =
      subIndicators.length > 0
        ? Math.min(96, Math.max(62, (h * 0.36) / subIndicators.length))
        : 0
    const totalSubH = subPaneH * subIndicators.length
    const plotW = w - PRICE_AXIS_W
    const mainPlotH = h - TIME_AXIS_H - totalSubH

    const { startIdx, endIdx, priceMin, priceMax, isLog } = viewRef.current
    const priceSpan = Math.max(1e-8, priceMax - priceMin)
    const barCount = Math.max(5, endIdx - startIdx)
    const barStep = plotW / barCount

    const idxToX = (idx: number) => (idx - startIdx) * barStep + barStep * 0.5
    const xToIdx = (x: number) => startIdx + (x - barStep * 0.5) / barStep

    // The same transform is used for candles AND drawing anchors, so a
    // Fibonacci level stays aligned on both regular and logarithmic scales.
    const axisMin = isLog ? Math.log(Math.max(1e-8, priceMin)) : priceMin
    const axisMax = isLog ? Math.log(Math.max(priceMin * 1.0000001, priceMax)) : priceMax
    const axisSpan = Math.max(1e-8, axisMax - axisMin)
    const toAxis = (p: number) => (isLog ? Math.log(Math.max(1e-8, p)) : p)
    const priceToY = (p: number) => mainPlotH - ((toAxis(p) - axisMin) / axisSpan) * mainPlotH
    const yToPrice = (y: number) => {
      const v = axisMin + ((mainPlotH - y) / mainPlotH) * axisSpan
      return isLog ? Math.exp(v) : v
    }

    const timeToIdx = (timeSec: number): number => {
      if (data.length === 0) return 0
      const targetMs = timeSec * 1000
      const lastCandle = data[data.length - 1]
      const firstCandle = data[0]
      const avgDuration = data.length > 1 ? (lastCandle.time - firstCandle.time) / (data.length - 1) : 60000

      if (targetMs > lastCandle.time) {
        return (data.length - 1) + (targetMs - lastCandle.time) / avgDuration
      }
      if (targetMs < firstCandle.time) {
        return (targetMs - firstCandle.time) / avgDuration
      }

      let lo = 0, hi = data.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (data[mid].time < targetMs) lo = mid + 1
        else hi = mid
      }
      return lo
    }

    return {
      w, h, plotW, mainPlotH, subPaneH, subIndicators, barStep,
      idxToX, xToIdx, priceToY, yToPrice, timeToIdx, data,
    }
  }, [compact, activeIndicators, chartType])

  // ── Main 60FPS Pure White TradingView Canvas Renderer ──
  const render = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const coords = getCoordinates()
    if (!coords) return
    const { w, h, plotW, mainPlotH, subPaneH, subIndicators, barStep, idxToX, xToIdx, priceToY, yToPrice, timeToIdx, data } = coords

    // Light mode palette only
    const CHART_BG = '#ffffff'
    const GRID_LINE = '#e6e9ef'
    const AXIS_TICK = '#c5cad4'
    const AXIS_TEXT = '#131722'
    const HOVER_BG = 'rgba(41, 98, 255, 0.08)'
    const WATERMARK = 'rgba(19, 23, 34, 0.035)'
    const LOADING_TEXT = '#787b86'

    const dpr = window.devicePixelRatio || 1
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr)
      canvas.height = Math.floor(h * dpr)
    }

    ctx.save()
    ctx.scale(dpr, dpr)

    // 1. Theme-aware background
    ctx.fillStyle = CHART_BG
    ctx.fillRect(0, 0, w, h)

    if (data.length === 0) {
      ctx.fillStyle = LOADING_TEXT
      ctx.font = '13px Inter, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`Loading ${symbol} chart...`, w / 2, h / 2)
      ctx.restore()
      return
    }

    // Institutional Prestige Watermark
    if (!compact) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, plotW, mainPlotH)
      ctx.clip()

      const brandImg = brandImgRef.current
      if (brandImg && brandImg.naturalWidth > 0) {
        const maxW = 190
        const maxH = 104
        const scale = Math.min(maxW / brandImg.naturalWidth, maxH / brandImg.naturalHeight, 1.5)
        const dw = Math.round(brandImg.naturalWidth * scale)
        const dh = Math.round(brandImg.naturalHeight * scale)
        const pad = 12
        const boxW = dw + pad * 2
        const boxH = dh + pad * 2
        const label = brandName.trim()

        const centerX = plotW / 2
        const centerY = mainPlotH / 2 - (label ? 24 : 12)
        const boxX = centerX - boxW / 2
        const boxY = centerY - boxH / 2

        // Soft frosted architectural frame (handles both square and wide logos with zero cropping)
        ctx.save()
        ctx.globalAlpha = 0.24
        ctx.fillStyle = '#f4f6fb'
        ctx.strokeStyle = 'rgba(19, 23, 34, 0.28)'
        ctx.lineWidth = 1.25
        ctx.beginPath()
        ctx.roundRect(boxX, boxY, boxW, boxH, 20)
        ctx.fill()
        ctx.stroke()

        // Crisp rounded clip for logo image
        ctx.beginPath()
        ctx.roundRect(boxX + pad, boxY + pad, dw, dh, 12)
        ctx.clip()
        ctx.globalAlpha = 0.23
        ctx.drawImage(brandImg, boxX + pad, boxY + pad, dw, dh)
        ctx.restore()

        let nextY = boxY + boxH + 18
        if (label) {
          ctx.globalAlpha = 0.26
          ctx.fillStyle = '#131722'
          ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Inter, sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, centerX, nextY)
          nextY += 24
        }

        ctx.globalAlpha = 0.14
        ctx.fillStyle = '#131722'
        ctx.font = '700 13px -apple-system, BlinkMacSystemFont, Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${symbol} · ${timeframe.toUpperCase()}`, centerX, nextY)
      } else {
        ctx.fillStyle = WATERMARK
        ctx.font = '800 54px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`${symbol} · ${timeframe.toUpperCase()}`, plotW / 2, mainPlotH / 2)
      }
      ctx.restore()
    }

    const { startIdx, endIdx } = viewRef.current
    if (viewRef.current.autoScale) {
      const range = computePriceRange(data, startIdx, endIdx)
      viewRef.current.priceMin = range.min
      viewRef.current.priceMax = range.max
    }

    const candleW = Math.max(1.5, Math.min(20, barStep * 0.68))
    const barCount = Math.max(5, endIdx - startIdx)

    // 2. Smart Round Price Grid (#e6e9ef dotted) + Razor-Sharp Institutional Numbers (#131722)
    ctx.lineWidth = 1

    const { priceMin, priceMax, isLog } = viewRef.current
    const priceSpan = Math.max(1e-8, priceMax - priceMin)
    const targetTicks = compact ? 8 : Math.max(12, Math.floor(mainPlotH / 44))
    const step = isLog ? 0 : nicePriceStep(priceSpan, targetTicks)
    const priceTicks: number[] = []

    if (isLog) {
      // Logarithmic grid: 1 / 2 / 5 × 10ⁿ steps, same transform as the anchors.
      const lo = Math.max(1e-8, priceMin)
      const hi = Math.max(lo * 1.0000001, priceMax)
      const logMin = Math.log(lo)
      const logMax = Math.log(hi)
      const rawFactor = Math.exp((logMax - logMin) / targetTicks)
      const pow = Math.pow(10, Math.floor(Math.log10(rawFactor)))
      const norm = rawFactor / pow
      const mult = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10
      const logStep = Math.log(mult * pow)
      const firstLog = Math.ceil(logMin / logStep) * logStep
      for (let l = firstLog; l <= logMax + 1e-12; l += logStep) priceTicks.push(Math.exp(l))
    } else {
      const firstTick = Math.ceil(priceMin / step) * step
      for (let p = firstTick; p <= priceMax; p += step) priceTicks.push(p)
    }

    const lastCandle = data[data.length - 1]
    const lastPriceY = lastCandle ? priceToY(lastCandle.close) : -999

    for (const p of priceTicks) {
      const y = Math.round(priceToY(p)) + 0.5
      if (y < 8 || y > mainPlotH - 8) continue

      // Dotted horizontal grid line (Exact TradingView style)
      ctx.setLineDash([1, 3])
      ctx.strokeStyle = GRID_LINE
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(plotW, y)
      ctx.stroke()
      ctx.setLineDash([])

      // Axis Tick Mark (subtle)
      ctx.strokeStyle = AXIS_TICK
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(plotW, y)
      ctx.lineTo(plotW + 5, y)
      ctx.stroke()

      // Avoid overlapping with live price badge!
      if (Math.abs(y - lastPriceY) < 20) continue

      // Crisp bold price text — larger & clearer
      ctx.fillStyle = AXIS_TEXT
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Inter", "Roboto", sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(formatAxisPrice(p, step), w - 7, y)
      ctx.textBaseline = 'alphabetic'
    }

    const avgDuration = data.length > 1 ? (data[data.length - 1].time - data[0].time) / (data.length - 1) : 60000
    const vGridStep = Math.max(1, Math.floor(barCount / (compact ? 4 : 9)))
    ctx.textAlign = 'center'
    const sI = Math.floor(startIdx)
    const eI = Math.ceil(endIdx)
    for (let i = sI; i <= eI; i++) {
      if (i % vGridStep !== 0) continue
      const x = Math.round(idxToX(i)) + 0.5
      if (x < 0 || x > plotW) continue
      ctx.setLineDash([1, 2])
      ctx.strokeStyle = GRID_LINE
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h - TIME_AXIS_H)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = AXIS_TEXT

      let tMs: number
      if (i < 0) {
        tMs = data[0].time + i * avgDuration
      } else if (i >= data.length) {
        tMs = data[data.length - 1].time + (i - (data.length - 1)) * avgDuration
      } else {
        tMs = data[i].time
      }
      ctx.fillText(formatTimeLabel(tMs, timeframe), x, h - 8)
    }

    // Subtle Hover Candle Column Highlight
    const hoverX = mouseRef.current.x
    if (hoverX >= 0 && hoverX <= plotW && mouseRef.current.y <= mainPlotH) {
      const hIdx = Math.min(data.length - 1, Math.max(0, Math.round(xToIdx(hoverX))))
      const cx = idxToX(hIdx)
      ctx.fillStyle = HOVER_BG
      ctx.fillRect(cx - barStep * 0.5, 0, barStep, mainPlotH)
    }

    // Clip main plot
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, plotW, mainPlotH)
    ctx.clip()

    // 3. Volume Histogram (Bottom 20% in TradingView translucent teal/red)
    const sIdx2 = Math.max(0, Math.floor(startIdx) - 1)
    const eIdx2 = Math.min(data.length - 1, Math.ceil(endIdx) + 1)
    let maxVol = 1
    for (let i = sIdx2; i <= eIdx2; i++) {
      if (data[i].volume > maxVol) maxVol = data[i].volume
    }
    const volMaxH = mainPlotH * 0.22
    for (let i = sIdx2; i <= eIdx2; i++) {
      const k = data[i]
      const x = idxToX(i)
      const vh = (k.volume / maxVol) * volMaxH
      ctx.fillStyle = k.close >= k.open ? 'rgba(8, 153, 129, 0.35)' : 'rgba(242, 54, 69, 0.35)'
      ctx.fillRect(x - candleW / 2, mainPlotH - vh, candleW, vh)
    }

    // 4. Candles / Price Series
    if (chartType === 'line' || chartType === 'area') {
      ctx.beginPath()
      for (let i = sIdx2; i <= eIdx2; i++) {
        const x = idxToX(i)
        const y = priceToY(data[i].close)
        if (i === sIdx2) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = '#2962ff'
      ctx.lineWidth = 2
      ctx.stroke()

      if (chartType === 'area') {
        ctx.lineTo(idxToX(eIdx2), mainPlotH)
        ctx.lineTo(idxToX(sIdx2), mainPlotH)
        ctx.closePath()
        const grad = ctx.createLinearGradient(0, 0, 0, mainPlotH)
        grad.addColorStop(0, 'rgba(41, 98, 255, 0.24)')
        grad.addColorStop(1, 'rgba(41, 98, 255, 0.0)')
        ctx.fillStyle = grad
        ctx.fill()
      }
    } else {
      for (let i = sIdx2; i <= eIdx2; i++) {
        const k = data[i]
        const x = idxToX(i)
        const isUp = k.close >= k.open
        const color = isUp ? '#089981' : '#f23645'

        const yHigh = priceToY(k.high)
        const yLow = priceToY(k.low)
        const yOpen = priceToY(k.open)
        const yClose = priceToY(k.close)

        ctx.strokeStyle = color
        ctx.fillStyle = color
        ctx.lineWidth = 1

        if (chartType === 'bar') {
          const px = Math.round(x) + 0.5
          ctx.beginPath()
          ctx.moveTo(px, yHigh); ctx.lineTo(px, yLow)
          ctx.moveTo(px - candleW / 2, yOpen); ctx.lineTo(px, yOpen)
          ctx.moveTo(px, yClose); ctx.lineTo(px + candleW / 2, yClose)
          ctx.stroke()
        } else {
          const px = Math.round(x) + 0.5
          ctx.beginPath()
          ctx.moveTo(px, yHigh)
          ctx.lineTo(px, yLow)
          ctx.stroke()

          const bodyTop = Math.min(yOpen, yClose)
          const bodyH = Math.max(1.5, Math.abs(yClose - yOpen))
          const bx = Math.round(x - candleW / 2)
          const bw = Math.max(1, Math.round(candleW))
          if (chartType === 'hollow' && isUp) {
            ctx.strokeRect(bx + 0.5, bodyTop, bw, bodyH)
          } else {
            ctx.fillRect(bx, bodyTop, bw, bodyH)
          }
        }
      }
    }

    // 5. Overlay Indicators
    const closes = data.map((k) => k.close)
    const ohlcv: OHLCV[] = data
    activeIndicators.forEach((ind) => {
      if (!ind.visible || ind.type === 'RSI' || ind.type === 'MACD' || ind.type === 'STOCH' || ind.type === 'ATR') return

      const drawLine = (vals: (number | null)[], color: string, dashed = false) => {
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5
        ctx.setLineDash(dashed ? [4, 3] : [])
        ctx.beginPath()
        let started = false
        for (let i = sIdx2; i <= eIdx2; i++) {
          const v = vals[i]
          if (v === null || v === undefined) continue
          const x = idxToX(i)
          const y = priceToY(v)
          if (!started) { ctx.moveTo(x, y); started = true }
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.setLineDash([])
      }

      if (ind.type === 'SMA') drawLine(SMA(closes, ind.params.period || 20), ind.color)
      else if (ind.type === 'EMA') drawLine(EMA(closes, ind.params.period || 20), ind.color)
      else if (ind.type === 'WMA') drawLine(WMA(closes, ind.params.period || 20), ind.color)
      else if (ind.type === 'VWAP') drawLine(VWAP(ohlcv), ind.color, true)
      else if (ind.type === 'BB') {
        const bb = BollingerBands(closes, ind.params.period || 20, ind.params.std || 2)
        drawLine(bb.map((b) => b.upper), ind.color)
        drawLine(bb.map((b) => b.middle), ind.color, true)
        drawLine(bb.map((b) => b.lower), ind.color)
      } else if (ind.type === 'ICHIMOKU') {
        const ichi = Ichimoku(ohlcv, ind.params.t || 9, ind.params.k || 26, ind.params.s || 52)
        // Cloud fill between Senkou A and Senkou B
        for (let i = Math.max(sIdx2, 1); i <= eIdx2; i++) {
          const prev = ichi[i - 1]
          const curr = ichi[i]
          if (
            prev?.senkouA == null || prev?.senkouB == null ||
            curr?.senkouA == null || curr?.senkouB == null
          ) continue
          const x0 = idxToX(i - 1)
          const x1 = idxToX(i)
          ctx.fillStyle = curr.senkouA >= curr.senkouB ? 'rgba(8, 153, 129, 0.12)' : 'rgba(242, 54, 69, 0.12)'
          ctx.beginPath()
          ctx.moveTo(x0, priceToY(prev.senkouA))
          ctx.lineTo(x1, priceToY(curr.senkouA))
          ctx.lineTo(x1, priceToY(curr.senkouB))
          ctx.lineTo(x0, priceToY(prev.senkouB))
          ctx.closePath()
          ctx.fill()
        }
        drawLine(ichi.map((x) => x.tenkan), '#2962ff')
        drawLine(ichi.map((x) => x.kijun), '#f23645')
        drawLine(ichi.map((x) => x.senkouA), '#089981', true)
        drawLine(ichi.map((x) => x.senkouB), '#ff7b1c', true)
      }
    })

    // 6. Backtest Markers
    if (!compact && backtestResult && backtestResult.trades.length > 0) {
      backtestResult.trades.forEach((t) => {
        const eI = timeToIdx(Math.floor(t.entryTime / 1000))
        if (eI >= sIdx2 && eI <= eIdx2) {
          const x = idxToX(eI)
          const y = priceToY(data[eI].low) + 12
          ctx.fillStyle = '#089981'
          ctx.beginPath()
          ctx.moveTo(x, y - 8); ctx.lineTo(x - 5, y); ctx.lineTo(x + 5, y)
          ctx.closePath(); ctx.fill()
        }
        const xI = timeToIdx(Math.floor(t.exitTime / 1000))
        if (xI >= sIdx2 && xI <= eIdx2) {
          const x = idxToX(xI)
          const y = priceToY(data[xI].high) - 12
          ctx.fillStyle = t.pnlPercent >= 0 ? '#2962ff' : '#f23645'
          ctx.beginPath()
          ctx.moveTo(x, y + 8); ctx.lineTo(x - 5, y); ctx.lineTo(x + 5, y)
          ctx.closePath(); ctx.fill()
        }
      })
    }

    // 7. Interactive Drawings (Selectable & Draggable with Handles)
    if (!drawingsHidden && !compact) {
      const symbolDrawings = drawings.filter((d) => d.symbol === symbol)
      const allDrawings: (ChartDrawing | (Omit<ChartDrawing, 'id'> & { id: string }))[] = draftDrawing
        ? [...symbolDrawings, { ...draftDrawing, id: 'draft' }]
        : symbolDrawings

      const drawDrawingLabel = (rawText: string, anchorX: number, anchorY: number, color: string) => {
        const text = rawText.trim()
        if (!text) return
        ctx.save()
        ctx.font = '600 11px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
        const tw = ctx.measureText(text).width + 16
        const th = 20
        const bx = Math.max(4, Math.min(plotW - tw - 4, anchorX - tw / 2))
        const by = Math.max(4, Math.min(mainPlotH - th - 4, anchorY))

        ctx.shadowColor = 'rgba(19, 23, 34, 0.12)'
        ctx.shadowBlur = 6
        ctx.shadowOffsetY = 2
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
        ctx.strokeStyle = color
        ctx.lineWidth = 1.25
        if (typeof (ctx as any).roundRect === 'function') {
          ctx.beginPath()
          ;(ctx as any).roundRect(bx, by, tw, th, 6)
          ctx.fill()
          ctx.stroke()
        } else {
          ctx.fillRect(bx, by, tw, th)
          ctx.strokeRect(bx, by, tw, th)
        }
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = '#131722'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, bx + tw / 2, by + th / 2 + 0.5)
        ctx.restore()
      }

      for (const d of allDrawings) {
        const isSelected = d.id === selectedDrawingId
        const x1 = idxToX(timeToIdx(d.p1.time))
        const y1 = priceToY(d.p1.price)
        const x2 = idxToX(timeToIdx(d.p2.time))
        const y2 = priceToY(d.p2.price)

        const drawColor = d.color || '#2962ff'
        const drawWidth = d.lineWidth || (isSelected ? 2.5 : 1.8)

        ctx.strokeStyle = drawColor
        ctx.fillStyle = drawColor
        ctx.lineWidth = drawWidth

        if (d.tool === 'horizontal_line') {
          ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(plotW, y1); ctx.stroke()
          if (isSelected) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = drawColor; ctx.lineWidth = 2
            ctx.beginPath(); ctx.arc(plotW - 14, y1, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
          }
          if (d.text) drawDrawingLabel(d.text, plotW * 0.5, y1 - 24, drawColor)
          continue
        }

        if (d.tool === 'vertical_line') {
          ctx.beginPath(); ctx.moveTo(x1, 0); ctx.lineTo(x1, mainPlotH); ctx.stroke()
          if (isSelected) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = drawColor; ctx.lineWidth = 2
            ctx.beginPath(); ctx.arc(x1, mainPlotH / 2, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
          }
          if (d.text) drawDrawingLabel(d.text, x1, 14, drawColor)
          continue
        }

        if (d.tool === 'cross_line') {
          ctx.beginPath()
          ctx.moveTo(0, y1); ctx.lineTo(plotW, y1)
          ctx.moveTo(x1, 0); ctx.lineTo(x1, mainPlotH)
          ctx.stroke()
          if (isSelected) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = drawColor; ctx.lineWidth = 2
            ctx.beginPath(); ctx.arc(x1, y1, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
          }
          if (d.text) drawDrawingLabel(d.text, x1 + 40, y1 - 24, drawColor)
          continue
        }

        if (d.tool === 'trend_line' || d.tool === 'ray' || d.tool === 'extended_line' || d.tool === 'info_line') {
          ctx.beginPath(); ctx.moveTo(x1, y1)
          if (d.tool === 'ray' && x2 !== x1) {
            const slope = (y2 - y1) / (x2 - x1)
            const endX = x2 > x1 ? plotW : 0
            ctx.lineTo(endX, y1 + slope * (endX - x1))
          } else if (d.tool === 'extended_line' && x2 !== x1) {
            const slope = (y2 - y1) / (x2 - x1)
            ctx.moveTo(0, y1 - slope * x1)
            ctx.lineTo(plotW, y1 + slope * (plotW - x1))
          } else {
            ctx.lineTo(x2, y2)
          }
          ctx.stroke()

          if (d.tool === 'info_line' && !isSelected) {
            const midX = (x1 + x2) / 2, midY = (y1 + y2) / 2
            const diffPrice = d.p2.price - d.p1.price
            const pct = (diffPrice / d.p1.price) * 100
            const infoTxt = `${diffPrice >= 0 ? '+' : ''}${diffPrice.toFixed(2)} (${pct.toFixed(2)}%)`
            ctx.fillStyle = '#131722'
            ctx.fillRect(midX - 45, midY - 20, 90, 18)
            ctx.fillStyle = '#ffffff'
            ctx.font = '10px Inter, sans-serif'
            ctx.textAlign = 'center'
            ctx.fillText(infoTxt, midX, midY - 7)
          }

          const radius = 3
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = drawColor
          ctx.lineWidth = 1.5
            ;[[x1, y1], [x2, y2]].forEach(([hx, hy]) => {
              ctx.beginPath(); ctx.arc(hx, hy, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
            })
        } else if (d.tool === 'parallel_channel') {
          const dy = 35
          ctx.beginPath()
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2)
          ctx.moveTo(x1, y1 + dy); ctx.lineTo(x2, y2 + dy)
          ctx.stroke()
          ctx.setLineDash([4, 4])
          ctx.beginPath(); ctx.moveTo(x1, y1 + dy / 2); ctx.lineTo(x2, y2 + dy / 2); ctx.stroke()
          ctx.setLineDash([])
          ctx.fillStyle = hexToRgba(drawColor, 0.12)
          ctx.beginPath()
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 + dy); ctx.lineTo(x1, y1 + dy)
          ctx.closePath(); ctx.fill()
        } else if (d.tool === 'rectangle') {
          const rx = Math.min(x1, x2), ry = Math.min(y1, y2)
          const rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1)
          ctx.fillStyle = hexToRgba(drawColor, 0.15)
          ctx.fillRect(rx, ry, rw, rh)
          ctx.strokeRect(rx, ry, rw, rh)
          if (isSelected) {
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = drawColor; ctx.lineWidth = 2
              ;[[rx, ry], [rx + rw, ry], [rx, ry + rh], [rx + rw, ry + rh]].forEach(([hx, hy]) => {
                ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
              })
          }
        } else if (d.tool === 'ellipse') {
          const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
          const rx = Math.max(5, Math.abs(x2 - x1) / 2)
          const ry = Math.max(5, Math.abs(y2 - y1) / 2)
          ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
          ctx.fillStyle = hexToRgba(drawColor, 0.15); ctx.fill(); ctx.stroke()
          if (isSelected) {
            ctx.setLineDash([3, 3])
            ctx.strokeStyle = drawColor
            ctx.lineWidth = 1
            ctx.strokeRect(cx - rx, cy - ry, rx * 2, ry * 2)
            ctx.setLineDash([])

            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = drawColor; ctx.lineWidth = 2
            ;[
              [x1, y1], [x2, y2], [x1, y2], [x2, y1],
              [cx, cy - ry], [cx, cy + ry], [cx - rx, cy], [cx + rx, cy]
            ].forEach(([hx, hy]) => {
              ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
            })
          }
        } else if (d.tool === 'triangle') {
          const midX = (x1 + x2) / 2
          ctx.beginPath(); ctx.moveTo(midX, y1); ctx.lineTo(x2, y2); ctx.lineTo(x1, y2); ctx.closePath()
          ctx.fillStyle = hexToRgba(drawColor, 0.15); ctx.fill(); ctx.stroke()
        } else if (d.tool === 'text' || d.tool === 'callout') {
          if (editingTextId !== d.id) {
            const txt = (d.text && d.text.trim()) ? d.text : 'Note'
            ctx.save()
            ctx.font = '600 12px Inter, -apple-system, BlinkMacSystemFont, sans-serif'
            const tw = Math.max(44, ctx.measureText(txt).width + 18)
            const th = 26
            const boxX = d.tool === 'callout' ? x1 + 12 : x1
            const boxY = d.tool === 'callout' ? y1 - 36 : y1 - th

            if (d.tool === 'callout') {
              ctx.strokeStyle = drawColor
              ctx.lineWidth = 1.6
              ctx.beginPath()
              ctx.moveTo(x1, y1)
              ctx.lineTo(boxX + 6, boxY + th)
              ctx.stroke()
              ctx.fillStyle = drawColor
              ctx.beginPath()
              ctx.arc(x1, y1, 3.5, 0, Math.PI * 2)
              ctx.fill()
            }

            ctx.shadowColor = 'rgba(19, 23, 34, 0.14)'
            ctx.shadowBlur = 8
            ctx.shadowOffsetY = 2
            ctx.fillStyle = '#ffffff'
            ctx.strokeStyle = isSelected ? '#2962ff' : drawColor
            ctx.lineWidth = isSelected ? 2 : 1.4
            if (typeof (ctx as any).roundRect === 'function') {
              ctx.beginPath()
              ;(ctx as any).roundRect(boxX, boxY, tw, th, 7)
              ctx.fill()
              ctx.stroke()
            } else {
              ctx.fillRect(boxX, boxY, tw, th)
              ctx.strokeRect(boxX, boxY, tw, th)
            }
            ctx.shadowColor = 'transparent'
            ctx.fillStyle = '#131722'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(txt, boxX + tw / 2, boxY + th / 2 + 0.5)

            if (isSelected) {
              ctx.fillStyle = '#ffffff'
              ctx.strokeStyle = '#2962ff'
              ctx.lineWidth = 2
              ctx.beginPath()
              ctx.arc(x1, y1, 4, 0, Math.PI * 2)
              ctx.fill()
              ctx.stroke()
            }
            ctx.restore()
          }
        } else if (d.tool === 'arrow') {
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
          const angle = Math.atan2(y2 - y1, x2 - x1)
          ctx.beginPath()
          ctx.moveTo(x2, y2)
          ctx.lineTo(x2 - 12 * Math.cos(angle - Math.PI / 6), y2 - 12 * Math.sin(angle - Math.PI / 6))
          ctx.lineTo(x2 - 12 * Math.cos(angle + Math.PI / 6), y2 - 12 * Math.sin(angle + Math.PI / 6))
          ctx.closePath(); ctx.fillStyle = drawColor; ctx.fill()
        } else if (d.tool === 'fibonacci_retracement' || d.tool === 'fibonacci_extension') {
          // Price-space formula, never screen pixels:
          //   Level Price = p1 + (p2 - p1) × Ratio
          // Signed range keeps 161.8% above the swing when drawn low→high and
          // below the swing when drawn high→low (TradingView direction).
          const levels = fibLevelsOf(d)
          const lx = Math.min(x1, x2)
          const rows = [...levels]
            .map((lvl, idx) => {
              const price = fibPriceAt(d, lvl)
              return {
                lvl,
                price,
                y: priceToY(price),
                color: d.fibColors?.[String(lvl)] || fibColorFor(lvl, idx),
              }
            })
            .sort((a, b) => a.y - b.y)

          // Transparent alternating bands between consecutive levels.
          for (let i = 0; i < rows.length - 1; i++) {
            const bandH = rows[i + 1].y - rows[i].y
            if (bandH < 1) continue
            ctx.fillStyle = i % 2 === 0 ? 'rgba(41,98,255,0.055)' : 'rgba(8,153,129,0.05)'
            ctx.fillRect(lx, rows[i].y, Math.max(1, plotW - lx), bandH)
          }

          const dash = d.fibLineStyle === 'solid' ? [] : d.fibLineStyle === 'dotted' ? [2, 3] : [4, 3]
          rows.forEach(({ y, color }) => {
            ctx.strokeStyle = color
            ctx.lineWidth = d.lineWidth || 1.5
            ctx.setLineDash(dash)
            ctx.beginPath(); ctx.moveTo(lx, y); ctx.lineTo(plotW, y); ctx.stroke()
            ctx.setLineDash([])
          })

          // Blue circular anchor handles at the exact clicked points.
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = '#2962ff'
          ctx.lineWidth = 1.5
          ;[
            [x1, y1],
            [x2, y2],
          ].forEach(([hx, hy]) => {
            ctx.beginPath(); ctx.arc(hx, hy, isSelected ? 5 : 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
          })
        } else if (ADVANCED_DRAWING_TOOLS.includes(d.tool)) {
          // ── TradingView FIBONACCI / GANN tool family ──
          const x3 = d.p3 ? idxToX(timeToIdx(d.p3.time)) : x2
          const y3 = d.p3 ? priceToY(d.p3.price) : y2
          const fromX = Math.min(x1, x2, x3)

          const seg = (xa: number, ya: number, xb: number, yb: number, dash: number[] = []) => {
            ctx.setLineDash(dash)
            ctx.beginPath()
            ctx.moveTo(xa, ya)
            ctx.lineTo(xb, yb)
            ctx.stroke()
            ctx.setLineDash([])
          }
          const colorOf = (r: number, i: number) => d.fibColors?.[String(r)] || fibColorFor(r, i)
          const tag = (text: string, px: number, py: number, color: string) => {
            ctx.save()
            ctx.font = '10px Inter, sans-serif'
            const tw = ctx.measureText(text).width + 10
            const tx = Math.max(0, Math.min(plotW - tw, px))
            const ty = Math.max(2, Math.min(mainPlotH - 14, py - 14))
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(tx, ty, tw, 14)
            ctx.fillStyle = color
            ctx.textAlign = 'left'
            ctx.fillText(text, tx + 5, ty + 11)
            ctx.restore()
          }
          const handle = (hx: number, hy: number) => {
            ctx.fillStyle = '#ffffff'
            ctx.strokeStyle = drawColor
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(hx, hy, isSelected ? 4.5 : 3.5, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
          }

          ctx.strokeStyle = drawColor
          ctx.lineWidth = drawWidth
          const denom = Math.abs(x2 - x1) < 1 ? 1 : x2 - x1
          const slope = (y2 - y1) / denom

          if (d.tool === 'trend_based_fib_extension') {
            // p1/p2 = swing range, p3 = direction. Projection starts at p2,
            // so a downward third anchor extends below the swing low.
            const { base, dir, range } = trendFibProjection(d)
            const rows = TREND_FIB_LEVELS.map((r, i) => ({
              r,
              y: priceToY(base + dir * range * r),
              color: colorOf(r, i),
            })).sort((a, b) => a.y - b.y)
            for (let i = 0; i < rows.length - 1; i++) {
              const bandH = rows[i + 1].y - rows[i].y
              if (bandH < 1) continue
              ctx.fillStyle = i % 2 === 0 ? 'rgba(41,98,255,0.055)' : 'rgba(8,153,129,0.05)'
              ctx.fillRect(fromX, rows[i].y, Math.max(1, plotW - fromX), bandH)
            }
            rows.forEach(({ r, y, color }) => {
              ctx.strokeStyle = color
              ctx.lineWidth = drawWidth
              seg(fromX, y, plotW, y, r === 0 ? [] : [4, 3])
            })
            if (!isSelected) rows.forEach(({ r, y, color }) => tag(`${(r * 100).toFixed(1)}%`, plotW - 48, y, color))
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'fib_channel') {
            const dy = y2 - y1
            for (let i = 0; i < FIB_RATIOS.length; i++) {
              const r = FIB_RATIOS[i]
              ctx.strokeStyle = colorOf(r, i)
              ctx.lineWidth = drawWidth
              seg(fromX, y1 + slope * (fromX - x1) + dy * r, plotW, y1 + slope * (plotW - x1) + dy * r, r === 0 || r === 1 ? [] : [4, 3])
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'fib_time_zone' || d.tool === 'trend_based_fib_time') {
            const i1 = timeToIdx(d.p1.time)
            const i2 = timeToIdx(d.p2.time)
            const i3 = d.tool === 'trend_based_fib_time' && d.p3 ? timeToIdx(d.p3.time) : i1
            const bars = Math.abs(i2 - i1)
            for (let i = 0; i < FIB_RATIOS.length; i++) {
              const r = FIB_RATIOS[i]
              const x = idxToX(i3 + bars * r)
              if (x < 0 || x > plotW) continue
              const color = colorOf(r, i)
              ctx.strokeStyle = color
              ctx.lineWidth = drawWidth
              seg(x, 0, x, mainPlotH, r === 0 || r === 1 ? [] : [4, 3])
              if (!isSelected) tag(`${(r * 100).toFixed(1)}%`, x + 2, 16, color)
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'fib_resistance_fan') {
            for (let i = 0; i < FIB_RATIOS.length; i++) {
              const r = FIB_RATIOS[i]
              ctx.strokeStyle = colorOf(r, i)
              ctx.lineWidth = drawWidth
              seg(x1, y1, plotW, y1 + slope * r * (plotW - x1), r === 0 || r === 1 ? [] : [4, 3])
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'fib_circles' || d.tool === 'fib_resistance_arcs') {
            const dist = Math.max(3, Math.hypot(x2 - x1, y2 - y1))
            const arcs = d.tool === 'fib_resistance_arcs'
            for (let i = 1; i < FIB_RATIOS.length; i++) {
              const r = FIB_RATIOS[i]
              ctx.strokeStyle = colorOf(r, i)
              ctx.lineWidth = drawWidth
              ctx.beginPath()
              ctx.arc(x1, y1, dist * r, arcs ? -Math.PI / 2 : 0, arcs ? Math.PI / 2 : Math.PI * 2)
              ctx.stroke()
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'fib_spiral') {
            const a = Math.max(2, Math.hypot(x2 - x1, y2 - y1) * 0.05)
            const b = Math.log(1.618) / (Math.PI / 2)
            ctx.strokeStyle = drawColor
            ctx.lineWidth = drawWidth
            ctx.beginPath()
            for (let t = 0; t <= Math.PI * 4; t += 0.08) {
              const r = a * Math.exp(b * t)
              const px = x1 + r * Math.cos(t)
              const py = y1 + r * Math.sin(t)
              if (t === 0) ctx.moveTo(px, py)
              else ctx.lineTo(px, py)
            }
            ctx.stroke()
          } else if (d.tool === 'fib_wedge') {
            const half = Math.min(0.8, Math.abs(Math.atan2(y2 - y1, Math.abs(denom))))
            const span = Math.max(40, plotW - x1)
            const top = y1 - Math.tan(half) * span
            const bottom = y1 + Math.tan(half) * span
            ctx.fillStyle = hexToRgba(drawColor, 0.06)
            ctx.beginPath()
            ctx.moveTo(x1, y1)
            ctx.lineTo(x1 + span, top)
            ctx.lineTo(x1 + span, bottom)
            ctx.closePath()
            ctx.fill()
            ctx.strokeStyle = drawColor
            seg(x1, y1, x1 + span, top)
            seg(x1, y1, x1 + span, bottom)
            for (let i = 1; i < FIB_RATIOS.length - 1; i++) {
              const r = FIB_RATIOS[i]
              const endY = top + (bottom - top) * r
              ctx.strokeStyle = colorOf(r, i)
              seg(x1 + span * 0.35, y1 + (endY - y1) * 0.35, x1 + span, endY, [4, 3])
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'pitchfork') {
            const mx = (x2 + x3) / 2
            const my = (y2 + y3) / 2
            const mSlope = (my - y1) / (Math.abs(mx - x1) < 1 ? 1 : mx - x1)
            const at = (xx: number, offset: number) => y1 + mSlope * (xx - x1) + offset
            const off2 = y2 - at(x2, 0)
            const off3 = y3 - at(x3, 0)
            ctx.strokeStyle = drawColor
            seg(x1, y1, plotW, at(plotW, 0))
            seg(x2, y2, plotW, at(plotW, off2))
            seg(x3, y3, plotW, at(plotW, off3))
            ctx.fillStyle = hexToRgba(drawColor, 0.05)
            ctx.beginPath()
            ctx.moveTo(x2, y2)
            ctx.lineTo(plotW, at(plotW, off2))
            ctx.lineTo(plotW, at(plotW, 0))
            ctx.closePath()
            ctx.fill()
            ctx.fillStyle = hexToRgba(drawColor, 0.05)
            ctx.beginPath()
            ctx.moveTo(x3, y3)
            ctx.lineTo(plotW, at(plotW, off3))
            ctx.lineTo(plotW, at(plotW, 0))
            ctx.closePath()
            ctx.fill()
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'gann_box') {
            const rx = Math.min(x1, x2), ry = Math.min(y1, y2)
            const rw = Math.max(1, Math.abs(x2 - x1)), rh = Math.max(1, Math.abs(y2 - y1))
            ctx.fillStyle = hexToRgba(drawColor, 0.06)
            ctx.fillRect(rx, ry, rw, rh)
            ctx.strokeStyle = drawColor
            ctx.strokeRect(rx, ry, rw, rh)
            ctx.strokeStyle = hexToRgba(drawColor, 0.5)
            for (const r of GANN_RATIOS) {
              seg(rx, ry + rh * r, rx + rw, ry + rh * r, [3, 3])
              seg(rx + rw * r, ry, rx + rw * r, ry + rh, [3, 3])
            }
            ctx.strokeStyle = drawColor
            seg(rx, ry, rx + rw, ry + rh)
          } else if (d.tool === 'gann_square_fixed' || d.tool === 'gann_square') {
            const side = Math.max(20, d.tool === 'gann_square_fixed' ? Math.abs(y2 - y1) : Math.abs(x2 - x1))
            const rx = d.tool === 'gann_square_fixed' ? x1 : Math.min(x1, x2)
            const ry = d.tool === 'gann_square_fixed' ? Math.min(y1, y2) : y1 - side / 2
            ctx.fillStyle = hexToRgba(drawColor, 0.05)
            ctx.fillRect(rx, ry, side, side)
            ctx.strokeStyle = drawColor
            ctx.strokeRect(rx, ry, side, side)
            ctx.strokeStyle = hexToRgba(drawColor, 0.45)
            for (let i = 1; i < 8; i++) {
              seg(rx, ry + (side * i) / 8, rx + side, ry + (side * i) / 8, [2, 3])
              seg(rx + (side * i) / 8, ry, rx + (side * i) / 8, ry + side, [2, 3])
            }
            const cx = rx + side / 2, cy = ry + side / 2
            for (const n of [1, 2, 4, 8]) {
              seg(cx, cy, cx + side, cy - side / n, [3, 3])
              seg(cx, cy, cx + side, cy + side / n, [3, 3])
              seg(cx, cy, cx - side, cy - side / n, [3, 3])
              seg(cx, cy, cx - side, cy + side / n, [3, 3])
            }
            ctx.strokeStyle = drawColor
          } else if (d.tool === 'gann_fan') {
            const dir = x2 >= x1 ? 1 : -1
            const span = Math.max(60, Math.abs(plotW - x1))
            ctx.strokeStyle = drawColor
            seg(x1, y1, x1 + dir * span, y1)
            ctx.strokeStyle = hexToRgba(drawColor, 0.75)
            for (const n of [1, 2, 4, 8]) {
              seg(x1, y1, x1 + dir * span, y1 - span / n, [3, 3])
              seg(x1, y1, x1 + dir * span, y1 + span / n, [3, 3])
            }
            ctx.strokeStyle = drawColor
          }

          ctx.lineWidth = drawWidth
          handle(x1, y1)
          handle(x2, y2)
          if (d.p3) handle(x3, y3)
        } else if (d.tool === 'measure' || d.tool === 'price_range' || d.tool === 'date_range') {
          const rx = Math.min(x1, x2), ry = Math.min(y1, y2)
          const pct = ((d.p2.price - d.p1.price) / d.p1.price) * 100
          const isPos = pct >= 0
          ctx.fillStyle = isPos ? 'rgba(8, 153, 129, 0.14)' : 'rgba(242, 54, 69, 0.14)'
          ctx.strokeStyle = isPos ? '#089981' : '#f23645'
          ctx.fillRect(rx, ry, Math.abs(x2 - x1), Math.abs(y2 - y1))
          ctx.strokeRect(rx, ry, Math.abs(x2 - x1), Math.abs(y2 - y1))
          if (!isSelected) {
            const lbl = `${isPos ? '+' : ''}${(d.p2.price - d.p1.price).toFixed(2)} (${isPos ? '+' : ''}${pct.toFixed(2)}%)`
            ctx.fillStyle = isPos ? '#089981' : '#f23645'
            ctx.fillRect(rx, ry - 19, Math.max(125, lbl.length * 7), 18)
            ctx.fillStyle = '#ffffff'
            ctx.font = 'bold 10px Inter, sans-serif'
            ctx.textAlign = 'left'
            ctx.fillText(lbl, rx + 6, ry - 6)
          }
        } else if (d.tool === 'long_position' || d.tool === 'short_position') {
          const isLong = d.tool === 'long_position'
          const entryP = d.p1.price
          const targetP = d.targetPrice ?? (isLong ? (d.p2.price > entryP ? d.p2.price : entryP * 1.025) : (d.p2.price < entryP ? d.p2.price : entryP * 0.975))
          const stopP = d.stopPrice ?? (isLong ? entryP - Math.abs(targetP - entryP) / 2 : entryP + Math.abs(entryP - targetP) / 2)

          const yEntry = priceToY(entryP)
          const yTarget = priceToY(targetP)
          const yStop = priceToY(stopP)

          const lx = Math.min(x1, x2)
          const rx = Math.max(x1, x2, lx + 150)
          const bw = rx - lx
          const midX = lx + bw / 2

          // ── Target zone (soft emerald) ──
          const tgTopY = Math.min(yEntry, yTarget)
          const tgH = Math.max(4, Math.abs(yTarget - yEntry))
          ctx.fillStyle = 'rgba(8, 153, 129, 0.13)'
          ctx.fillRect(lx, tgTopY, bw, tgH)
          ctx.strokeStyle = 'rgba(8, 153, 129, 0.5)'
          ctx.lineWidth = 1.5
          ctx.strokeRect(lx, tgTopY, bw, tgH)

          // ── Stop zone (soft coral) ──
          const spTopY = Math.min(yEntry, yStop)
          const spH = Math.max(4, Math.abs(yStop - yEntry))
          ctx.fillStyle = 'rgba(242, 54, 69, 0.13)'
          ctx.fillRect(lx, spTopY, bw, spH)
          ctx.strokeStyle = 'rgba(242, 54, 69, 0.5)'
          ctx.lineWidth = 1.5
          ctx.strokeRect(lx, spTopY, bw, spH)

          // ── Entry line ──
          ctx.strokeStyle = isLong ? 'rgba(8, 153, 129, 0.9)' : 'rgba(242, 54, 69, 0.9)'
          ctx.lineWidth = 2
          ctx.setLineDash([6, 3])
          ctx.beginPath()
          ctx.moveTo(lx, yEntry)
          ctx.lineTo(rx, yEntry)
          ctx.stroke()
          ctx.setLineDash([])

          // Metrics
          const targetDiff = isLong ? targetP - entryP : entryP - targetP
          const targetPct = (targetDiff / entryP) * 100
          const stopDiff = isLong ? entryP - stopP : stopP - entryP
          const stopPct = (stopDiff / entryP) * 100
          const rr = stopDiff > 0 ? (targetDiff / stopDiff) : 1

          if (!isSelected) {
            // ── Target zone text ──
            ctx.save()
            ctx.font = 'bold 11.5px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
            ctx.fillStyle = '#089981'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'top'
            const tgLabelY = isLong ? tgTopY + 6 : tgTopY + tgH - 32
            if (tgH > 30) {
              ctx.fillText(`▲ ${formatPriceWithPrecision(targetP, step)}`, lx + 8, tgLabelY)
              ctx.font = '10px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
              ctx.fillStyle = 'rgba(8, 153, 129, 0.75)'
              ctx.fillText(`+${targetPct.toFixed(2)}%  R:R ${rr.toFixed(2)}`, lx + 8, tgLabelY + 15)
            }
            ctx.restore()

            // ── Stop zone text ──
            ctx.save()
            ctx.font = 'bold 11.5px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
            ctx.fillStyle = '#f23645'
            ctx.textAlign = 'left'
            ctx.textBaseline = 'top'
            const spLabelY = isLong ? spTopY + spH - 32 : spTopY + 6
            if (spH > 30) {
              ctx.fillText(`▼ ${formatPriceWithPrecision(stopP, step)}`, lx + 8, spLabelY)
              ctx.font = '10px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
              ctx.fillStyle = 'rgba(242, 54, 69, 0.75)'
              ctx.fillText(`-${stopPct.toFixed(2)}%`, lx + 8, spLabelY + 15)
            }
            ctx.restore()
          }

          if (!isSelected) {
            // ── Floating Pill Badge at Entry ──
            const badgeText = `${isLong ? 'LONG' : 'SHORT'}  R:R ${rr.toFixed(2)}`
            ctx.save()
            ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
            const btw = ctx.measureText(badgeText).width + 28
            const bth = 24
            const badgeX = midX - btw / 2
            const badgeY2 = yEntry - bth / 2

            ctx.shadowColor = 'rgba(0, 0, 0, 0.14)'
            ctx.shadowBlur = 8
            ctx.shadowOffsetY = 2
            ctx.fillStyle = '#ffffff'
            ctx.strokeStyle = isLong ? 'rgba(8, 153, 129, 0.5)' : 'rgba(242, 54, 69, 0.5)'
            ctx.lineWidth = 1.5
            if (typeof (ctx as any).roundRect === 'function') {
              ctx.beginPath();
              (ctx as any).roundRect(badgeX, badgeY2, btw, bth, 12)
              ctx.fill(); ctx.stroke()
            } else {
              ctx.fillRect(badgeX, badgeY2, btw, bth)
              ctx.strokeRect(badgeX, badgeY2, btw, bth)
            }
            ctx.restore()

            // Dot + text in badge
            ctx.fillStyle = isLong ? '#089981' : '#f23645'
            ctx.beginPath()
            ctx.arc(badgeX + 10, yEntry, 4, 0, Math.PI * 2)
            ctx.fill()

            ctx.fillStyle = '#131722'
            ctx.textAlign = 'center'
            ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Inter", sans-serif'
            ctx.fillText(badgeText, midX + 5, yEntry + 4)

            // ── RIGHT AXIS LABELS (Target / Entry / Stop price badges) ──
            // Target price on right axis
            ctx.fillStyle = '#089981'
            ctx.beginPath()
            if (typeof (ctx as any).roundRect === 'function') {
              (ctx as any).roundRect(plotW, yTarget - 10, PRICE_AXIS_W, 20, [3, 0, 0, 3])
            } else { ctx.rect(plotW, yTarget - 10, PRICE_AXIS_W, 20) }
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.font = 'bold 11px -apple-system, sans-serif'
            ctx.textAlign = 'right'
            ctx.fillText(formatPriceWithPrecision(targetP, step), w - 6, yTarget + 4)

            // Stop price on right axis
            ctx.fillStyle = '#f23645'
            ctx.beginPath()
            if (typeof (ctx as any).roundRect === 'function') {
              (ctx as any).roundRect(plotW, yStop - 10, PRICE_AXIS_W, 20, [3, 0, 0, 3])
            } else { ctx.rect(plotW, yStop - 10, PRICE_AXIS_W, 20) }
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.font = 'bold 11px -apple-system, sans-serif'
            ctx.textAlign = 'right'
            ctx.fillText(formatPriceWithPrecision(stopP, step), w - 6, yStop + 4)
          }

          // ── Interactive Handles (always visible, small size) ──
          const handleR = 4

          // Target handle (green circle with arrow)
          ctx.fillStyle = '#089981'
          ctx.beginPath()
          ctx.arc(rx - 14, yTarget, handleR, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = 'bold 8px sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('▲', rx - 14, yTarget + 0.5)
          ctx.textBaseline = 'alphabetic'

          // Stop handle (red circle with arrow)
          ctx.fillStyle = '#f23645'
          ctx.beginPath()
          ctx.arc(rx - 14, yStop, handleR, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = 'bold 8px sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText('▼', rx - 14, yStop + 0.5)
          ctx.textBaseline = 'alphabetic'
        }

        // Custom Name / Label on any drawing (Trendline, Channel, Rectangle, Fib, Position, etc.)
        if (d.text && d.text.trim() && d.tool !== 'text' && d.tool !== 'callout') {
          let lx = (x1 + x2) / 2
          let ly = Math.min(y1, y2) - 24
          if (d.tool === 'trend_line' || d.tool === 'ray' || d.tool === 'extended_line' || d.tool === 'info_line' || d.tool === 'arrow') {
            lx = Math.max(40, Math.min(plotW - 40, (x1 + x2) / 2))
            ly = (y1 + y2) / 2 - 26
          } else if (d.tool === 'long_position' || d.tool === 'short_position') {
            const isLong = d.tool === 'long_position'
            const entryP = d.p1.price
            const targetP = d.targetPrice ?? (isLong ? (d.p2.price > entryP ? d.p2.price : entryP * 1.025) : (d.p2.price < entryP ? d.p2.price : entryP * 0.975))
            const stopP = d.stopPrice ?? (isLong ? entryP - Math.abs(targetP - entryP) / 2 : entryP + Math.abs(entryP - targetP) / 2)
            lx = Math.min(x1, x2) + 75
            ly = Math.min(priceToY(entryP), priceToY(targetP), priceToY(stopP)) - 24
          } else if (d.tool === 'rectangle' || d.tool === 'ellipse' || d.tool === 'triangle' || d.tool === 'measure' || d.tool === 'price_range' || d.tool === 'date_range' || d.tool === 'gann_box' || d.tool === 'gann_square' || d.tool === 'gann_square_fixed') {
            lx = (x1 + x2) / 2
            ly = Math.min(y1, y2) - 24
          } else if (d.tool === 'fibonacci_retracement' || d.tool === 'fibonacci_extension') {
            lx = Math.min(x1, x2) + 60
            ly = Math.min(y1, y2) - 24
          }
          drawDrawingLabel(d.text, lx, ly, drawColor)
        }
      }
    }

    // 8. Live Current Price Line (Dashed) — STOPS at last candle, doesn't trail to right edge
    const lastK = data[data.length - 1]
    const lastY = priceToY(lastK.close)
    const isLastUp = lastK.close >= lastK.open
    const lastCandleX = idxToX(data.length - 1)
    // Only draw from left edge to the last candle X position (not to plotW)
    const lineEndX = Math.min(plotW, lastCandleX + barStep * 0.5)
    ctx.strokeStyle = isLastUp ? '#089981' : '#f23645'
    ctx.lineWidth = 1
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(0, lastY)
    ctx.lineTo(lineEndX, lastY)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.restore() // end main plot clip

    // Fibonacci level labels on the right price scale (TradingView style).
    if (!drawingsHidden && !compact) {
      const axisFont = drawings.reduce((max, x) => Math.max(max, x.fibFontSize || 10), 10)
      const axisH = axisFont + 6
      for (const d of drawings.filter(
        (x) => x.symbol === symbol && (
          x.tool === 'fibonacci_retracement' ||
          x.tool === 'fibonacci_extension' ||
          x.tool === 'trend_based_fib_extension'
        )
      )) {
        if (d.fibShowLabels === false) continue
        const trend = d.tool === 'trend_based_fib_extension'
        const levels = trend ? TREND_FIB_LEVELS : fibLevelsOf(d)
        const projection = trend ? trendFibProjection(d) : null
        const priceOf = (lvl: number) =>
          projection
            ? projection.base + projection.dir * projection.range * lvl
            : fibPriceAt(d, lvl)
        const format = d.fibLabelFormat || 'both'
        levels
          .map((lvl, idx) => ({
            lvl,
            price: priceOf(lvl),
            y: priceToY(priceOf(lvl)),
            color: d.fibColors?.[String(lvl)] || fibColorFor(lvl, idx),
          }))
          .sort((a, b) => a.y - b.y)
          .forEach(({ lvl, price, y, color }) => {
            if (y < 8 || y > mainPlotH - 8) return
            const pct = Number((lvl * 100).toFixed(1))
            const priceText = formatPriceWithPrecision(price, step)
            const text = format === 'percent' ? `${pct}%` : format === 'price' ? priceText : `${pct}% (${priceText})`
            ctx.font = `${axisFont}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`
            ctx.fillStyle = color
            ctx.beginPath()
            if (typeof (ctx as any).roundRect === 'function') {
              (ctx as any).roundRect(plotW + 1, y - axisH / 2, PRICE_AXIS_W - 1, axisH, [2, 0, 0, 2])
            } else {
              ctx.rect(plotW + 1, y - axisH / 2, PRICE_AXIS_W - 1, axisH)
            }
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.textAlign = 'right'
            ctx.fillText(text, w - 5, y + 3)
          })
      }
    }

    // Current Price Badge + Countdown on Right Axis (Exact TradingView style)
    const showCd = !timeframe.includes('M') && !timeframe.includes('w') && countdown.length > 0
    const badgeH = showCd ? 26 : 20
    const badgeY = lastY - badgeH / 2
    ctx.fillStyle = isLastUp ? '#089981' : '#f23645'
    ctx.beginPath()
    if (typeof (ctx as any).roundRect === 'function') {
      (ctx as any).roundRect(plotW, badgeY, PRICE_AXIS_W, badgeH, [3, 0, 0, 3])
    } else {
      ctx.rect(plotW, badgeY, PRICE_AXIS_W, badgeH)
    }
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'right'
    ctx.font = 'bold 12px Inter, -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
    const lastPText = formatPriceWithPrecision(lastK.close, step)
    if (showCd) {
      ctx.fillText(lastPText, w - 8, lastY - 2)
      ctx.font = '500 10px Inter, -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(countdown, w - 8, lastY + 9)
    } else {
      ctx.fillText(lastPText, w - 8, lastY + 4)
    }

    // Volume Tag on Right Axis (Exact TradingView teal badge as in image: e.g. 16.29 K)
    if (lastK.volume > 0) {
      const volY = mainPlotH - 16
      ctx.fillStyle = '#089981'
      ctx.beginPath()
      if (typeof (ctx as any).roundRect === 'function') {
        (ctx as any).roundRect(plotW, volY - 8, PRICE_AXIS_W, 16, [3, 0, 0, 3])
      } else {
        ctx.rect(plotW, volY - 8, PRICE_AXIS_W, 16)
      }
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(fmtVol(lastK.volume), w - 8, volY + 3.5)
    }

    // 9. Multi-Sub-Panes (RSI, MACD, Stochastic, ATR)
    subIndicators.forEach((subInd, paneIdx) => {
      const paneTop = mainPlotH + paneIdx * subPaneH
      const panePadTop = 16
      const paneInnerH = Math.max(24, subPaneH - panePadTop - 6)

      ctx.save()
      ctx.beginPath()
      ctx.rect(0, paneTop, w, subPaneH)
      ctx.clip()

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, paneTop, plotW, subPaneH)

      ctx.strokeStyle = '#e0e3eb'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(0, paneTop + 0.5); ctx.lineTo(w, paneTop + 0.5); ctx.stroke()

      if (subInd.type === 'RSI') {
        const period = subInd.params.period || 14
        const rsiVals = RSI(closes, period)
        const y70 = paneTop + panePadTop + paneInnerH * 0.3
        const y30 = paneTop + panePadTop + paneInnerH * 0.7

        ctx.fillStyle = 'rgba(137, 87, 229, 0.06)'
        ctx.fillRect(0, y70, plotW, y30 - y70)

        ctx.strokeStyle = 'rgba(120, 123, 134, 0.3)'
        ctx.setLineDash([3, 3])
        ctx.beginPath(); ctx.moveTo(0, y70); ctx.lineTo(plotW, y70); ctx.moveTo(0, y30); ctx.lineTo(plotW, y30); ctx.stroke()
        ctx.setLineDash([])

        ctx.strokeStyle = subInd.color || '#8957e5'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        let started = false
        for (let i = sIdx2; i <= eIdx2; i++) {
          const rv = rsiVals[i]
          if (rv === null) continue
          const x = idxToX(i)
          const y = paneTop + panePadTop + paneInnerH - (rv / 100) * paneInnerH
          if (!started) { ctx.moveTo(x, y); started = true }
          else ctx.lineTo(x, y)
        }
        ctx.stroke()

        const lastRsi = rsiVals[eIdx2]
        ctx.fillStyle = '#787b86'
        ctx.font = '10px Inter, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText(`RSI(${period})${lastRsi !== null && lastRsi !== undefined ? `  ${lastRsi.toFixed(1)}` : ''}`, 8, paneTop + 12)

        ctx.fillStyle = '#787b86'
        ctx.textAlign = 'left'
        ctx.fillText('70', plotW + 6, y70 + 3)
        ctx.fillText('30', plotW + 6, y30 + 3)
      } else if (subInd.type === 'STOCH') {
        const kP = subInd.params.k || 14
        const dP = subInd.params.d || 3
        const stoch = Stochastic(ohlcv, kP, dP)
        const y80 = paneTop + panePadTop + paneInnerH * 0.2
        const y20 = paneTop + panePadTop + paneInnerH * 0.8

        ctx.fillStyle = 'rgba(41, 98, 255, 0.05)'
        ctx.fillRect(0, y80, plotW, y20 - y80)
        ctx.strokeStyle = 'rgba(120, 123, 134, 0.3)'
        ctx.setLineDash([3, 3])
        ctx.beginPath(); ctx.moveTo(0, y80); ctx.lineTo(plotW, y80); ctx.moveTo(0, y20); ctx.lineTo(plotW, y20); ctx.stroke()
        ctx.setLineDash([])

        const drawOsc = (getter: (s: { k: number | null; d: number | null }) => number | null, color: string) => {
          ctx.strokeStyle = color
          ctx.lineWidth = 1.4
          ctx.beginPath()
          let started = false
          for (let i = sIdx2; i <= eIdx2; i++) {
            const v = getter(stoch[i])
            if (v === null) continue
            const x = idxToX(i)
            const y = paneTop + panePadTop + paneInnerH - (v / 100) * paneInnerH
            if (!started) { ctx.moveTo(x, y); started = true }
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
        drawOsc((s) => s.k, subInd.color || '#2962ff')
        drawOsc((s) => s.d, '#ff6d00')

        const lastS = stoch[eIdx2]
        ctx.fillStyle = '#787b86'
        ctx.font = '10px Inter, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText(
          `Stoch(${kP},${dP})${lastS?.k != null ? `  K:${lastS.k.toFixed(1)}` : ''}${lastS?.d != null ? ` D:${lastS.d.toFixed(1)}` : ''}`,
          8,
          paneTop + 12
        )
        ctx.fillText('80', plotW + 6, y80 + 3)
        ctx.fillText('20', plotW + 6, y20 + 3)
      } else if (subInd.type === 'MACD') {
        const fast = subInd.params.fast || 12
        const slow = subInd.params.slow || 26
        const sig = subInd.params.sig || 9
        const macdVals = MACD(closes, fast, slow, sig)

        let maxAbs = 1e-8
        for (let i = sIdx2; i <= eIdx2; i++) {
          const m = macdVals[i]
          if (!m) continue
          if (m.macd !== null) maxAbs = Math.max(maxAbs, Math.abs(m.macd))
          if (m.signal !== null) maxAbs = Math.max(maxAbs, Math.abs(m.signal))
          if (m.histogram !== null) maxAbs = Math.max(maxAbs, Math.abs(m.histogram))
        }
        const midY = paneTop + panePadTop + paneInnerH / 2
        const toMacdY = (v: number) => midY - (v / maxAbs) * (paneInnerH * 0.45)

        ctx.strokeStyle = 'rgba(120, 123, 134, 0.35)'
        ctx.setLineDash([3, 3])
        ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(plotW, midY); ctx.stroke()
        ctx.setLineDash([])

        const barW = Math.max(1.5, barStep * 0.55)
        for (let i = sIdx2; i <= eIdx2; i++) {
          const hVal = macdVals[i]?.histogram
          if (hVal === null || hVal === undefined) continue
          const x = idxToX(i)
          const y = toMacdY(hVal)
          ctx.fillStyle = hVal >= 0 ? 'rgba(8, 153, 129, 0.5)' : 'rgba(242, 54, 69, 0.5)'
          ctx.fillRect(x - barW / 2, Math.min(midY, y), barW, Math.max(1, Math.abs(y - midY)))
        }

        const drawMacdLine = (getter: (m: { macd: number | null; signal: number | null }) => number | null, color: string) => {
          ctx.strokeStyle = color
          ctx.lineWidth = 1.4
          ctx.beginPath()
          let started = false
          for (let i = sIdx2; i <= eIdx2; i++) {
            const v = getter(macdVals[i])
            if (v === null) continue
            const x = idxToX(i)
            const y = toMacdY(v)
            if (!started) { ctx.moveTo(x, y); started = true }
            else ctx.lineTo(x, y)
          }
          ctx.stroke()
        }
        drawMacdLine((m) => m.macd, subInd.color || '#2962ff')
        drawMacdLine((m) => m.signal, '#ff6d00')

        const lastM = macdVals[eIdx2]
        ctx.fillStyle = '#787b86'
        ctx.font = '10px Inter, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText(
          `MACD(${fast},${slow},${sig})${lastM?.macd != null ? `  ${lastM.macd.toFixed(2)}` : ''}`,
          8,
          paneTop + 12
        )
      } else if (subInd.type === 'ATR') {
        const period = subInd.params.period || 14
        const atrVals = ATR(ohlcv, period)
        let minV = Infinity
        let maxV = -Infinity
        for (let i = sIdx2; i <= eIdx2; i++) {
          const v = atrVals[i]
          if (v === null) continue
          if (v < minV) minV = v
          if (v > maxV) maxV = v
        }
        const span = Math.max(1e-8, maxV - minV)

        ctx.strokeStyle = subInd.color || '#f0883e'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        let started = false
        for (let i = sIdx2; i <= eIdx2; i++) {
          const v = atrVals[i]
          if (v === null || !Number.isFinite(minV)) continue
          const x = idxToX(i)
          const y = paneTop + panePadTop + paneInnerH - ((v - minV) / span) * (paneInnerH * 0.85) - paneInnerH * 0.05
          if (!started) { ctx.moveTo(x, y); started = true }
          else ctx.lineTo(x, y)
        }
        ctx.stroke()

        const lastA = atrVals[eIdx2]
        ctx.fillStyle = '#787b86'
        ctx.font = '10px Inter, sans-serif'
        ctx.textAlign = 'left'
        ctx.fillText(`ATR(${period})${lastA != null ? `  ${lastA.toFixed(2)}` : ''}`, 8, paneTop + 12)
      }

      ctx.restore()
    })

    // 10. Crisp Axis Borders (#e0e3eb)
    ctx.strokeStyle = '#e0e3eb'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(plotW + 0.5, 0); ctx.lineTo(plotW + 0.5, h - TIME_AXIS_H)
    ctx.moveTo(0, h - TIME_AXIS_H + 0.5); ctx.lineTo(w, h - TIME_AXIS_H + 0.5)
    ctx.stroke()

    // 11. Crosshair (#9598a1)
    const { x: mx, y: my } = mouseRef.current
    if (mx >= 0 && mx <= plotW && my >= 0 && my <= h - TIME_AXIS_H) {
      ctx.strokeStyle = '#9598a1'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(mx, 0); ctx.lineTo(mx, h - TIME_AXIS_H)
      ctx.moveTo(0, my); ctx.lineTo(plotW, my)
      ctx.stroke()
      ctx.setLineDash([])

      if (my <= mainPlotH) {
        const hp = yToPrice(my)
        const crossH = 20
        const crossY = my - crossH / 2
        ctx.fillStyle = '#131722'
        ctx.beginPath()
        if (typeof (ctx as any).roundRect === 'function') {
          (ctx as any).roundRect(plotW, crossY, PRICE_AXIS_W, crossH, [3, 0, 0, 3])
        } else {
          ctx.rect(plotW, crossY, PRICE_AXIS_W, crossH)
        }
        ctx.fill()

        // (+) plus icon on left (Exact TradingView style as in user screenshot)
        const plusX = plotW + 11
        const plusY = my
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.2
        ctx.beginPath(); ctx.arc(plusX, plusY, 5, 0, Math.PI * 2); ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(plusX - 2.5, plusY); ctx.lineTo(plusX + 2.5, plusY)
        ctx.moveTo(plusX, plusY - 2.5); ctx.lineTo(plusX, plusY + 2.5)
        ctx.stroke()

        // White price text right aligned
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
        ctx.textAlign = 'right'
        const hpText = formatPriceWithPrecision(hp, step)
        ctx.fillText(hpText, w - 8, my + 4)
      }

      const rawHIdx = xToIdx(mx)
      let hoverTimeMs: number
      const lastK = data[data.length - 1]
      const firstK = data[0]
      const avgDur = data.length > 1 ? (lastK.time - firstK.time) / (data.length - 1) : 60000
      if (rawHIdx >= data.length) {
        hoverTimeMs = lastK.time + (rawHIdx - (data.length - 1)) * avgDur
      } else if (rawHIdx < 0) {
        hoverTimeMs = firstK.time + rawHIdx * avgDur
      } else {
        hoverTimeMs = data[Math.max(0, Math.min(data.length - 1, Math.round(rawHIdx)))].time
      }
      const hTime = formatTimeLabel(hoverTimeMs, timeframe)
      ctx.fillStyle = '#131722'
      ctx.fillRect(mx - 34, h - TIME_AXIS_H, 68, TIME_AXIS_H)
      ctx.fillStyle = '#ffffff'
      ctx.font = '11px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(hTime, mx, h - 8)
    }

    ctx.restore()
  }, [symbol, timeframe, chartType, compact, activeIndicators, backtestResult, drawings, draftDrawing, drawingsHidden, selectedDrawingId, editingTextId, countdown, brandName, computePriceRange, getCoordinates])

  const renderRef = useRef(render)
  renderRef.current = render

  // Data fetching (single bundled call for klines + 24h ticker)
  useEffect(() => {
    let active = true
    setLoading(true)
    fetchMarketBundle(symbol, timeframe, 1000, setDataSource)
      .then(async ({ klines, ticker: bundledTicker }) => {
        if (!active) return
        const ticker =
          bundledTicker ?? (!compact ? await fetchTicker24h(symbol).catch(() => null) : null)
        if (!active) return

        klinesRef.current = klines
        viewRef.current.startIdx = Math.max(0, klines.length - (compact ? 68 : 130))
        viewRef.current.endIdx = klines.length + 8
        viewRef.current.autoScale = true
        setAutoScaleUi(true)
        if (!compact) {
          setKlines(klines)
          const last = klines[klines.length - 1]
          const prev = klines[klines.length - 2]
          if (last) {
            setCurrentPrice(ticker?.price || last.close)
            setOHLC(last.open, last.high, last.low, last.close)
            setVolume(last.volume)
          }
          if (prev) setPrevClose(prev.close)
          if (ticker) {
            set24hStats(
              ticker.high24h,
              ticker.low24h,
              ticker.volume24h,
              ticker.change,
              ticker.changePercent,
              ticker.open24h
            )
          }
        }
        setLoading(false)
        renderRef.current()
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [symbol, timeframe, compact, setDataSource, setKlines, setCurrentPrice, setOHLC, setVolume, setPrevClose, set24hStats, setLoading])

  // Live WebSocket / Real-Time Feed
  useEffect(() => {
    if (!compact) setConnected(false)
    const unsubKline = binanceWS.subscribeKline(symbol, timeframe, (kline) => {
      if (!compact) setConnected(true)
      const list = klinesRef.current
      if (list.length > 0) {
        const last = list[list.length - 1]
        // If it belongs to current bar or nearby in time
        const barDuration = list.length > 1 ? Math.abs(last.time - list[list.length - 2].time) : 60000
        if (kline.time === last.time || Math.abs(kline.time - last.time) < barDuration * 0.85) {
          list[list.length - 1] = {
            ...last,
            close: kline.close,
            high: Math.max(last.high, kline.high),
            low: Math.min(last.low, kline.low),
            volume: kline.volume || last.volume,
          }
        } else if (kline.time > last.time) {
          list.push(kline)
          viewRef.current.startIdx += 1
          viewRef.current.endIdx += 1
        }
      } else {
        list.push(kline)
      }
      if (!compact) {
        setCurrentPrice(kline.close)
        setOHLC(kline.open, kline.high, kline.low, kline.close)
        setVolume(kline.volume)
      }
      renderRef.current()
    })

    const unsubTicker = compact
      ? () => {}
      : binanceWS.subscribeTicker(symbol, (ticker) => {
          set24hStats(
            ticker.high24h,
            ticker.low24h,
            ticker.volume24h,
            ticker.change,
            ticker.changePercent,
            ticker.open24h
          )
        })

    return () => {
      unsubKline()
      unsubTicker()
      if (!compact) setConnected(false)
    }
  }, [symbol, timeframe, compact, setCurrentPrice, setOHLC, setVolume, setConnected, set24hStats])

  useEffect(() => { render() }, [render])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const obs = new ResizeObserver(() => render())
    obs.observe(el)
    return () => obs.disconnect()
  }, [render])

  useEffect(() => {
    if (!brandLogo) {
      brandImgRef.current = null
      render()
      return
    }
    let cancelled = false
    const img = new window.Image()
    img.onload = () => {
      if (cancelled) return
      brandImgRef.current = img
      render()
    }
    img.onerror = () => {
      if (cancelled) return
      brandImgRef.current = null
      render()
    }
    img.src = brandLogo
    return () => {
      cancelled = true
    }
  }, [brandLogo, render])

  useEffect(() => {
    if (compact) return
    const onSnapshot = () => {
      const srcCanvas = canvasRef.current
      if (!srcCanvas) return
      const dpr = window.devicePixelRatio || 1
      const out = document.createElement('canvas')
      out.width = srcCanvas.width
      out.height = srcCanvas.height
      const ctx = out.getContext('2d')
      if (!ctx) return

      ctx.drawImage(srcCanvas, 0, 0)
      ctx.save()
      ctx.scale(dpr, dpr)
      const logicalW = srcCanvas.width / dpr
      const logicalH = srcCanvas.height / dpr

      // Top-left symbol label
      ctx.fillStyle = '#131722'
      ctx.font = '700 13px Inter, -apple-system, sans-serif'
      ctx.fillText(`${symbol} · ${timeframe.toUpperCase()}`, 14, 24)

      // Bottom-left: Large User Channel Logo Card (above) + ChartFlow Pro Logo (always visible)
      const brandImg = brandImgRef.current
      if (brandImg && brandImg.naturalWidth > 0) {
        const padX = 16
        const padY = 10
        const maxH = 72
        const maxW = 200
        const scale = Math.min(maxW / brandImg.naturalWidth, maxH / brandImg.naturalHeight, 1)
        const imgW = brandImg.naturalWidth * scale
        const imgH = brandImg.naturalHeight * scale
        const label = brandName.trim()
        ctx.font = '800 16px Inter, -apple-system, sans-serif'
        const textW = label ? ctx.measureText(label).width + 20 : 0
        const cardW = padX * 2 + imgW + textW
        const cardH = Math.max(76, imgH + padY * 2)
        const x = 20
        const y = logicalH - cardH - 68

        ctx.fillStyle = 'rgba(255,255,255,0.94)'
        ctx.strokeStyle = '#e0e3eb'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(x, y, cardW, cardH, 16)
        ctx.fill()
        ctx.stroke()

        ctx.drawImage(brandImg, x + padX, y + (cardH - imgH) / 2, imgW, imgH)

        if (label) {
          const divX = x + padX + imgW + 12
          ctx.strokeStyle = '#e0e3eb'
          ctx.beginPath()
          ctx.moveTo(divX, y + 14)
          ctx.lineTo(divX, y + cardH - 14)
          ctx.stroke()

          ctx.fillStyle = '#131722'
          ctx.font = '800 16px Inter, -apple-system, sans-serif'
          ctx.fillText(label, divX + 12, y + cardH / 2 + 5)
        }
      }

      // Always draw ChartFlow Pro logo at bottom-left
      ctx.fillStyle = '#131722'
      ctx.font = '900 24px "Trebuchet MS", Inter, sans-serif'
      ctx.fillText('ChartFlow', 20, logicalH - 34)
      const wText = ctx.measureText('ChartFlow').width
      ctx.fillStyle = '#ff3b5c'
      ctx.font = 'italic 900 26px Georgia, serif'
      ctx.fillText('Pro', 25 + wText, logicalH - 34)
      ctx.restore()

      out.toBlob(async (blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${symbol}_${timeframe}_chart.png`
        a.click()
        URL.revokeObjectURL(url)
        try {
          if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            toast.success('Chart image saved & copied!')
            return
          }
        } catch {}
        toast.success('Chart image saved!')
      }, 'image/png')
    }
    window.addEventListener('chartflow:snapshot', onSnapshot)
    return () => window.removeEventListener('chartflow:snapshot', onSnapshot)
  }, [compact, symbol, timeframe, brandName])

  // Hit-testing
  const findDrawingHit = useCallback((x: number, y: number) => {
    const coords = getCoordinates()
    if (!coords) return null
    const { idxToX, priceToY, timeToIdx } = coords
    const symbolDrawings = drawings.filter((d) => d.symbol === symbol)

    for (let i = symbolDrawings.length - 1; i >= 0; i--) {
      const d = symbolDrawings[i]
      const x1 = idxToX(timeToIdx(d.p1.time))
      const y1 = priceToY(d.p1.price)
      const x2 = idxToX(timeToIdx(d.p2.time))
      const y2 = priceToY(d.p2.price)

      if (d.tool !== 'long_position' && d.tool !== 'short_position') {
        if (Math.hypot(x - x1, y - y1) <= 12) return { drawing: d, part: 'p1' as const }
        const singlePointTool =
          d.tool === 'horizontal_line' ||
          d.tool === 'vertical_line' ||
          d.tool === 'cross_line' ||
          d.tool === 'text' ||
          d.tool === 'callout'
        if (!singlePointTool && Math.hypot(x - x2, y - y2) <= 12) return { drawing: d, part: 'p2' as const }
        if (d.p3 && Math.hypot(x - idxToX(timeToIdx(d.p3.time)), y - priceToY(d.p3.price)) <= 12) {
          return { drawing: d, part: 'p3' as const }
        }
      }

      if (d.tool === 'horizontal_line') {
        if (Math.abs(y - y1) <= 8) return { drawing: d, part: 'body' as const }
      } else if (d.tool === 'vertical_line') {
        if (Math.abs(x - x1) <= 8) return { drawing: d, part: 'body' as const }
      } else if (d.tool === 'cross_line') {
        if (Math.abs(y - y1) <= 8 || Math.abs(x - x1) <= 8) return { drawing: d, part: 'body' as const }
      } else if (d.tool === 'text' || d.tool === 'callout') {
        const boxX = d.tool === 'callout' ? x1 + 12 : x1
        const boxY = d.tool === 'callout' ? y1 - 36 : y1 - 26
        const estW = Math.max(52, ((d.text || 'Note').length * 7.5) + 22)
        if (x >= boxX - 8 && x <= boxX + estW + 8 && y >= boxY - 6 && y <= y1 + 8) {
          return { drawing: d, part: 'body' as const }
        }
      } else if (d.tool === 'trend_line' || d.tool === 'ray' || d.tool === 'extended_line' || d.tool === 'info_line' || d.tool === 'arrow') {
        if (distToSegment(x, y, x1, y1, x2, y2) <= 10) return { drawing: d, part: 'body' as const }
      } else if (d.tool === 'long_position' || d.tool === 'short_position') {
        const isLong = d.tool === 'long_position'
        const entryP = d.p1.price
        const targetP = d.targetPrice ?? (isLong ? (d.p2.price > entryP ? d.p2.price : entryP * 1.025) : (d.p2.price < entryP ? d.p2.price : entryP * 0.975))
        const stopP = d.stopPrice ?? (isLong ? entryP - Math.abs(targetP - entryP) / 2 : entryP + Math.abs(entryP - targetP) / 2)

        const yEntry = priceToY(entryP)
        const yTarget = priceToY(targetP)
        const yStop = priceToY(stopP)

        const lx = Math.min(x1, x2)
        const rx = Math.max(x1, x2, lx + 150)

        // Small circular handle at Target (right side)
        if (Math.hypot(x - (rx - 14), y - yTarget) <= 14) {
          return { drawing: d, part: 'target' as const }
        }
        // Small circular handle at Stop (right side)
        if (Math.hypot(x - (rx - 14), y - yStop) <= 14) {
          return { drawing: d, part: 'stop' as const }
        }
        // Small circular handle at right edge (duration)
        if (Math.hypot(x - rx, y - yEntry) <= 14) {
          return { drawing: d, part: 'width' as const }
        }
        // Small circular handle at left edge (start)
        if (Math.hypot(x - lx, y - yEntry) <= 14) {
          return { drawing: d, part: 'p1' as const }
        }

        // ANYWHERE ELSE inside the box: body dragging (moves entire position in 2D freely!)
        const minY = Math.min(yEntry, yTarget, yStop)
        const maxY = Math.max(yEntry, yTarget, yStop)
        if (x >= lx - 6 && x <= rx + 6 && y >= minY - 6 && y <= maxY + 6) {
          return { drawing: d, part: 'body' as const }
        }
      } else if (d.tool === 'rectangle' || d.tool === 'triangle' || d.tool === 'parallel_channel' || d.tool === 'measure' || d.tool === 'price_range' || d.tool === 'date_range') {
        const minX = Math.min(x1, x2), maxX = Math.max(x1, x2)
        const minY = Math.min(y1, y2), maxY = Math.max(y1, y2)
        if (x >= minX - 6 && x <= maxX + 6 && y >= minY - 6 && y <= maxY + 6) return { drawing: d, part: 'body' as const }
      } else if (d.tool === 'fibonacci_retracement' || d.tool === 'fibonacci_extension') {
        const minX = Math.min(x1, x2)
        const maxX = Math.max(x1, x2)
        const plotW = coords.plotW
        if (x >= minX && x <= plotW) {
          for (const lvl of fibLevelsOf(d)) {
            const ly = priceToY(fibPriceAt(d, lvl))
            if (Math.abs(y - ly) <= 8) return { drawing: d, part: 'body' as const }
          }
        }
        // Inside the anchor box → move the whole drawing.
        if (x >= minX - 6 && x <= maxX + 6 && y >= Math.min(y1, y2) - 6 && y <= Math.max(y1, y2) + 6) {
          return { drawing: d, part: 'body' as const }
        }
      } else if (ADVANCED_DRAWING_TOOLS.includes(d.tool)) {
        const minX = Math.min(x1, x2, d.p3 ? idxToX(timeToIdx(d.p3.time)) : x2)
        const minY = Math.min(y1, y2, d.p3 ? priceToY(d.p3.price) : y2)
        const maxY = Math.max(y1, y2, d.p3 ? priceToY(d.p3.price) : y2)
        if (x >= minX - 6 && x <= coords.plotW && y >= minY - 8 && y <= maxY + 8) {
          return { drawing: d, part: 'body' as const }
        }
      } else if (d.tool === 'ellipse') {
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
        const rx = Math.max(5, Math.abs(x2 - x1) / 2), ry = Math.max(5, Math.abs(y2 - y1) / 2)

        if (
          Math.hypot(x - x1, y - y1) <= 12 ||
          Math.hypot(x - (cx - rx), y - cy) <= 12 ||
          Math.hypot(x - cx, y - (cy - ry)) <= 12 ||
          Math.hypot(x - x1, y - y2) <= 12
        ) {
          return { drawing: d, part: 'p1' as const }
        }
        if (
          Math.hypot(x - x2, y - y2) <= 12 ||
          Math.hypot(x - (cx + rx), y - cy) <= 12 ||
          Math.hypot(x - cx, y - (cy + ry)) <= 12 ||
          Math.hypot(x - x2, y - y1) <= 12
        ) {
          return { drawing: d, part: 'p2' as const }
        }
        if (Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2) <= 1.25) {
          return { drawing: d, part: 'body' as const }
        }
      }
    }
    return null
  }, [drawings, symbol, getCoordinates])

  const getChartPoint = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const coords = getCoordinates()
    if (!coords || coords.data.length === 0) return null
    const { plotW, mainPlotH, xToIdx, yToPrice, data } = coords

    const rect = canvas.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top

    const rawIdx = xToIdx(x)
    const lastK = data[data.length - 1]
    const firstK = data[0]
    const avgDuration = data.length > 1 ? (lastK.time - firstK.time) / (data.length - 1) : 60000

    let timeSec: number
    let candle: KlineData | null = null

    if (rawIdx >= data.length) {
      const futureMs = lastK.time + (rawIdx - (data.length - 1)) * avgDuration
      timeSec = Math.floor(futureMs / 1000)
    } else if (rawIdx < 0) {
      const pastMs = firstK.time + rawIdx * avgDuration
      timeSec = Math.floor(pastMs / 1000)
    } else {
      const idx = Math.max(0, Math.min(data.length - 1, Math.round(rawIdx)))
      candle = data[idx]
      timeSec = Math.floor(candle.time / 1000)
    }

    const rawPrice = yToPrice(y)
    let price = rawPrice
    if (isMagnet && candle) {
      price = [candle.open, candle.high, candle.low, candle.close].reduce((a, b) => (Math.abs(b - rawPrice) < Math.abs(a - rawPrice) ? b : a))
    }
    return { x, y, plotW, mainPlotH, time: timeSec, price, candle }
  }, [getCoordinates, isMagnet])

  const wantsToDraw =
    !compact && !drawingsLocked && activeTool !== 'cursor' && activeTool !== 'crosshair'
  const isDrawingMode = wantsToDraw && !!user

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const pt = getChartPoint(e.clientX, e.clientY)
    if (!pt) return
    canvas.setPointerCapture(e.pointerId)

    if (pt.x > pt.plotW) {
      mouseRef.current.isScalingPrice = true
      mouseRef.current.panStartY = e.clientY
      mouseRef.current.scaleStartMin = viewRef.current.priceMin
      mouseRef.current.scaleStartMax = viewRef.current.priceMax
      viewRef.current.autoScale = false
      setAutoScaleUi(false)
      setCursorStyle('cursor-ns-resize')
      return
    }

    if (pt.y > pt.mainPlotH) {
      mouseRef.current.isPanning = true
      mouseRef.current.panStartX = e.clientX
      mouseRef.current.panStartY = e.clientY
      mouseRef.current.panStartIdx = viewRef.current.startIdx
      mouseRef.current.panEndIdx = viewRef.current.endIdx
      mouseRef.current.panStartMin = viewRef.current.priceMin
      mouseRef.current.panStartMax = viewRef.current.priceMax
      setCursorStyle('cursor-ew-resize')
      return
    }

    if (wantsToDraw && !user) {
      requireAuth('Sign in with Google to draw on the chart and save your analysis.')
      return
    }

    if (isDrawingMode) {
      if (activeTool === 'horizontal_line' || activeTool === 'vertical_line' || activeTool === 'cross_line') {
        const id = addDrawing({
          symbol,
          tool: activeTool,
          p1: { time: pt.time, price: pt.price },
          p2: { time: pt.time, price: pt.price },
          color: activeDrawingColor,
          lineWidth: activeLineWidth,
        })
        setSelectedDrawingId(id)
        setActiveTool('crosshair')
        return
      }
      if (activeTool === 'text' || activeTool === 'callout') {
        const id = addDrawing({
          symbol,
          tool: activeTool,
          p1: { time: pt.time, price: pt.price },
          p2: { time: pt.time, price: pt.price },
          color: activeDrawingColor,
          lineWidth: activeLineWidth,
          text: '',
        })
        setSelectedDrawingId(id)
        setEditingTextId(id)
        setActiveTool('crosshair')
        return
      }
      if (activeTool === 'long_position') {
        const entry = pt.price
        const target = entry * 1.025
        const stop = entry * 0.9875
        const dur = timeframe.includes('d') ? 86400 * 20 : 3600 * 18
        const id = addDrawing({
          symbol,
          tool: 'long_position',
          p1: { time: pt.time, price: entry },
          p2: { time: pt.time + dur, price: target },
          color: '#089981',
          targetPrice: target,
          stopPrice: stop,
        })
        setSelectedDrawingId(id)
        setActiveTool('crosshair')
        return
      }
      if (activeTool === 'short_position') {
        const entry = pt.price
        const target = entry * 0.975
        const stop = entry * 1.0125
        const dur = timeframe.includes('d') ? 86400 * 20 : 3600 * 18
        const id = addDrawing({
          symbol,
          tool: 'short_position',
          p1: { time: pt.time, price: entry },
          p2: { time: pt.time + dur, price: target },
          color: '#f23645',
          targetPrice: target,
          stopPrice: stop,
        })
        setSelectedDrawingId(id)
        setActiveTool('crosshair')
        return
      }
      // Fibonacci / Gann tools use TradingView's click-then-click placement.
      if (isClickTool(activeTool)) {
        const anchor = { time: pt.time, price: pt.price }
        if (!isDrawingRef.current) {
          isDrawingRef.current = true
          draftAnchorsRef.current = [anchor]
          setDraftDrawing({
            symbol,
            tool: activeTool,
            p1: anchor,
            p2: anchor,
            color: activeDrawingColor,
            lineWidth: activeLineWidth,
            fibLevels: activeTool === 'fibonacci_retracement' ? FIBONACCI_LEVELS : undefined,
          })
          return
        }

        const required = isThreeAnchorTool(activeTool) ? 3 : 2
        const anchors = [...draftAnchorsRef.current, anchor]
        draftAnchorsRef.current = anchors
        if (anchors.length >= required) {
          const id = addDrawing({
            symbol,
            tool: activeTool,
            p1: anchors[0],
            p2: anchors[1],
            ...(required >= 3 && anchors[2] ? { p3: anchors[2] } : {}),
            color: activeDrawingColor,
            lineWidth: activeLineWidth,
            fibLevels: activeTool === 'fibonacci_retracement' ? FIBONACCI_LEVELS : undefined,
          })
          setSelectedDrawingId(id)
          setDraftDrawing(null)
          draftAnchorsRef.current = []
          isDrawingRef.current = false
          setActiveTool('crosshair')
          return
        }
        setDraftDrawing({
          symbol,
          tool: activeTool,
          p1: anchors[0],
          p2: anchors[1] ?? anchor,
          color: activeDrawingColor,
          lineWidth: activeLineWidth,
        })
        return
      }

      isDrawingRef.current = true
      setDraftDrawing({
        symbol,
        tool: activeTool,
        p1: { time: pt.time, price: pt.price },
        p2: { time: pt.time, price: pt.price },
        color: activeDrawingColor,
        lineWidth: activeLineWidth,
      })
      return
    }

    if (!drawingsHidden && !drawingsLocked) {
      const hit = findDrawingHit(pt.x, pt.y)
      if (hit) {
        setSelectedDrawingId(hit.drawing.id)
        mouseRef.current.dragDrawingId = hit.drawing.id
        mouseRef.current.dragHandle = hit.part
        mouseRef.current.dragStartPoint = { time: pt.time, price: pt.price }
        mouseRef.current.dragOriginalP1 = { ...hit.drawing.p1 }
        mouseRef.current.dragOriginalP2 = { ...hit.drawing.p2 }
        mouseRef.current.dragOriginalP3 = hit.drawing.p3 ? { ...hit.drawing.p3 } : { time: 0, price: 0 }
        mouseRef.current.dragOriginalTarget = hit.drawing.targetPrice ?? hit.drawing.p2.price
        mouseRef.current.dragOriginalStop = hit.drawing.stopPrice ?? hit.drawing.p1.price

        if (hit.part === 'target' || hit.part === 'stop') setCursorStyle('cursor-ns-resize')
        else if (hit.part === 'width') setCursorStyle('cursor-ew-resize')
        else if (hit.part === 'body') setCursorStyle('cursor-move')
        else setCursorStyle('cursor-crosshair')

        render()
        return
      }
    }

    // Free 2D Panning Start (Anywhere Horizontally & Vertically!)
    setSelectedDrawingId(null)
    mouseRef.current.isPanning = true
    mouseRef.current.panStartX = e.clientX
    mouseRef.current.panStartY = e.clientY
    mouseRef.current.panStartIdx = viewRef.current.startIdx
    mouseRef.current.panEndIdx = viewRef.current.endIdx
    mouseRef.current.panStartMin = viewRef.current.priceMin
    mouseRef.current.panStartMax = viewRef.current.priceMax
    setCursorStyle('cursor-grabbing')
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    mouseRef.current.x = e.clientX - rect.left
    mouseRef.current.y = e.clientY - rect.top

    if (mouseRef.current.isScalingPrice) {
      const dy = e.clientY - mouseRef.current.panStartY
      const span = mouseRef.current.scaleStartMax - mouseRef.current.scaleStartMin
      const mid = (mouseRef.current.scaleStartMax + mouseRef.current.scaleStartMin) / 2
      const factor = Math.max(0.15, 1 + dy * 0.005)
      viewRef.current.priceMin = mid - (span * factor) / 2
      viewRef.current.priceMax = mid + (span * factor) / 2
      render()
      return
    }

    if (mouseRef.current.dragDrawingId && mouseRef.current.dragHandle) {
      const pt = getChartPoint(e.clientX, e.clientY)
      if (pt) {
        const id = mouseRef.current.dragDrawingId
        const handle = mouseRef.current.dragHandle
        const origP1 = mouseRef.current.dragOriginalP1
        const origP2 = mouseRef.current.dragOriginalP2
        const origP3 = mouseRef.current.dragOriginalP3
        const origTarget = mouseRef.current.dragOriginalTarget
        const origStop = mouseRef.current.dragOriginalStop
        const start = mouseRef.current.dragStartPoint

        if (handle === 'p1') {
          updateDrawing(id, { p1: { time: pt.time, price: pt.price } })
        } else if (handle === 'p2') {
          updateDrawing(id, { p2: { time: pt.time, price: pt.price } })
        } else if (handle === 'p3') {
          updateDrawing(id, { p3: { time: pt.time, price: pt.price } })
        } else if (handle === 'target') {
          updateDrawing(id, { targetPrice: pt.price, p2: { time: origP2.time, price: pt.price } })
        } else if (handle === 'stop') {
          updateDrawing(id, { stopPrice: pt.price })
        } else if (handle === 'entry') {
          const dp = pt.price - origP1.price
          updateDrawing(id, {
            p1: { time: origP1.time, price: pt.price },
            targetPrice: origTarget + dp,
            stopPrice: origStop + dp,
          })
        } else if (handle === 'width') {
          updateDrawing(id, { p2: { time: pt.time, price: origP2.price } })
        } else if (handle === 'body') {
          const dt = pt.time - start.time
          const dp = pt.price - start.price
          updateDrawing(id, {
            p1: { time: origP1.time + dt, price: origP1.price + dp },
            p2: { time: origP2.time + dt, price: origP2.price + dp },
            ...(origP3.time || origP3.price
              ? { p3: { time: origP3.time + dt, price: origP3.price + dp } }
              : {}),
            targetPrice: origTarget + dp,
            stopPrice: origStop + dp,
          })
        }
      }
      render()
      return
    }

    // Free 2D Panning (Horizontal + Vertical)
    if (mouseRef.current.isPanning) {
      const plotW = rect.width - PRICE_AXIS_W
      const mainPlotH = rect.height - TIME_AXIS_H
      const barCount = mouseRef.current.panEndIdx - mouseRef.current.panStartIdx
      const barsShift = ((e.clientX - mouseRef.current.panStartX) / plotW) * barCount
      viewRef.current.startIdx = mouseRef.current.panStartIdx - barsShift
      viewRef.current.endIdx = mouseRef.current.panEndIdx - barsShift

      const dy = e.clientY - mouseRef.current.panStartY
      if (Math.abs(dy) > 3) {
        viewRef.current.autoScale = false
        setAutoScaleUi(false)
      }
      if (!viewRef.current.autoScale) {
        const priceSpan = mouseRef.current.panStartMax - mouseRef.current.panStartMin
        const priceShift = (dy / Math.max(100, mainPlotH)) * priceSpan
        viewRef.current.priceMin = mouseRef.current.panStartMin + priceShift
        viewRef.current.priceMax = mouseRef.current.panStartMax + priceShift
      }

      render()
      return
    }

    const pt = getChartPoint(e.clientX, e.clientY)
    if (pt) {
      setHoverCandle(pt.candle)
      if (isDrawingRef.current && draftDrawing) {
        if (draftAnchorsRef.current.length === 2 && isThreeAnchorTool(draftDrawing.tool)) {
          setDraftDrawing({ ...draftDrawing, p3: { time: pt.time, price: pt.price } })
        } else {
          setDraftDrawing({ ...draftDrawing, p2: { time: pt.time, price: pt.price } })
        }
      } else if (!isDrawingMode && !drawingsHidden) {
        const hit = findDrawingHit(pt.x, pt.y)
        if (hit) {
          if (hit.part === 'target' || hit.part === 'stop') setCursorStyle('cursor-ns-resize')
          else if (hit.part === 'width') setCursorStyle('cursor-ew-resize')
          else if (hit.part === 'body') setCursorStyle('cursor-move')
          else setCursorStyle('cursor-crosshair')
        }
        else if (pt.x > pt.plotW) setCursorStyle('cursor-ns-resize')
        else setCursorStyle('cursor-grab')
      }
    }
    render()
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId)
    }

    mouseRef.current.isPanning = false
    mouseRef.current.isScalingPrice = false
    mouseRef.current.dragDrawingId = null
    mouseRef.current.dragHandle = null

    // Click-placed tools are finalised on the next pointer-down, not on release.
    if (isDrawingRef.current && draftDrawing && !isClickTool(draftDrawing.tool)) {
      isDrawingRef.current = false
      const newId = addDrawing(draftDrawing)
      setSelectedDrawingId(newId)
      setDraftDrawing(null)
      setActiveTool('crosshair')
    }

    setCursorStyle(isDrawingMode ? 'cursor-crosshair' : 'cursor-grab')
    render()
  }

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const { startIdx, endIdx } = viewRef.current
    const span = endIdx - startIdx
    const zoomFactor = e.deltaY > 0 ? 1.12 : 0.88
    const newSpan = Math.max(15, Math.min(800, span * zoomFactor))
    viewRef.current.startIdx = endIdx - newSpan
    viewRef.current.endIdx = endIdx + (newSpan - span) * 0.1
    render()
  }

  const resetChartView = () => {
    viewRef.current.autoScale = true
    setAutoScaleUi(true)
    const len = klinesRef.current.length
    if (len > 0) {
      viewRef.current.startIdx = Math.max(0, len - 130)
      viewRef.current.endIdx = len + 8
    }
    render()
  }

  const toggleLogScale = () => {
    viewRef.current.isLog = !viewRef.current.isLog
    setLogScaleUi(viewRef.current.isLog)
    render()
  }

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getChartPoint(e.clientX, e.clientY)
    if (pt) {
      const hit = findDrawingHit(pt.x, pt.y)
      if (hit) {
        setSelectedDrawingId(hit.drawing.id)
        if (hit.drawing.tool === 'text' || hit.drawing.tool === 'callout') {
          setEditingTextId(hit.drawing.id)
          return
        }
        if (hit.drawing.tool === 'fibonacci_retracement' || hit.drawing.tool === 'fibonacci_extension') {
          setFibTab('levels')
          setFibPanelOpen(true)
          return
        }
        setTimeout(() => toolbarLabelInputRef.current?.focus(), 10)
        return
      }
    }
    resetChartView()
  }

  const handleQuickTrade = (side: 'BUY' | 'SELL') => {
    toast.success(`Paper Order: ${side} ${orderQty} ${symbol.replace('USDT', '')} @ $${currentPrice.toLocaleString()}`)
  }

  const handleRangePreset = (days: number) => {
    const data = klinesRef.current
    if (data.length === 0) return
    viewRef.current.autoScale = true
    setAutoScaleUi(true)
    const count = Math.min(data.length, Math.max(20, Math.floor(days * 24)))
    viewRef.current.startIdx = Math.max(0, data.length - count)
    viewRef.current.endIdx = data.length + 8
    render()
  }

  const activeCandle = hoverCandle || (klinesRef.current.length > 0 ? klinesRef.current[klinesRef.current.length - 1] : null)
  const isUpCandle = activeCandle ? activeCandle.close >= activeCandle.open : changePercent >= 0
  const baseName = symbol.replace('USDT', '')
  const marketAsset = GLOBAL_MARKETS[symbol.toUpperCase()]
  const titleText = marketAsset ? marketAsset.name : `${baseName} / TetherUS`
  const exchangeText = marketAsset ? marketAsset.exchange : 'Binance'
  const priceDec = marketAsset ? marketAsset.priceDecimals : 2

  return (
    <div ref={containerRef} className="group relative w-full h-full bg-white overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        className={`w-full ${compact ? 'h-full' : 'h-[calc(100%-28px)]'} block ${cursorStyle}`}
      />

      {/* ── Top-Left Exact TradingView Legend & Order Boxes ── */}
      {!compact && (
        <div className="absolute top-2.5 left-3 z-10 flex flex-col gap-1.5 pointer-events-none">
          {/* Row 1: Symbol Name + Status + OHLC */}
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#131722]">
            <div className="flex items-center gap-1.5 font-semibold">
              <SymbolIcon symbol={symbol} size={18} />
              <span>{titleText}</span>
              <span className="text-[#787b86]">·</span>
              <span>{timeframe.toUpperCase()}</span>
              <span className="text-[#787b86]">·</span>
              <span>{exchangeText}</span>
            </div>
            <span
              title={
                dataSource.closed
                  ? 'Market closed — showing the last real price from the previous session'
                  : 'Market open'
              }
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                dataSource.closed
                  ? 'bg-[#f0f3fa] text-[#787b86]'
                  : 'bg-[#e6f7f1] text-[#089981]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  dataSource.closed ? 'bg-[#787b86]' : 'bg-[#089981]'
                }`}
              />
              {dataSource.closed ? 'Market Closed' : 'Market Open'}
            </span>
            {activeCandle && (
              <div className="flex items-center gap-2 text-xs tabular-nums ml-1">
                <span><span className="text-[#787b86]">O</span><span className={isUpCandle ? 'text-[#089981]' : 'text-[#f23645]'}>{activeCandle.open.toFixed(priceDec)}</span></span>
                <span><span className="text-[#787b86]">H</span><span className={isUpCandle ? 'text-[#089981]' : 'text-[#f23645]'}>{activeCandle.high.toFixed(priceDec)}</span></span>
                <span><span className="text-[#787b86]">L</span><span className={isUpCandle ? 'text-[#089981]' : 'text-[#f23645]'}>{activeCandle.low.toFixed(priceDec)}</span></span>
                <span><span className="text-[#787b86]">C</span><span className={isUpCandle ? 'text-[#089981]' : 'text-[#f23645]'}>{activeCandle.close.toFixed(priceDec)}</span></span>
                <span className={changePercent >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                  {change >= 0 ? '+' : ''}{change.toFixed(priceDec)} ({changePercent >= 0 ? '+' : ''}{changePercent.toFixed(2)}%)
                </span>
              </div>
            )}
          </div>

          {/* Row 2: Instant SELL / Qty / BUY Boxes (Exact TradingView style) */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              onClick={() => handleQuickTrade('SELL')}
              className="flex flex-col items-center justify-center px-3 py-0.5 rounded border border-[#f23645]/60 bg-white hover:bg-[#fff5f5] transition-colors shadow-sm"
            >
              <span className="text-[11px] font-semibold text-[#f23645] tabular-nums">
                {(currentPrice || ohlc.close).toLocaleString('en-US', { minimumFractionDigits: priceDec, maximumFractionDigits: priceDec })}
              </span>
              <span className="text-[9px] font-bold text-[#f23645] leading-none">SELL</span>
            </button>

            <input
              type="text"
              value={orderQty}
              onChange={(e) => setOrderQty(e.target.value)}
              className="w-10 text-center text-[11px] text-[#131722] bg-white border border-transparent hover:border-[#e0e3eb] focus:border-[#2962ff] rounded py-1 outline-none tabular-nums"
            />

            <button
              onClick={() => handleQuickTrade('BUY')}
              className="flex flex-col items-center justify-center px-3 py-0.5 rounded border border-[#2962ff]/60 bg-white hover:bg-[#f0f6ff] transition-colors shadow-sm"
            >
              <span className="text-[11px] font-semibold text-[#2962ff] tabular-nums">
                {(currentPrice || ohlc.close).toLocaleString('en-US', { minimumFractionDigits: priceDec, maximumFractionDigits: priceDec })}
              </span>
              <span className="text-[9px] font-bold text-[#2962ff] leading-none">BUY</span>
            </button>
          </div>

          {/* Row 3: Vol · BTC + Active Indicators */}
          <div className="text-xs text-[#131722] flex items-center gap-1.5">
            <span>Vol · {baseName}</span>
            <span className="text-[#2962ff] font-medium tabular-nums">
              {fmtVol(activeCandle ? activeCandle.volume : volume)}
            </span>
          </div>

          {activeIndicators.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              {activeIndicators.map((ind) => (
                <span
                  key={ind.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/90 border border-[#e0e3eb] text-[11px] text-[#131722] shadow-sm"
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ind.color }} />
                  <span className="font-medium">{ind.type}({Object.values(ind.params).join(',')})</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Bottom-Left: Enlarged User Channel Logo + Always-Visible ChartFlow Pro Logo ── */}
      {!compact && (
        <div className="absolute bottom-14 left-5 z-10 select-none pointer-events-none flex flex-col items-start gap-2.5 transition-all">
          {brandLogo && (
            <div className="flex items-center gap-3.5 px-4 py-2.5 rounded-2xl bg-white/92 backdrop-blur-md border border-[#e0e3eb] shadow-[0_10px_30px_rgba(19,23,34,0.12)]">
              <img
                src={brandLogo}
                alt={brandName || 'Channel logo'}
                className="h-16 sm:h-20 max-w-[220px] w-auto object-contain rounded-xl"
              />
              {brandName.trim() && (
                <span className="text-[16px] sm:text-[18px] font-extrabold tracking-tight text-[#131722] border-l border-[#e0e3eb] pl-3.5 pr-1">
                  {brandName.trim()}
                </span>
              )}
            </div>
          )}

          <div className="flex items-baseline drop-shadow-sm opacity-90">
            <span className="text-[24px] sm:text-[27px] font-black tracking-tight text-[#131722] font-['Trebuchet_MS',-apple-system,BlinkMacSystemFont,sans-serif]">
              ChartFlow
            </span>
            <span className="ml-1.5 text-[26px] sm:text-[29px] font-black italic tracking-wider text-[#ff3b5c] font-serif">
              Pro
            </span>
          </div>
        </div>
      )}

      {/* ── Inline Floating Text Editor for Text / Callout Tools ── */}
      {(() => {
        if (!editingTextId) return null
        const target = drawings.find((d) => d.id === editingTextId && d.symbol === symbol)
        const coords = getCoordinates()
        if (!target || !coords) return null
        const rawX = coords.idxToX(coords.timeToIdx(target.p1.time)) + (target.tool === 'callout' ? 12 : 0)
        const rawY = coords.priceToY(target.p1.price) - (target.tool === 'callout' ? 38 : 30)
        const left = Math.max(8, Math.min(coords.plotW - 240, rawX))
        const top = Math.max(8, Math.min(coords.mainPlotH - 40, rawY))
        return (
          <div
            style={{ left, top }}
            className="absolute z-40 flex items-center gap-1.5 bg-white border-2 border-[#2962ff] rounded-lg shadow-xl px-2 py-1"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <input
              ref={inlineTextInputRef}
              type="text"
              dir="auto"
              value={target.text || ''}
              onChange={(e) => updateDrawing(target.id, { text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault()
                  if (!target.text?.trim()) updateDrawing(target.id, { text: 'Note' })
                  setEditingTextId(null)
                }
              }}
              onBlur={() => {
                if (!target.text?.trim()) updateDrawing(target.id, { text: 'Note' })
                setEditingTextId(null)
              }}
              placeholder="اكتب ملاحظتك هنا..."
              className="w-48 sm:w-56 text-xs font-semibold text-[#131722] bg-transparent outline-none px-1 py-0.5"
            />
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                if (!target.text?.trim()) updateDrawing(target.id, { text: 'Note' })
                setEditingTextId(null)
              }}
              className="px-2 py-0.5 rounded bg-[#2962ff] text-white text-[11px] font-bold"
            >
              OK
            </button>
          </div>
        )
      })()}

      {/* ── Floating Selected Drawing Toolbar (White TradingView Style) ── */}
      {selectedDrawing && (
        <>
        <div className="absolute top-3 right-24 z-30 flex flex-wrap items-center bg-white border border-[#e0e3eb] rounded-lg shadow-lg px-2.5 py-1.5 gap-2 max-w-[calc(100%-7rem)]">
          <span className="text-[11px] font-medium text-[#787b86] capitalize border-r border-[#e0e3eb] pr-2">
            {selectedDrawing.tool.replace(/_/g, ' ')}
          </span>
          <label className="flex items-center gap-1.5 bg-[#f8f9fd] border border-[#e0e3eb] focus-within:border-[#2962ff] rounded-md px-2 py-0.5">
            <Type className="w-3.5 h-3.5 text-[#5d606b] shrink-0" />
            <input
              ref={toolbarLabelInputRef}
              type="text"
              dir="auto"
              value={selectedDrawing.text || ''}
              onChange={(e) => updateDrawing(selectedDrawing.id, { text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              }}
              placeholder="اكتب اسماً أو ملاحظة..."
              maxLength={48}
              className="w-32 sm:w-40 text-[11px] font-semibold text-[#131722] placeholder:text-[#9598a1] bg-transparent outline-none"
            />
            {selectedDrawing.text && (
              <button
                type="button"
                onClick={() => updateDrawing(selectedDrawing.id, { text: '' })}
                title="Clear label"
                className="text-[#9598a1] hover:text-[#131722]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </label>
          {(selectedDrawing.tool === 'fibonacci_retracement' || selectedDrawing.tool === 'fibonacci_extension') && (
            <button
              onClick={() => { setFibTab('levels'); setFibPanelOpen(!fibPanelOpen) }}
              title="Fibonacci Retracement settings (double-click the drawing)"
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium ${
                fibPanelOpen ? 'bg-[#e3effd] text-[#2962ff]' : 'text-[#131722] hover:bg-[#f0f3fa]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" /> Levels
            </button>
          )}
          <div className="flex items-center gap-1.5 border-r border-[#e0e3eb] pr-2">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c}
                onClick={() => updateDrawing(selectedDrawing.id, { color: c })}
                style={{ backgroundColor: c }}
                className={`w-4 h-4 rounded-full transition-transform hover:scale-125 ${selectedDrawing.color === c ? 'ring-2 ring-[#2962ff] ring-offset-1' : ''
                  }`}
              />
            ))}
          </div>
          <button
            onClick={() => duplicateDrawing(selectedDrawing.id)}
            title="Duplicate"
            className="p-1 rounded hover:bg-[#f0f3fa] text-[#131722]"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              removeDrawing(selectedDrawing.id)
              setSelectedDrawingId(null)
            }}
            title="Delete (Del)"
            className="p-1 rounded hover:bg-[#fff0f1] text-[#f23645]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSelectedDrawingId(null)}
            className="p-1 rounded hover:bg-[#f0f3fa] text-[#787b86]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {fibPanelOpen && (selectedDrawing.tool === 'fibonacci_retracement' || selectedDrawing.tool === 'fibonacci_extension') && (
          <div
            className="absolute inset-0 z-50 flex items-center justify-center bg-[#131722]/30"
            onMouseDown={(e) => { if (e.target === e.currentTarget) setFibPanelOpen(false) }}
          >
            <div className="w-[min(540px,94%)] max-h-[88%] flex flex-col bg-white border border-[#d8dce5] rounded-lg shadow-2xl text-[#131722]">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#e0e3eb]">
                <div className="flex items-center gap-2">
                  <Spline className="w-4 h-4 text-[#2962ff]" />
                  <span className="text-[13px] font-semibold">
                    {selectedDrawing.tool === 'fibonacci_extension'
                      ? 'Fibonacci Extension'
                      : 'Fibonacci Retracement'}
                  </span>
                </div>
                <button onClick={() => setFibPanelOpen(false)} className="p-1 rounded hover:bg-[#f0f3fa]">
                  <X className="w-4 h-4 text-[#787b86]" />
                </button>
              </div>

              <div className="flex gap-5 px-4 border-b border-[#e0e3eb]">
                {(['levels', 'style'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setFibTab(tab)}
                    className={`py-2 text-[12px] font-medium capitalize border-b-2 -mb-[1px] ${
                      fibTab === tab ? 'border-[#2962ff] text-[#2962ff]' : 'border-transparent text-[#787b86] hover:text-[#131722]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-3">
                {fibTab === 'levels' ? (
                  <>
                    <div className="text-[10px] font-bold uppercase tracking-wide text-[#787b86] mb-2">
                      Active levels · value / ratio / colour
                    </div>
                    <div className="space-y-1.5">
                      {[...fibLevelsOf(selectedDrawing)]
                        .sort((a, b) => a - b)
                        .map((lvl, idx) => {
                          const pct = Number((lvl * 100).toFixed(2))
                          const color = selectedDrawing.fibColors?.[String(lvl)] || fibColorFor(lvl, idx)
                          return (
                            <div key={lvl} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked
                                onChange={() => toggleFibLevel(lvl)}
                                title="Show level"
                              />
                              <input
                                type="number"
                                step="0.001"
                                defaultValue={pct}
                                onBlur={(e) => changeFibLevel(lvl, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                                }}
                                className="w-20 px-1.5 py-1 border border-[#d8dce5] rounded text-[11px] outline-none focus:border-[#2962ff]"
                              />
                              <span className="text-[11px] text-[#787b86]">%</span>
                              <span className="text-[11px] text-[#131722]">
                                {formatPriceWithPrecision(fibPriceAt(selectedDrawing, lvl), undefined)}
                              </span>
                              <input
                                type="color"
                                value={color}
                                onChange={(e) => setFibLevelColor(lvl, e.target.value)}
                                className="ml-auto w-8 h-6 p-0 border border-[#d8dce5] rounded cursor-pointer bg-white"
                              />
                            </div>
                          )
                        })}
                    </div>

                    <div className="text-[10px] font-bold uppercase tracking-wide text-[#787b86] mt-4 mb-2">
                      Add / remove from the 24 preset ratios
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {FIBONACCI_PRESETS.map((lvl) => {
                        const active = fibLevelsOf(selectedDrawing).some((l) => Math.abs(l - lvl) < 0.0005)
                        return (
                          <button
                            key={lvl}
                            onClick={() => toggleFibLevel(lvl)}
                            title={`${Number((lvl * 100).toFixed(1))}%`}
                            className={`py-1 rounded border text-[10px] font-semibold ${
                              active
                                ? 'border-[#2962ff] bg-[#e3effd] text-[#2962ff]'
                                : 'border-[#d8dce5] text-[#50535c] hover:bg-[#f0f3fa]'
                            }`}
                          >
                            {Number((lvl * 100).toFixed(1))}%
                          </button>
                        )
                      })}
                    </div>

                    <div className="flex gap-1.5 mt-3">
                      <input
                        value={fibNewLevel}
                        onChange={(e) => setFibNewLevel(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') addFibLevel(fibNewLevel) }}
                        placeholder="Custom ratio, e.g. 88.6 or 161.8"
                        className="flex-1 min-w-0 px-2 py-1.5 border border-[#d8dce5] rounded text-[11px] outline-none focus:border-[#2962ff]"
                      />
                      <button
                        onClick={() => addFibLevel(fibNewLevel)}
                        className="px-3 rounded bg-[#2962ff] text-white text-[11px] font-medium hover:bg-[#1e4fd7]"
                      >
                        Add
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3 text-[12px]">
                    {[
                      {
                        label: 'Level labels',
                        control: (
                          <input
                            type="checkbox"
                            checked={selectedDrawing.fibShowLabels !== false}
                            onChange={(e) => updateDrawing(selectedDrawing.id, { fibShowLabels: e.target.checked })}
                          />
                        ),
                      },
                      {
                        label: 'Label format',
                        control: (
                          <select
                            value={selectedDrawing.fibLabelFormat || 'both'}
                            onChange={(e) => updateDrawing(selectedDrawing.id, { fibLabelFormat: e.target.value as any })}
                            className="px-2 py-1 border border-[#d8dce5] rounded outline-none"
                          >
                            <option value="both">Percent + price</option>
                            <option value="percent">Percent only</option>
                            <option value="price">Price only</option>
                          </select>
                        ),
                      },
                      {
                        label: 'Line style',
                        control: (
                          <select
                            value={selectedDrawing.fibLineStyle || 'dashed'}
                            onChange={(e) => updateDrawing(selectedDrawing.id, { fibLineStyle: e.target.value as any })}
                            className="px-2 py-1 border border-[#d8dce5] rounded outline-none"
                          >
                            <option value="solid">Solid</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                        ),
                      },
                      {
                        label: 'Line width',
                        control: (
                          <select
                            value={selectedDrawing.lineWidth || 1.5}
                            onChange={(e) => updateDrawing(selectedDrawing.id, { lineWidth: Number(e.target.value) })}
                            className="px-2 py-1 border border-[#d8dce5] rounded outline-none"
                          >
                            <option value={1}>1</option>
                            <option value={1.5}>1.5</option>
                            <option value={2}>2</option>
                            <option value={3}>3</option>
                            <option value={4}>4</option>
                          </select>
                        ),
                      },
                      {
                        label: 'Font size',
                        control: (
                          <select
                            value={selectedDrawing.fibFontSize || 10}
                            onChange={(e) => updateDrawing(selectedDrawing.id, { fibFontSize: Number(e.target.value) })}
                            className="px-2 py-1 border border-[#d8dce5] rounded outline-none"
                          >
                            <option value={9}>9</option>
                            <option value={10}>10</option>
                            <option value={11}>11</option>
                            <option value={12}>12</option>
                          </select>
                        ),
                      },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between py-1.5 border-b border-[#f0f3fa]">
                        <span className="text-[#50535c]">{row.label}</span>
                        {row.control}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#e0e3eb] bg-[#fafbfc]">
                <button
                  onClick={() =>
                    updateDrawing(selectedDrawing.id, {
                      fibLevels: selectedDrawing.tool === 'fibonacci_extension'
                        ? FIBONACCI_EXTENSION_LEVELS
                        : FIBONACCI_LEVELS,
                      fibColors: {},
                      fibShowLabels: true,
                      fibLabelFormat: 'both',
                      fibLineStyle: 'dashed',
                      fibFontSize: 10,
                    })
                  }
                  className="text-[11px] font-medium text-[#787b86] hover:text-[#f23645]"
                >
                  Reset
                </button>
                <button
                  onClick={() => setFibPanelOpen(false)}
                  className="px-4 py-1.5 rounded bg-[#2962ff] text-white text-[11px] font-semibold hover:bg-[#1e4fd7]"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
        </>
      )}

      {/* ── Drawing Mode Hint ── */}
      {isDrawingMode && (
        <div className="absolute bottom-10 left-3 z-20 px-3 py-1.5 rounded-md bg-[#2962ff] text-white text-xs font-medium shadow-md flex items-center gap-2">
          <span>Drawing: {activeTool.replace(/_/g, ' ')}</span>
          <button onClick={() => setActiveTool('crosshair')} className="bg-black/20 px-1.5 py-0.5 rounded text-[10px]">
            Esc
          </button>
        </div>
      )}

      {/* Floating Hover Zoom / Reset Controls (TradingView style) */}
      {!compact && (
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 bg-white/95 backdrop-blur-md border border-[#e0e3eb] rounded-lg shadow-md px-1.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            onClick={() => {
              const { startIdx, endIdx } = viewRef.current
              const span = endIdx - startIdx
              const newSpan = Math.min(800, span * 1.2)
              viewRef.current.startIdx = endIdx - newSpan
              render()
            }}
            title="Zoom Out"
            className="p-1.5 rounded hover:bg-[#f0f3fa] text-[#131722] transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              const { startIdx, endIdx } = viewRef.current
              const span = endIdx - startIdx
              const newSpan = Math.max(15, span * 0.8)
              viewRef.current.startIdx = endIdx - newSpan
              render()
            }}
            title="Zoom In"
            className="p-1.5 rounded hover:bg-[#f0f3fa] text-[#131722] transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={resetChartView}
            title="Reset Chart View"
            className="p-1.5 rounded hover:bg-[#f0f3fa] text-[#131722] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── TradingView Bottom Time Range Bar (1D 5D 1M 3M 6M YTD 1Y 5Y All | UTC | % log auto) ── */}
      {!compact && (
        <div className="absolute bottom-0 left-0 right-0 h-[28px] bg-white border-t border-[#e0e3eb] flex items-center justify-between px-3 text-[12px] text-[#131722] z-10">
          <div className="flex items-center gap-1">
            {[
              { label: '1D', days: 1 },
              { label: '5D', days: 5 },
              { label: '1M', days: 30 },
              { label: '3M', days: 90 },
              { label: '6M', days: 180 },
              { label: 'YTD', days: 220 },
              { label: '1Y', days: 365 },
              { label: '5Y', days: 1825 },
              { label: 'All', days: 9999 },
            ].map((p) => (
              <button
                key={p.label}
                onClick={() => handleRangePreset(p.days)}
                className="px-2 py-0.5 rounded hover:bg-[#f0f3fa] text-[#131722] font-medium transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#131722]">
            <span className="tabular-nums">{utcTime} UTC</span>
            <span className="text-[#e0e3eb]">|</span>
            <button onClick={resetChartView} className="hover:text-[#2962ff]">%</button>
            <button
              onClick={toggleLogScale}
              title="Toggle logarithmic price scale"
              className={logScaleUi ? 'font-semibold text-[#2962ff]' : 'hover:text-[#2962ff]'}
            >
              log
            </button>
            <button
              onClick={resetChartView}
              className={`font-semibold ${autoScaleUi ? 'text-[#2962ff]' : 'text-[#131722]'}`}
            >
              auto
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
