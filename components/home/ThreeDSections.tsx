'use client'

import { useRef, useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'framer-motion'
import {
  ArrowUpRight,
  ArrowUpDown,
  Search,
  Bookmark,
  Flame,
  ChevronRight,
  Activity,
  TrendingUp,
  TrendingDown,
} from 'lucide-react'
import CustomChartEngine from '@/components/chart/CustomChartEngine'
import SymbolIcon from '@/components/chart/SymbolIcon'
import type { TickerData } from '@/lib/websocket/binance'
import type { Timeframe, SavedStrategy } from '@/store/chartStore'

const HERO_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']
const HERO_TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d']

// ── 1. Reusable 3D Specular Tilt Card ──────────────────────────────────
function Tilt3DCard({
  children,
  className = '',
  intensity = 8,
}: {
  children: React.ReactNode
  className?: string
  intensity?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const mx = useMotionValue(0)
  const my = useMotionValue(0)

  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [intensity, -intensity]), {
    stiffness: 200,
    damping: 25,
  })
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-intensity, intensity]), {
    stiffness: 200,
    damping: 25,
  })
  const glareX = useSpring(useTransform(mx, [-0.5, 0.5], [0, 100]), { stiffness: 200, damping: 25 })
  const glareY = useSpring(useTransform(my, [-0.5, 0.5], [0, 100]), { stiffness: 200, damping: 25 })

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    mx.set((e.clientX - rect.left) / rect.width - 0.5)
    my.set((e.clientY - rect.top) / rect.height - 0.5)
  }

  const handleMouseLeave = () => {
    mx.set(0)
    my.set(0)
  }

  return (
    <div style={{ perspective: '1200px' }}>
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative transition-shadow duration-300 ${className}`}
      >
        <motion.div
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 hover:opacity-100 transition-opacity duration-300 z-20"
          style={{
            background: useTransform(
              [glareX, glareY],
              ([x, y]) =>
                `radial-gradient(circle at ${x}% ${y}%, rgba(255,123,28,0.08) 0%, transparent 60%)`
            ),
          }}
        />
        {children}
      </motion.div>
    </div>
  )
}

// ── 2. Crisp SVG Sparkline Curve ───────────────────────────────────────
function SparklineSVG({ up, seed = 1 }: { up: boolean; seed?: number }) {
  const color = up ? '#059669' : '#e11d48'
  const points = useMemo(() => {
    const arr: number[] = []
    let v = up ? 38 : 14
    for (let i = 0; i <= 20; i++) {
      const wave = Math.sin(i * 0.7 + seed * 2) * 5 + Math.cos(i * 1.3 + seed) * 3
      v = up ? 38 - i * 1.2 + wave : 14 + i * 1.2 + wave
      arr.push(Math.max(6, Math.min(44, v)))
    }
    return arr
  }, [up, seed])

  const pathD = points.map((y, i) => `${i === 0 ? 'M' : 'L'} ${i * 10} ${y}`).join(' ')
  const areaD = `${pathD} L 200 50 L 0 50 Z`
  const gradId = `spark-${up ? 'up' : 'dn'}-${seed}`

  return (
    <svg viewBox="0 0 200 50" className="w-full h-14 overflow-visible" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={pathD} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ── 3. 60FPS 3D Particle Market Sphere ─────────────────────────────────
function Market3DSphere({ coins }: { coins: TickerData[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rotRef = useRef({ x: 0.3, y: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId = 0
    const pts: { x: number; y: number; z: number; label?: string; up?: boolean }[] = []
    const N = 85
    const goldenAngle = Math.PI * (3 - Math.sqrt(5))

    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const theta = goldenAngle * i
      const coin = coins[i % Math.max(1, coins.length)]
      pts.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        label: i % 7 === 0 && coin ? coin.symbol.replace('USDT', '') : undefined,
        up: coin ? coin.changePercent >= 0 : true,
      })
    }

    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const rect = canvas.getBoundingClientRect()
      const w = rect.width
      const h = rect.height
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr)
          canvas.height = Math.floor(h * dpr)
        }
        ctx.save()
        ctx.scale(dpr, dpr)
        ctx.clearRect(0, 0, w, h)

        rotRef.current.y += 0.0035
        const rx = rotRef.current.x
        const ry = rotRef.current.y
        const cosX = Math.cos(rx)
        const sinX = Math.sin(rx)
        const cosY = Math.cos(ry)
        const sinY = Math.sin(ry)

        const radius = Math.min(w, h) * 0.37
        const cx = w / 2
        const cy = h / 2

        const projected = pts.map((p) => {
          const x1 = p.x * cosY - p.z * sinY
          const z1 = p.z * cosY + p.x * sinY
          const y2 = p.y * cosX - z1 * sinX
          const z2 = z1 * cosX + p.y * sinX
          const scale = 2.4 / (2.4 - z2)
          return {
            sx: cx + x1 * radius * scale,
            sy: cy + y2 * radius * scale,
            z: z2,
            scale,
            label: p.label,
            up: p.up,
          }
        })

        ctx.lineWidth = 0.7
        for (let i = 0; i < projected.length; i++) {
          if (projected[i].z < -0.2) continue
          for (let j = i + 1; j < projected.length; j++) {
            if (projected[j].z < -0.2) continue
            const dx = projected[i].sx - projected[j].sx
            const dy = projected[i].sy - projected[j].sy
            const dist = Math.hypot(dx, dy)
            if (dist < radius * 0.42) {
              const alpha = (1 - dist / (radius * 0.42)) * 0.2 * ((projected[i].z + 1) / 2)
              ctx.strokeStyle = `rgba(15, 23, 42, ${alpha})`
              ctx.beginPath()
              ctx.moveTo(projected[i].sx, projected[i].sy)
              ctx.lineTo(projected[j].sx, projected[j].sy)
              ctx.stroke()
            }
          }
        }

        projected
          .sort((a, b) => a.z - b.z)
          .forEach((p) => {
            const alpha = Math.max(0.25, (p.z + 1) / 2)
            ctx.fillStyle = p.up
              ? `rgba(5, 150, 105, ${alpha})`
              : `rgba(255, 59, 92, ${alpha})`
            ctx.beginPath()
            ctx.arc(p.sx, p.sy, (p.label ? 4.2 : 2.2) * p.scale, 0, Math.PI * 2)
            ctx.fill()

            if (p.label && p.z > 0.1) {
              ctx.fillStyle = `rgba(15, 23, 42, ${alpha})`
              ctx.font = 'bold 12px "JetBrains Mono", monospace'
              ctx.fillText(p.label, p.sx + 8, p.sy + 4)
            }
          })

        ctx.restore()
      }
      animId = requestAnimationFrame(draw)
    }

    animId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(animId)
  }, [coins])

  return (
    <canvas
      ref={canvasRef}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        const nx = (e.clientX - rect.left) / rect.width - 0.5
        const ny = (e.clientY - rect.top) / rect.height - 0.5
        rotRef.current.x = 0.3 + ny * 0.6
        rotRef.current.y += nx * 0.02
      }}
      className="w-full h-full block cursor-crosshair"
    />
  )
}

interface ThreeDSectionsProps {
  heroSymbol: string
  setHeroSymbol: (s: string) => void
  heroTimeframe: Timeframe
  setHeroTimeframe: (tf: Timeframe) => void
  livePrices: Record<string, TickerData>
  screenerData: TickerData[]
  savedStrategies: SavedStrategy[]
}

export default function ThreeDSections({
  heroSymbol,
  setHeroSymbol,
  heroTimeframe,
  setHeroTimeframe,
  livePrices,
  screenerData,
  savedStrategies,
}: ThreeDSectionsProps) {
  const router = useRouter()
  const [summaryTab, setSummaryTab] = useState<'top' | 'gainers' | 'losers' | 'volume'>('top')
  const [screenerQuery, setScreenerQuery] = useState('')
  const [sortBy, setSortBy] = useState<'volume' | 'change' | 'price'>('volume')
  const [sortDesc, setSortDesc] = useState(true)

  const stageRef = useRef<HTMLDivElement>(null)
  const stageX = useMotionValue(0)
  const stageY = useMotionValue(0)
  const stageRotX = useSpring(useTransform(stageY, [-0.5, 0.5], [3.5, -3.5]), { stiffness: 160, damping: 26 })
  const stageRotY = useSpring(useTransform(stageX, [-0.5, 0.5], [-4.5, 4.5]), { stiffness: 160, damping: 26 })

  const summaryCards = useMemo(() => {
    if (screenerData.length === 0) return []
    if (summaryTab === 'gainers') {
      return [...screenerData].sort((a, b) => b.changePercent - a.changePercent).slice(0, 4)
    }
    if (summaryTab === 'losers') {
      return [...screenerData].sort((a, b) => a.changePercent - b.changePercent).slice(0, 4)
    }
    if (summaryTab === 'volume') {
      return [...screenerData].sort((a, b) => b.volume24h * b.price - a.volume24h * a.price).slice(0, 4)
    }
    return HERO_SYMBOLS.map((s) => livePrices[s]).filter(Boolean) as TickerData[]
  }, [screenerData, livePrices, summaryTab])

  const heatmapCoins = useMemo(() => {
    return [...screenerData]
      .sort((a, b) => b.volume24h * b.price - a.volume24h * a.price)
      .slice(0, 9)
  }, [screenerData])

  const filteredScreener = useMemo(() => {
    const q = screenerQuery.trim().toUpperCase()
    const list = q ? screenerData.filter((t) => t.symbol.includes(q)) : screenerData
    return [...list]
      .sort((a, b) => {
        const valA = sortBy === 'volume' ? a.volume24h * a.price : sortBy === 'change' ? a.changePercent : a.price
        const valB = sortBy === 'volume' ? b.volume24h * b.price : sortBy === 'change' ? b.changePercent : b.price
        return sortDesc ? valB - valA : valA - valB
      })
      .slice(0, 10)
  }, [screenerData, screenerQuery, sortBy, sortDesc])

  const handleSort = (col: 'volume' | 'change' | 'price') => {
    if (sortBy === col) setSortDesc(!sortDesc)
    else {
      setSortBy(col)
      setSortDesc(true)
    }
  }

  return (
    <div className="bg-white text-slate-900">
      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 1: "WHERE THE WORLD DOES MARKETS" — 3D SUPERCHART STAGE
         ═══════════════════════════════════════════════════════════════════ */}
      <section id="workbench" className="relative py-28 px-6 bg-white overflow-hidden">
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[440px] rounded-full bg-gradient-to-r from-[#ff416c]/10 via-[#ff7b1c]/10 to-slate-200/30 blur-[120px]" />

        <div className="max-w-[1400px] mx-auto space-y-12 relative z-10">
          <div className="text-center max-w-4xl mx-auto space-y-5">
            <h2 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold text-slate-950 tracking-tight leading-[1.08]">
              Where the world{' '}
              <span className="bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] bg-clip-text text-transparent">
                does markets
              </span>
            </h2>
            <p className="text-lg sm:text-xl text-slate-500 max-w-2xl mx-auto leading-relaxed">
              Join traders analyzing real-time price action on our custom 60FPS Canvas engine.
            </p>
          </div>

          {/* 3D Perspective Stage */}
          <div
            ref={stageRef}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              stageX.set((e.clientX - rect.left) / rect.width - 0.5)
              stageY.set((e.clientY - rect.top) / rect.height - 0.5)
            }}
            onMouseLeave={() => {
              stageX.set(0)
              stageY.set(0)
            }}
            style={{ perspective: '1600px' }}
          >
            <motion.div
              style={{
                rotateX: stageRotX,
                rotateY: stageRotY,
                transformStyle: 'preserve-3d',
              }}
              className="rounded-3xl border border-zinc-800 bg-[#09090b] shadow-[0_40px_110px_-20px_rgba(0,0,0,0.38)] overflow-hidden"
            >
              {/* Chart Switcher Bar */}
              <div className="h-14 border-b border-zinc-800 px-5 flex flex-wrap items-center justify-between gap-3 bg-[#111113]">
                <div className="flex items-center gap-2">
                  {HERO_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      onClick={() => setHeroSymbol(sym)}
                      className={`px-4 py-1.5 rounded-lg text-sm font-mono font-bold transition-all ${
                        heroSymbol === sym
                          ? 'bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] text-white shadow-md'
                          : 'text-zinc-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {sym.replace('USDT', '')}/USDT
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {HERO_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      onClick={() => setHeroTimeframe(tf)}
                      className={`px-3 py-1 rounded-md text-xs font-mono font-semibold transition-colors ${
                        heroTimeframe === tf
                          ? 'bg-white/10 text-[#ff7b3b]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                  <div className="w-[1px] h-5 bg-white/10 mx-2" />
                  <Link
                    href={`/chart/${heroSymbol}`}
                    className="px-4 py-1.5 rounded-lg bg-white text-zinc-950 hover:bg-zinc-100 text-sm font-bold flex items-center gap-1.5 transition-all"
                  >
                    <span>Launch SuperCharts</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>

              {/* Large Crisp Custom Canvas Chart */}
              <div className="h-[540px] w-full bg-[#09090b]">
                <CustomChartEngine symbol={heroSymbol} timeframe={heroTimeframe} compact />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 2: TRADINGVIEW "MARKET SUMMARY" WITH SPARKLINES & 3D HEATMAP
         ═══════════════════════════════════════════════════════════════════ */}
      <section id="heatmap" className="py-24 px-6 bg-slate-50/70 border-t border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-3">
              <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-950 tracking-tight">
                Market summary
              </h2>
              <p className="text-base sm:text-lg text-slate-500">
                Live spot quotes, 24h momentum sparklines, and 3D liquidity topology.
              </p>
            </div>

            {/* Category Tabs */}
            <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
              {[
                { id: 'top', label: 'Major Pairs' },
                { id: 'gainers', label: 'Top Gainers' },
                { id: 'losers', label: 'Top Losers' },
                { id: 'volume', label: 'High Volume' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSummaryTab(tab.id as any)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    summaryTab === tab.id
                      ? 'bg-slate-950 text-white'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4 Large Sparkline Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {summaryCards.map((c, idx) => {
              const isUp = c.changePercent >= 0
              return (
                <Tilt3DCard key={c.symbol} intensity={8}>
                  <Link
                    href={`/chart/${c.symbol}`}
                    className="block rounded-2xl bg-white border border-slate-200 hover:border-slate-300 p-6 shadow-sm hover:shadow-xl transition-all space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <SymbolIcon symbol={c.symbol} size={36} />
                        <div>
                          <div className="text-lg font-extrabold text-slate-950">
                            {c.symbol.replace('USDT', '')}
                            <span className="text-slate-400 font-normal">/USDT</span>
                          </div>
                          <div className="text-xs text-slate-400 font-mono">BINANCE SPOT</div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold font-mono ${
                          isUp ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        {isUp ? '+' : ''}{c.changePercent.toFixed(2)}%
                      </span>
                    </div>

                    <div className="text-2xl font-extrabold font-mono tabular-nums text-slate-950">
                      ${c.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                    </div>

                    <SparklineSVG up={isUp} seed={idx + 1} />
                  </Link>
                </Tilt3DCard>
              )
            })}
          </div>

          {/* 3D Sphere + 3D Porcelain Heatmap */}
          <div className="grid lg:grid-cols-12 gap-8 items-center pt-4">
            <div className="lg:col-span-5 h-[380px] rounded-3xl border border-slate-200 bg-white shadow-sm relative overflow-hidden">
              <Market3DSphere coins={heatmapCoins} />
              <div className="absolute top-5 left-6">
                <div className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[#ff5e3a]" />
                  <span>3D Liquidity Sphere</span>
                </div>
                <div className="text-xs text-slate-400 mt-0.5">Hover to orbit live market nodes</div>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4">
              {heatmapCoins.map((c) => {
                const isUp = c.changePercent >= 0
                return (
                  <Tilt3DCard key={c.symbol} intensity={12}>
                    <Link
                      href={`/chart/${c.symbol}`}
                      className={`block rounded-2xl border p-5 h-32 flex flex-col justify-between bg-white shadow-sm hover:shadow-xl transition-all ${
                        isUp ? 'border-emerald-200 hover:border-emerald-400' : 'border-rose-200 hover:border-rose-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <SymbolIcon symbol={c.symbol} size={24} />
                          <span className="font-extrabold text-slate-950 text-base">{c.symbol.replace('USDT', '')}</span>
                        </div>
                        <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                          ${((c.volume24h * c.price) / 1e6).toFixed(0)}M
                        </span>
                      </div>
                      <div className="font-mono tabular-nums">
                        <div className="text-sm text-slate-500">
                          ${c.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                        </div>
                        <div className={`text-lg font-extrabold ${isUp ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {isUp ? '+' : ''}{c.changePercent.toFixed(2)}%
                        </div>
                      </div>
                    </Link>
                  </Tilt3DCard>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 3: COMMUNITY IDEAS & SAVED STRATEGIES VAULT
         ═══════════════════════════════════════════════════════════════════ */}
      <section id="vault" className="py-24 px-6 bg-white border-t border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-950 tracking-tight">
                Community &amp; Strategy Vault
              </h2>
              <p className="text-base sm:text-lg text-slate-500">
                Explore, save, and backtest trading strategies directly on live market candles.
              </p>
            </div>
            <Link
              href={`/chart/${heroSymbol}`}
              className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <span>Open Strategy Editor</span>
              <ArrowUpRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {savedStrategies.slice(0, 6).map((strat, idx) => (
              <Tilt3DCard key={strat.id} intensity={8}>
                <Link
                  href={`/chart/${heroSymbol}`}
                  className="block rounded-2xl bg-white border border-slate-200 hover:border-[#ff7b1c]/60 shadow-sm hover:shadow-xl overflow-hidden h-full flex flex-col justify-between transition-all"
                >
                  {/* Mini Chart Preview Header */}
                  <div className="bg-slate-50 border-b border-slate-100 p-5">
                    <SparklineSVG up={idx % 2 === 0} seed={idx + 5} />
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ff5e3a]">
                          <Bookmark className="w-3.5 h-3.5" /> STRATEGY
                        </span>
                        <span className="text-xs font-mono text-slate-400">{strat.updatedAt}</span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-950">{strat.name}</h3>
                      <p className="text-sm text-slate-500 mt-2 leading-relaxed">{strat.description}</p>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-slate-100 text-sm font-mono">
                      {strat.lastResult ? (
                        <span className={strat.lastResult.netProfitPercent >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                          {strat.lastResult.netProfitPercent >= 0 ? '+' : ''}
                          {strat.lastResult.netProfitPercent.toFixed(1)}% ({strat.lastResult.symbol})
                        </span>
                      ) : (
                        <span className="text-[#ff5e3a] font-bold">Ready to Backtest</span>
                      )}
                      <span className="text-slate-700 font-sans font-semibold flex items-center gap-1">
                        Launch <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              </Tilt3DCard>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 4: LIVE SPOT MARKET SCREENER
         ═══════════════════════════════════════════════════════════════════ */}
      <section id="screener" className="py-24 px-6 bg-slate-50/70 border-t border-slate-200/80">
        <div className="max-w-[1400px] mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight flex items-center gap-3">
                <Activity className="w-7 h-7 text-emerald-600" />
                <span>Live Spot Market Screener</span>
              </h2>
              <p className="text-base text-slate-500">
                Real-time Binance USDT pairs. Click any row to open the full 60FPS terminal.
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={screenerQuery}
                onChange={(e) => setScreenerQuery(e.target.value)}
                placeholder="Filter symbol (e.g. SOL, XRP)..."
                className="w-full bg-white border border-slate-200 focus:border-[#ff5e3a] rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-950 outline-none shadow-sm transition-colors"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-6 py-4">Symbol</th>
                    <th onClick={() => handleSort('price')} className="px-6 py-4 text-right cursor-pointer hover:text-slate-950 select-none">
                      <span className="inline-flex items-center gap-1.5">Last Price <ArrowUpDown className="w-3.5 h-3.5" /></span>
                    </th>
                    <th onClick={() => handleSort('change')} className="px-6 py-4 text-right cursor-pointer hover:text-slate-950 select-none">
                      <span className="inline-flex items-center gap-1.5">24h Change <ArrowUpDown className="w-3.5 h-3.5" /></span>
                    </th>
                    <th className="px-6 py-4 text-right hidden md:table-cell">24h High</th>
                    <th className="px-6 py-4 text-right hidden md:table-cell">24h Low</th>
                    <th onClick={() => handleSort('volume')} className="px-6 py-4 text-right cursor-pointer hover:text-slate-950 select-none">
                      <span className="inline-flex items-center gap-1.5">24h Volume <ArrowUpDown className="w-3.5 h-3.5" /></span>
                    </th>
                    <th className="px-6 py-4 text-right">Terminal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {filteredScreener.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center font-sans text-slate-400">
                        Loading live Binance markets...
                      </td>
                    </tr>
                  ) : (
                    filteredScreener.map((t) => {
                      const isUp = t.changePercent >= 0
                      const quoteVol = t.volume24h * t.price
                      return (
                        <tr
                          key={t.symbol}
                          onClick={() => router.push(`/chart/${t.symbol}`)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="px-6 py-4 font-sans font-bold text-slate-950 text-base">
                            <div className="flex items-center gap-3">
                              <SymbolIcon symbol={t.symbol} size={28} />
                              <div>
                                {t.symbol.replace('USDT', '')}
                                <span className="text-slate-400 font-normal text-sm">/USDT</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right text-slate-900 font-semibold">
                            ${t.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className={`px-6 py-4 text-right font-bold ${isUp ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {isUp ? '+' : ''}{t.changePercent.toFixed(2)}%
                          </td>
                          <td className="px-6 py-4 text-right text-slate-500 hidden md:table-cell">
                            ${t.high24h.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-6 py-4 text-right text-slate-500 hidden md:table-cell">
                            ${t.low24h.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                          </td>
                          <td className="px-6 py-4 text-right text-slate-700">
                            ${(quoteVol / 1e6).toFixed(2)}M
                          </td>
                          <td className="px-6 py-4 text-right font-sans">
                            <span className="text-[#ff5e3a] hover:underline font-semibold inline-flex items-center gap-1">
                              Open <ChevronRight className="w-4 h-4" />
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════
          SECTION 5: GLOBAL SCALE STATS BAND (TRADINGVIEW LOVE SECTION)
         ═══════════════════════════════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-white border-t border-slate-200/80">
        <div className="max-w-[1200px] mx-auto text-center space-y-14">
          <h2 className="text-4xl sm:text-5xl font-extrabold text-slate-950 tracking-tight">
            Built for speed. Engineered for precision.
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="text-4xl sm:text-5xl font-extrabold text-slate-950 font-mono">60 FPS</div>
              <div className="text-base text-slate-500 mt-2">Custom Canvas Engine</div>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-extrabold bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] bg-clip-text text-transparent font-mono">
                &lt; 15ms
              </div>
              <div className="text-base text-slate-500 mt-2">Direct Exchange WS</div>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-extrabold text-slate-950 font-mono">1,000+</div>
              <div className="text-base text-slate-500 mt-2">Live Spot Markets</div>
            </div>
            <div>
              <div className="text-4xl sm:text-5xl font-extrabold text-emerald-600 font-mono">100%</div>
              <div className="text-base text-slate-500 mt-2">Serverless &amp; Free</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
