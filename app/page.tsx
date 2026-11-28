'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Search, Globe, User, ChevronDown } from 'lucide-react'
import ThreeDSections from '@/components/home/ThreeDSections'
import SymbolSearch from '@/components/chart/SymbolSearch'
import {
  binanceWS,
  fetchAllTickers,
  fetchTicker24h,
  type TickerData,
} from '@/lib/websocket/binance'
import { useChartStore, type Timeframe } from '@/store/chartStore'

const HERO_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']

export default function HomePortal() {
  const { savedStrategies } = useChartStore()

  const [heroSymbol, setHeroSymbol] = useState('BTCUSDT')
  const [heroTimeframe, setHeroTimeframe] = useState<Timeframe>('1h')
  const [showSearch, setShowSearch] = useState(false)

  const [livePrices, setLivePrices] = useState<Record<string, TickerData>>({})
  const [screenerData, setScreenerData] = useState<TickerData[]>([])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowSearch(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    const unsubs: (() => void)[] = []

    HERO_SYMBOLS.forEach(async (sym) => {
      try {
        const t = await fetchTicker24h(sym)
        setLivePrices((prev) => ({ ...prev, [sym]: t }))
      } catch {}

      const unsub = binanceWS.subscribeTicker(sym, (ticker) => {
        setLivePrices((prev) => ({ ...prev, [sym]: ticker }))
      })
      unsubs.push(unsub)
    })

    fetchAllTickers()
      .then((all) => setScreenerData(all))
      .catch(() => {})

    return () => unsubs.forEach((u) => u())
  }, [])

  return (
    <div className="min-h-screen bg-black text-[#d1d4dc] selection:bg-[#ff5e3a]/30">
      {/* ── TRADINGVIEW-STYLE TOP NAVBAR (Prominent & Enlarged) ── */}
      <header className="fixed top-0 left-0 right-0 h-20 z-50 bg-gradient-to-b from-black/95 via-black/75 to-transparent backdrop-blur-md">
        <div className="max-w-[1480px] mx-auto h-full px-6 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-7">
            <Link href="/" className="flex items-center gap-3 group shrink-0">
              <svg className="w-9 h-9 text-white fill-current transition-transform group-hover:scale-105" viewBox="0 0 36 28">
                <path d="M14 22H7V11H0V4h14v18zM28 22h-8l7.5-18h8L28 22z" />
                <circle cx="20" cy="7.5" r="3.5" />
              </svg>
              <span className="font-extrabold text-white text-2xl tracking-tight">ChartFlow</span>
            </Link>

            <button
              onClick={() => setShowSearch(true)}
              className="hidden sm:flex items-center gap-3 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-sm text-white/75 hover:text-white transition-all w-52 md:w-64 shadow-inner"
            >
              <Search className="w-4 h-4 text-white/70" />
              <span>Search (Ctrl+K)</span>
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-8 text-[15px] font-semibold text-white/90">
            <Link href={`/chart/${heroSymbol}`} className="hover:text-white transition-colors">
              SuperCharts
            </Link>
            <a href="#heatmap" className="hover:text-white transition-colors">
              Markets
            </a>
            <a href="#screener" className="hover:text-white transition-colors">
              Screeners
            </a>
            <a href="#vault" className="hover:text-white transition-colors">
              Strategies
            </a>
            <Link href="/chart/ETHUSDT" className="hover:text-white transition-colors">
              Terminal
            </Link>
          </nav>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 text-sm font-medium text-white/85 px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer transition-colors">
              <Globe className="w-5 h-5" />
              <span>EN</span>
            </div>
            <Link
              href={`/chart/${heroSymbol}`}
              className="w-10 h-10 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              title="Open Trader Terminal"
            >
              <User className="w-5 h-5" />
            </Link>
            <Link
              href={`/chart/${heroSymbol}`}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-sm font-extrabold leading-tight text-center shadow-lg shadow-[#ff4b3a]/30 transition-all hover:scale-[1.02]"
            >
              <div>Launch Pro</div>
              <div className="text-[11px] font-semibold text-white/90">100% Free</div>
            </Link>
          </div>
        </div>
      </header>

      {/* ── FULL-BLEED CINEMATIC BLACK-HOLE HERO ── */}
      <section className="relative min-h-screen w-full flex items-center overflow-hidden bg-black pt-20">
        <div className="absolute inset-0 z-0">
          <img
            src="/images/hero-cosmos.jpg"
            alt="Cosmic Horizon"
            className="w-full h-full object-cover object-center opacity-95 scale-[1.02]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/25 to-black/50" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/50" />
        </div>

        <div className="relative z-10 max-w-[1360px] w-full mx-auto px-6 py-16 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <h1 className="text-5xl sm:text-6xl lg:text-[72px] font-extrabold tracking-tight leading-[1.05]">
              <span className="bg-gradient-to-r from-[#ff416c] via-[#ff6a3d] to-[#ffb347] bg-clip-text text-transparent">
                Trade Beyond
              </span>
            </h1>
            <p className="text-lg sm:text-xl text-white/90 font-normal leading-relaxed max-w-lg">
              The greatest charting terminal ever built.
              <br />
              Custom 60FPS engine, live orderbook &amp; strategy lab.
            </p>
          </div>

          <div className="lg:col-span-6 flex lg:justify-end">
            <div className="w-full max-w-[440px] rounded-2xl border border-white/15 bg-black/45 backdrop-blur-xl p-7 sm:p-8 shadow-2xl space-y-6">
              <div>
                <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
                  Zero-Lag Charts
                </h2>
                <p className="text-sm font-semibold text-[#ff7b3b] mt-1">
                  +Free forever · No backend required
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs text-white/80 font-medium">Live Exchange Feeds</div>
                <div className="grid grid-cols-4 gap-2.5">
                  {HERO_SYMBOLS.map((sym) => {
                    const t = livePrices[sym]
                    const isUp = t ? t.changePercent >= 0 : true
                    return (
                      <Link
                        key={sym}
                        href={`/chart/${sym}`}
                        className="rounded-xl bg-black/60 border border-white/10 hover:border-white/30 py-3 px-2 text-center transition-all group"
                      >
                        <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-white group-hover:text-[#ff7b3b] transition-colors">
                          {t ? (t.price >= 1000 ? `${(t.price / 1000).toFixed(1)}K` : t.price.toFixed(0)) : '—'}
                        </div>
                        <div className="text-[10px] font-semibold tracking-wider text-white/60 uppercase mt-0.5">
                          {sym.replace('USDT', '')}
                        </div>
                        <div className={`text-[10px] font-mono mt-0.5 ${isUp ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                          {t ? `${isUp ? '+' : ''}${t.changePercent.toFixed(1)}%` : '0.0%'}
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </div>

              <Link
                href={`/chart/${heroSymbol}`}
                className="block w-full py-3.5 rounded-xl bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-center font-bold text-sm shadow-lg shadow-[#ff4b3a]/30 transition-all"
              >
                Explore SuperCharts
              </Link>
            </div>
          </div>
        </div>

        <a
          href="#workbench"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-white/60 hover:text-white transition-colors animate-bounce"
          aria-label="Scroll to interactive 3D terminal"
        >
          <ChevronDown className="w-6 h-6" />
        </a>
      </section>

      {/* ── 3D INTERACTIVE SECTIONS BELOW THE HERO ── */}
      <ThreeDSections
        heroSymbol={heroSymbol}
        setHeroSymbol={setHeroSymbol}
        heroTimeframe={heroTimeframe}
        setHeroTimeframe={setHeroTimeframe}
        livePrices={livePrices}
        screenerData={screenerData}
        savedStrategies={savedStrategies}
      />

      <footer className="py-10 px-6 bg-slate-50 border-t border-slate-200 text-xs text-slate-500">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-950">ChartFlow Pro</span>
            <span>•</span>
            <span>3D Custom Canvas Trading Terminal</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/chart/BTCUSDT" className="hover:text-slate-950 transition-colors">BTC/USDT</Link>
            <Link href="/chart/ETHUSDT" className="hover:text-slate-950 transition-colors">ETH/USDT</Link>
            <Link href="/chart/SOLUSDT" className="hover:text-slate-950 transition-colors">SOL/USDT</Link>
          </div>
        </div>
      </footer>

      {showSearch && (
        <SymbolSearch currentSymbol={heroSymbol} onClose={() => setShowSearch(false)} />
      )}
    </div>
  )
}
