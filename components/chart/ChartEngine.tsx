'use client'

import { useEffect, useRef, useCallback, useState } from 'react'
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  IChartApi,
  ISeriesApi,
  CandlestickData,
  HistogramData,
  Time,
  LineData,
  SeriesMarker,
} from 'lightweight-charts'
import { useChartStore, type ChartDrawing } from '@/store/chartStore'
import { fetchKlines, fetchTicker24h, binanceWS, type KlineData } from '@/lib/websocket/binance'
import {
  SMA, EMA, WMA, RSI, BollingerBands, VWAP,
  type OHLCV,
} from '@/lib/indicators/calculator'

interface ChartEngineProps {
  symbol: string
  timeframe: string
  compact?: boolean
}

const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

export default function ChartEngine({ symbol, timeframe, compact = false }: ChartEngineProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const indicatorSeriesRef = useRef<Map<string, ISeriesApi<'Line'>>>(new Map())
  const historicalRef = useRef<KlineData[]>([])

  const [draftDrawing, setDraftDrawing] = useState<Omit<ChartDrawing, 'id'> | null>(null)
  const isDraggingRef = useRef(false)

  const {
    chartType,
    activeTool,
    setActiveTool,
    isMagnet,
    drawingsLocked,
    drawingsHidden,
    drawings,
    addDrawing,
    activeIndicators,
    backtestResult,
    setCurrentPrice,
    setOHLC,
    setVolume,
    setPrevClose,
    set24hStats,
    setKlines,
    setConnected,
    setLoading,
  } = useChartStore()

  const [crosshairData, setCrosshairData] = useState<{ open: number; high: number; low: number; close: number } | null>(null)

  // ── Helper: Snap price to nearest OHLC if magnet is active ──
  const snapPrice = useCallback((timeSec: number, rawPrice: number): number => {
    if (!isMagnet || historicalRef.current.length === 0) return rawPrice
    let closest = historicalRef.current[0]
    let minDiff = Infinity
    for (const k of historicalRef.current) {
      const diff = Math.abs(Math.floor(k.time / 1000) - timeSec)
      if (diff < minDiff) {
        minDiff = diff
        closest = k
      }
    }
    const candidates = [closest.open, closest.high, closest.low, closest.close]
    return candidates.reduce((prev, curr) =>
      Math.abs(curr - rawPrice) < Math.abs(prev - rawPrice) ? curr : prev
    )
  }, [isMagnet])

  // ── Draw all annotations on the transparent canvas overlay ──
  const renderDrawings = useCallback(() => {
    const canvas = canvasRef.current
    const chart = chartRef.current
    const series = mainSeriesRef.current
    if (!canvas || !chart || !series) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const rect = canvas.getBoundingClientRect()
    if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
      canvas.width = Math.floor(rect.width * dpr)
      canvas.height = Math.floor(rect.height * dpr)
    }

    ctx.save()
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, rect.width, rect.height)

    if (drawingsHidden || compact) {
      ctx.restore()
      return
    }

    const symbolDrawings = drawings.filter((d) => d.symbol === symbol)
    const allToRender: Omit<ChartDrawing, 'id'>[] = draftDrawing
      ? [...symbolDrawings, draftDrawing]
      : symbolDrawings

    const timeScale = chart.timeScale()

    for (const d of allToRender) {
      const x1 = timeScale.timeToCoordinate(d.p1.time as Time)
      const y1 = series.priceToCoordinate(d.p1.price)
      const x2 = timeScale.timeToCoordinate(d.p2.time as Time)
      const y2 = series.priceToCoordinate(d.p2.price)

      if (y1 === null) continue

      ctx.strokeStyle = d.color || '#2962ff'
      ctx.fillStyle = d.color || '#2962ff'
      ctx.lineWidth = 1.5

      if (d.tool === 'horizontal_line') {
        ctx.beginPath()
        ctx.moveTo(0, y1)
        ctx.lineTo(rect.width - 55, y1)
        ctx.stroke()

        // Price label pill
        ctx.fillStyle = '#2962ff'
        ctx.fillRect(rect.width - 65, y1 - 9, 62, 18)
        ctx.fillStyle = '#ffffff'
        ctx.font = '10px "JetBrains Mono", monospace'
        ctx.fillText(d.p1.price.toFixed(2), rect.width - 60, y1 + 3.5)
        continue
      }

      if (x1 === null || x2 === null || y2 === null) continue

      if (d.tool === 'trend_line' || d.tool === 'ray' || d.tool === 'extended_line') {
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        if (d.tool === 'ray' && x2 !== x1) {
          const slope = (y2 - y1) / (x2 - x1)
          const endX = x2 > x1 ? rect.width : 0
          const endY = y1 + slope * (endX - x1)
          ctx.lineTo(endX, endY)
        } else {
          ctx.lineTo(x2, y2)
        }
        ctx.stroke()

        // Anchor dots
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(x1, y1, 3, 0, Math.PI * 2)
        ctx.arc(x2, y2, 3, 0, Math.PI * 2)
        ctx.fill()
      } else if (d.tool === 'rectangle') {
        const rx = Math.min(x1, x2)
        const ry = Math.min(y1, y2)
        const rw = Math.abs(x2 - x1)
        const rh = Math.abs(y2 - y1)
        ctx.fillStyle = 'rgba(41, 98, 255, 0.14)'
        ctx.fillRect(rx, ry, rw, rh)
        ctx.strokeRect(rx, ry, rw, rh)
      } else if (d.tool === 'fibonacci_retracement') {
        const leftX = Math.min(x1, x2)
        const rightX = Math.max(x1, x2)
        const diffPrice = d.p2.price - d.p1.price

        FIB_LEVELS.forEach((lvl, idx) => {
          const lvlPrice = d.p1.price + diffPrice * lvl
          const ly = series.priceToCoordinate(lvlPrice)
          if (ly === null) return

          const colors = ['#787b86', '#f23645', '#f0883e', '#089981', '#2962ff', '#8957e5', '#787b86']
          ctx.strokeStyle = colors[idx % colors.length]
          ctx.lineWidth = 1
          ctx.setLineDash(lvl === 0.5 || lvl === 0.618 ? [] : [4, 3])
          ctx.beginPath()
          ctx.moveTo(leftX, ly)
          ctx.lineTo(rightX, ly)
          ctx.stroke()
          ctx.setLineDash([])

          ctx.fillStyle = colors[idx % colors.length]
          ctx.font = '10px "JetBrains Mono", monospace'
          ctx.fillText(`${lvl} (${lvlPrice.toFixed(2)})`, leftX + 4, ly - 3)
        })
      } else if (d.tool === 'measure') {
        const rx = Math.min(x1, x2)
        const ry = Math.min(y1, y2)
        const rw = Math.abs(x2 - x1)
        const rh = Math.abs(y2 - y1)
        const pct = ((d.p2.price - d.p1.price) / d.p1.price) * 100
        const isPos = pct >= 0

        ctx.fillStyle = isPos ? 'rgba(8, 153, 129, 0.18)' : 'rgba(242, 54, 69, 0.18)'
        ctx.strokeStyle = isPos ? '#089981' : '#f23645'
        ctx.fillRect(rx, ry, rw, rh)
        ctx.strokeRect(rx, ry, rw, rh)

        const label = `${isPos ? '+' : ''}${(d.p2.price - d.p1.price).toFixed(2)} (${isPos ? '+' : ''}${pct.toFixed(2)}%)`
        ctx.fillStyle = isPos ? '#089981' : '#f23645'
        ctx.fillRect(rx, ry - 20, Math.max(130, label.length * 7), 18)
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 10px "JetBrains Mono", monospace'
        ctx.fillText(label, rx + 6, ry - 7)
      } else if (d.tool === 'long_position' || d.tool === 'short_position') {
        const isLong = d.tool === 'long_position'
        const leftX = Math.min(x1, x2)
        const width = Math.max(80, Math.abs(x2 - x1))
        const entryY = y1
        const targetY = y2
        const stopY = entryY + (entryY - targetY) * 0.5 // 2:1 R:R default

        // Target zone
        ctx.fillStyle = 'rgba(8, 153, 129, 0.22)'
        ctx.fillRect(leftX, Math.min(entryY, targetY), width, Math.abs(targetY - entryY))

        // Stop zone
        ctx.fillStyle = 'rgba(242, 54, 69, 0.22)'
        ctx.fillRect(leftX, Math.min(entryY, stopY), width, Math.abs(stopY - entryY))

        ctx.strokeStyle = '#d1d4dc'
        ctx.beginPath()
        ctx.moveTo(leftX, entryY)
        ctx.lineTo(leftX + width, entryY)
        ctx.stroke()

        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 10px "JetBrains Mono", monospace'
        ctx.fillText(`${isLong ? 'LONG' : 'SHORT'} R:R 2.00`, leftX + 6, entryY - 5)
      }
    }

    ctx.restore()
  }, [drawings, draftDrawing, drawingsHidden, compact, symbol])

  // ── Init TradingView-styled chart ──────────────────────────────
  const initChart = useCallback(() => {
    if (!containerRef.current) return
    if (chartRef.current) {
      chartRef.current.remove()
      chartRef.current = null
    }

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#0b0e14' },
        textColor: '#787b86',
        fontSize: 11,
        fontFamily: "'Inter', -apple-system, sans-serif",
      },
      grid: {
        vertLines: { color: 'rgba(36, 41, 54, 0.65)', style: LineStyle.Solid },
        horzLines: { color: 'rgba(36, 41, 54, 0.65)', style: LineStyle.Solid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#787b86',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2a2e39',
          labelVisible: true,
        },
        horzLine: {
          color: '#787b86',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2a2e39',
          labelVisible: true,
        },
      },
      rightPriceScale: {
        borderColor: '#242936',
        textColor: '#d1d4dc',
        scaleMargins: { top: 0.08, bottom: 0.22 },
        entireTextOnly: true,
      },
      timeScale: {
        borderColor: '#242936',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 10,
        barSpacing: compact ? 6 : 9,
      },
    })

    let mainSeries: ISeriesApi<any>
    if (chartType === 'bar') {
      mainSeries = chart.addBarSeries({
        upColor: '#089981',
        downColor: '#f23645',
      })
    } else if (chartType === 'line') {
      mainSeries = chart.addLineSeries({
        color: '#2962ff',
        lineWidth: 2,
      })
    } else if (chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        lineColor: '#2962ff',
        topColor: 'rgba(41, 98, 255, 0.32)',
        bottomColor: 'rgba(41, 98, 255, 0.0)',
        lineWidth: 2,
      })
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#089981',
        downColor: '#f23645',
        borderUpColor: '#089981',
        borderDownColor: '#f23645',
        wickUpColor: '#089981',
        wickDownColor: '#f23645',
      })
    }

    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
    })
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })

    chart.subscribeCrosshairMove((param) => {
      if (param.seriesData.has(mainSeries)) {
        const data = param.seriesData.get(mainSeries) as any
        if (data && data.open !== undefined) {
          setCrosshairData({ open: data.open, high: data.high, low: data.low, close: data.close })
        }
      }
      renderDrawings()
    })

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      renderDrawings()
    })

    const observer = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        })
        renderDrawings()
      }
    })
    observer.observe(containerRef.current)
    chart.applyOptions({
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    })

    chartRef.current = chart
    mainSeriesRef.current = mainSeries
    volumeSeriesRef.current = volSeries

    return () => {
      observer.disconnect()
      chart.remove()
      chartRef.current = null
    }
  }, [chartType, compact])

  // ── Load historical data ──────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!mainSeriesRef.current) return
    setLoading(true)
    try {
      const [klines, ticker] = await Promise.all([
        fetchKlines(symbol, timeframe, 1000),
        fetchTicker24h(symbol).catch(() => null),
      ])

      historicalRef.current = klines
      if (!compact) setKlines(klines)

      if (chartType === 'line' || chartType === 'area') {
        const lineData: LineData[] = klines.map((k) => ({
          time: Math.floor(k.time / 1000) as Time,
          value: k.close,
        }))
        mainSeriesRef.current.setData(lineData)
      } else {
        const candles: CandlestickData[] = klines.map((k) => ({
          time: Math.floor(k.time / 1000) as Time,
          open: k.open,
          high: k.high,
          low: k.low,
          close: k.close,
        }))
        mainSeriesRef.current.setData(candles)
      }

      const volumes: HistogramData[] = klines.map((k) => ({
        time: Math.floor(k.time / 1000) as Time,
        value: k.volume,
        color: k.close >= k.open ? 'rgba(8, 153, 129, 0.35)' : 'rgba(242, 54, 69, 0.35)',
      }))
      volumeSeriesRef.current?.setData(volumes)
      chartRef.current?.timeScale().fitContent()

      const last = klines[klines.length - 1]
      const prev = klines[klines.length - 2]
      if (last && !compact) {
        setCurrentPrice(last.close)
        setOHLC(last.open, last.high, last.low, last.close)
        setVolume(last.volume)
      }
      if (prev && !compact) setPrevClose(prev.close)
      if (ticker && !compact) {
        set24hStats(ticker.high24h, ticker.low24h, ticker.volume24h, ticker.change, ticker.changePercent)
      }
      renderDrawings()
    } catch (err) {
      console.error('Failed to load chart data:', err)
    } finally {
      setLoading(false)
    }
  }, [symbol, timeframe, chartType, compact])

  // ── Live WebSocket stream ─────────────────────────────────────
  useEffect(() => {
    if (!mainSeriesRef.current) return
    if (!compact) setConnected(false)

    const unsub = binanceWS.subscribeKline(symbol, timeframe, (kline) => {
      if (!compact) setConnected(true)
      const time = Math.floor(kline.time / 1000) as Time

      if (chartType === 'line' || chartType === 'area') {
        mainSeriesRef.current?.update({ time, value: kline.close })
      } else {
        mainSeriesRef.current?.update({ time, open: kline.open, high: kline.high, low: kline.low, close: kline.close })
      }
      volumeSeriesRef.current?.update({
        time,
        value: kline.volume,
        color: kline.close >= kline.open ? 'rgba(8, 153, 129, 0.35)' : 'rgba(242, 54, 69, 0.35)',
      })

      if (!compact) {
        setCurrentPrice(kline.close)
        setOHLC(kline.open, kline.high, kline.low, kline.close)
        setVolume(kline.volume)
      }
    })

    return () => {
      unsub()
      if (!compact) setConnected(false)
    }
  }, [symbol, timeframe, chartType, compact])

  // ── Render Indicators ─────────────────────────────────────────
  useEffect(() => {
    if (!chartRef.current || historicalRef.current.length === 0) return

    indicatorSeriesRef.current.forEach((series) => {
      try {
        chartRef.current?.removeSeries(series)
      } catch {}
    })
    indicatorSeriesRef.current.clear()

    const closes = historicalRef.current.map((k) => k.close)
    const times = historicalRef.current.map((k) => Math.floor(k.time / 1000) as Time)
    const ohlcv: OHLCV[] = historicalRef.current.map((k) => ({
      time: k.time, open: k.open, high: k.high, low: k.low, close: k.close, volume: k.volume,
    }))

    activeIndicators.forEach((indicator) => {
      if (!indicator.visible || !chartRef.current) return

      try {
        if (indicator.type === 'SMA' || indicator.type === 'EMA' || indicator.type === 'WMA') {
          const period = indicator.params.period || 20
          const values = indicator.type === 'SMA' ? SMA(closes, period) : indicator.type === 'EMA' ? EMA(closes, period) : WMA(closes, period)
          const series = chartRef.current.addLineSeries({
            color: indicator.color,
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          })
          series.setData(values.map((v, i) => (v !== null ? { time: times[i], value: v } : null)).filter(Boolean) as LineData[])
          indicatorSeriesRef.current.set(indicator.id, series)
        } else if (indicator.type === 'VWAP') {
          const values = VWAP(ohlcv)
          const series = chartRef.current.addLineSeries({
            color: indicator.color,
            lineWidth: 2,
            lineStyle: LineStyle.Dotted,
            priceLineVisible: false,
            lastValueVisible: false,
          })
          series.setData(values.map((v, i) => ({ time: times[i], value: v })))
          indicatorSeriesRef.current.set(indicator.id, series)
        } else if (indicator.type === 'BB') {
          const bb = BollingerBands(closes, indicator.params.period || 20, indicator.params.std || 2)
          ;(['upper', 'middle', 'lower'] as const).forEach((key) => {
            const series = chartRef.current!.addLineSeries({
              color: indicator.color,
              lineWidth: 1,
              lineStyle: key === 'middle' ? LineStyle.Dashed : LineStyle.Solid,
              priceLineVisible: false,
              lastValueVisible: false,
            })
            series.setData(bb.map((v, i) => (v[key] !== null ? { time: times[i], value: v[key] as number } : null)).filter(Boolean) as LineData[])
            indicatorSeriesRef.current.set(`${indicator.id}_${key}`, series)
          })
        } else if (indicator.type === 'RSI') {
          const values = RSI(closes, indicator.params.period || 14)
          const series = chartRef.current.addLineSeries({
            color: indicator.color,
            lineWidth: 1,
            priceScaleId: 'rsi',
            priceLineVisible: false,
          })
          chartRef.current.priceScale('rsi').applyOptions({ scaleMargins: { top: 0.78, bottom: 0.02 } })
          series.setData(values.map((v, i) => (v !== null ? { time: times[i], value: v } : null)).filter(Boolean) as LineData[])
          indicatorSeriesRef.current.set(indicator.id, series)
        }
      } catch (e) {
        console.error('Indicator error:', indicator.type, e)
      }
    })
  }, [activeIndicators, historicalRef.current.length, chartType])

  // ── Render Backtest Markers on Chart ──────────────────────────
  useEffect(() => {
    if (!mainSeriesRef.current || chartType === 'line' || chartType === 'area') return
    if (!backtestResult || backtestResult.trades.length === 0) {
      mainSeriesRef.current.setMarkers([])
      return
    }
    const markers: SeriesMarker<Time>[] = []
    backtestResult.trades.forEach((t) => {
      markers.push({
        time: Math.floor(t.entryTime / 1000) as Time,
        position: 'belowBar',
        color: '#089981',
        shape: 'arrowUp',
        text: `BUY @ ${t.entryPrice.toFixed(1)}`,
      })
      markers.push({
        time: Math.floor(t.exitTime / 1000) as Time,
        position: 'aboveBar',
        color: t.pnlPercent >= 0 ? '#2962ff' : '#f23645',
        shape: 'arrowDown',
        text: `${t.pnlPercent >= 0 ? '+' : ''}${t.pnlPercent.toFixed(1)}%`,
      })
    })
    markers.sort((a, b) => (a.time as number) - (b.time as number))
    mainSeriesRef.current.setMarkers(markers)
  }, [backtestResult, chartType])

  // ── Lifecycle ─────────────────────────────────────────────────
  useEffect(() => {
    const cleanup = initChart()
    return cleanup
  }, [initChart])

  useEffect(() => {
    if (chartRef.current) loadData()
  }, [loadData])

  useEffect(() => {
    renderDrawings()
  }, [renderDrawings])

  // ── Interactive Drawing Mouse Handlers ────────────────────────
  const isDrawingMode = !compact && !drawingsLocked && activeTool !== 'cursor' && activeTool !== 'crosshair'

  const getCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const chart = chartRef.current
    const series = mainSeriesRef.current
    if (!canvas || !chart || !series) return null

    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    const timeVal = chart.timeScale().coordinateToTime(x)
    const priceVal = series.coordinateToPrice(y)
    if (timeVal === null || priceVal === null) return null

    const snapped = snapPrice(timeVal as number, priceVal)
    return { time: timeVal as number, price: snapped }
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingMode) return
    const pt = getCoords(e)
    if (!pt) return

    if (activeTool === 'horizontal_line') {
      addDrawing({
        symbol,
        tool: 'horizontal_line',
        p1: pt,
        p2: pt,
        color: '#2962ff',
      })
      setActiveTool('crosshair')
      return
    }

    isDraggingRef.current = true
    setDraftDrawing({
      symbol,
      tool: activeTool,
      p1: pt,
      p2: pt,
      color: '#2962ff',
    })
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current || !draftDrawing) return
    const pt = getCoords(e)
    if (!pt) return
    setDraftDrawing({ ...draftDrawing, p2: pt })
  }

  const handleMouseUp = () => {
    if (!isDraggingRef.current || !draftDrawing) return
    isDraggingRef.current = false
    addDrawing(draftDrawing)
    setDraftDrawing(null)
    setActiveTool('crosshair')
  }

  return (
    <div className="relative w-full h-full bg-[#0b0e14]">
      <div ref={containerRef} className="w-full h-full" />

      {/* Interactive Drawing Canvas Overlay */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className={`absolute inset-0 w-full h-full z-10 ${
          isDrawingMode ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
        }`}
      />

      {/* Active Tool Banner */}
      {isDrawingMode && (
        <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded bg-[#2962ff] text-white text-[11px] font-medium shadow-lg flex items-center gap-2">
          <span>Drawing: {activeTool.replace('_', ' ').toUpperCase()}</span>
          <button
            onClick={() => setActiveTool('crosshair')}
            className="text-white/80 hover:text-white underline text-[10px]"
          >
            Cancel (Esc)
          </button>
        </div>
      )}

      {/* Top-Left Legend */}
      {!compact && (
        <div className="absolute top-2.5 left-3 flex flex-col pointer-events-none select-none z-10">
          <div className="flex items-center gap-2">
            <span className="font-bold text-xs text-[#d1d4dc] tracking-wide">{symbol}</span>
            <span className="text-[11px] text-[#787b86]">• {timeframe.toUpperCase()} • BINANCE</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
          </div>

          {crosshairData && (
            <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums mt-0.5">
              <span><span className="text-[#787b86]">O </span><span className={crosshairData.close >= crosshairData.open ? 'text-[#089981]' : 'text-[#f23645]'}>{crosshairData.open.toFixed(2)}</span></span>
              <span><span className="text-[#787b86]">H </span><span className="text-[#089981]">{crosshairData.high.toFixed(2)}</span></span>
              <span><span className="text-[#787b86]">L </span><span className="text-[#f23645]">{crosshairData.low.toFixed(2)}</span></span>
              <span><span className="text-[#787b86]">C </span><span className={crosshairData.close >= crosshairData.open ? 'text-[#089981]' : 'text-[#f23645]'}>{crosshairData.close.toFixed(2)}</span></span>
            </div>
          )}

          {/* Active Indicators Pills */}
          {activeIndicators.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-1">
              {activeIndicators.map((ind) => (
                <span
                  key={ind.id}
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#131722]/80 border border-[#242936] text-[#d1d4dc] flex items-center gap-1"
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ind.color }} />
                  {ind.type}({Object.values(ind.params).join(',')})
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
