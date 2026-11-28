'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Search,
  CandlestickChart as CandleIcon,
  BarChart2,
  LineChart,
  AreaChart,
  Activity,
  LayoutGrid,
  Save,
  Maximize2,
  ChevronDown,
  Bell,
  Rewind,
  Undo2,
  Redo2,
  Camera,
  Settings,
  PlusCircle,
} from 'lucide-react'
import { useChartStore, type Timeframe, type ChartType, type LayoutMode } from '@/store/chartStore'
import SymbolIcon from '@/components/chart/SymbolIcon'
import { useAuth } from '@/components/auth/auth-context'
import UserMenu from '@/components/auth/UserMenu'
import { saveChartLayout } from '@/lib/supabase/sync'
import clsx from 'clsx'
import toast from 'react-hot-toast'

const TIMEFRAMES: { label: string; value: Timeframe }[] = [
  { label: '1m', value: '1m' },
  { label: '5m', value: '5m' },
  { label: '15m', value: '15m' },
  { label: '1h', value: '1h' },
  { label: '4h', value: '4h' },
  { label: 'D', value: '1d' },
  { label: 'W', value: '1w' },
]

const CHART_TYPES: { type: ChartType; label: string; icon: any }[] = [
  { type: 'candlestick', label: 'Candles', icon: CandleIcon },
  { type: 'hollow', label: 'Hollow Candles', icon: CandleIcon },
  { type: 'heikin_ashi', label: 'Heikin Ashi', icon: CandleIcon },
  { type: 'bar', label: 'Bars', icon: BarChart2 },
  { type: 'line', label: 'Line', icon: LineChart },
  { type: 'area', label: 'Area', icon: AreaChart },
]

interface HeaderProps {
  onOpenSearch: () => void
  onOpenIndicators: () => void
  onOpenAI: () => void
}

export default function TVHeader({ onOpenSearch, onOpenIndicators, onOpenAI }: HeaderProps) {
  const {
    symbol,
    timeframe,
    setTimeframe,
    chartType,
    setChartType,
    layoutMode,
    setLayoutMode,
    undoDrawing,
  } = useChartStore()

  const { user, requireAuth } = useAuth()

  const [typeDropdown, setTypeDropdown] = useState(false)
  const [layoutDropdown, setLayoutDropdown] = useState(false)

  const handleSaveChart = async () => {
    if (!requireAuth('Sign in with Google to save this chart to your workspace.')) return
    if (!user) return

    const state = useChartStore.getState()
    const saved = await saveChartLayout(user.id, symbol, {
      timeframe: state.timeframe,
      chartType: state.chartType,
      indicators: state.activeIndicators,
      drawings: state.drawings.filter((d) => d.symbol === symbol),
    })

    if (saved) toast.success('Chart saved to your workspace')
    else toast.error('Could not save the chart. Please try again.')
  }

  return (
    <header className="h-[40px] bg-white border-b border-[#e0e3eb] px-2 flex items-center justify-between text-[13px] text-[#131722] z-30 select-none shrink-0">
      {/* Left group */}
      <div className="flex items-center h-full gap-0.5">
        <Link
          href="/"
          className="flex items-center justify-center w-8 h-8 rounded hover:bg-[#f0f3fa] text-[#131722] transition-colors"
          title="Home"
        >
          <svg className="w-5 h-5 fill-current" viewBox="0 0 36 28">
            <path d="M14 22H7V11H0V4h14v18zM28 22h-8l7.5-18h8L28 22z" />
            <circle cx="20" cy="7.5" r="3.5" />
          </svg>
        </Link>

        {/* Symbol Search */}
        <button
          onClick={onOpenSearch}
          className="flex items-center gap-1.5 px-2.5 h-8 rounded hover:bg-[#f0f3fa] text-[#131722] font-bold text-[13px] transition-colors"
        >
          <Search className="w-4 h-4 text-[#131722]" />
          <SymbolIcon symbol={symbol} size={16} />
          <span>{symbol}</span>
        </button>

        <button
          onClick={onOpenSearch}
          title="Compare or Add Symbol"
          className="w-7 h-8 rounded flex items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
        >
          <PlusCircle className="w-4 h-4" />
        </button>

        <div className="w-[1px] h-5 bg-[#e0e3eb] mx-1" />

        {/* Timeframes */}
        <div className="hidden sm:flex items-center gap-0.5">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.value}
              onClick={() => setTimeframe(tf.value)}
              className={clsx(
                'px-2 h-7 rounded text-[13px] font-medium transition-colors',
                timeframe === tf.value
                  ? 'text-[#2962ff] bg-[#e3effd] font-semibold'
                  : 'text-[#131722] hover:bg-[#f0f3fa]'
              )}
            >
              {tf.label}
            </button>
          ))}
        </div>

        <div className="w-[1px] h-5 bg-[#e0e3eb] mx-1 hidden sm:block" />

        {/* Chart Type */}
        <div className="relative">
          <button
            onClick={() => setTypeDropdown(!typeDropdown)}
            className="flex items-center gap-0.5 px-2 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
            title="Chart Style"
          >
            <CandleIcon className="w-4 h-4" />
            <ChevronDown className="w-3 h-3 text-[#787b86]" />
          </button>
          {typeDropdown && (
            <div className="absolute top-9 left-0 w-44 bg-white border border-[#e0e3eb] rounded-lg shadow-xl py-1.5 z-50">
              {CHART_TYPES.map((ct) => {
                const Icon = ct.icon
                return (
                  <button
                    key={ct.type}
                    onClick={() => {
                      setChartType(ct.type)
                      setTypeDropdown(false)
                    }}
                    className={clsx(
                      'w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-left hover:bg-[#f0f3fa] transition-colors',
                      chartType === ct.type ? 'text-[#2962ff] font-semibold bg-[#e3effd]/50' : 'text-[#131722]'
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{ct.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="w-[1px] h-5 bg-[#e0e3eb] mx-1" />

        {/* Indicators */}
        <button
          onClick={onOpenIndicators}
          className="flex items-center gap-1.5 px-2.5 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
        >
          <Activity className="w-4 h-4" />
          <span className="font-medium text-[13px]">Indicators</span>
          <ChevronDown className="w-3 h-3 text-[#787b86]" />
        </button>

        {/* Alert */}
        <button
          onClick={() => {
            if (!requireAuth('Sign in to create price alerts on your account.')) return
            toast.success(`Price alert created for ${symbol}`)
          }}
          className="hidden md:flex items-center gap-1.5 px-2.5 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
        >
          <Bell className="w-4 h-4" />
          <span className="font-medium text-[13px]">Alert</span>
        </button>

        {/* Replay */}
        <button
          onClick={onOpenAI}
          className="hidden md:flex items-center gap-1.5 px-2.5 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
          title="Quant Scan & Bar Replay"
        >
          <Rewind className="w-4 h-4" />
          <span className="font-medium text-[13px]">Replay</span>
        </button>

        <div className="w-[1px] h-5 bg-[#e0e3eb] mx-1 hidden lg:block" />

        <button
          onClick={() => undoDrawing(symbol)}
          title="Undo"
          className="hidden lg:flex w-7 h-7 rounded items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          title="Redo"
          className="hidden lg:flex w-7 h-7 rounded items-center justify-center text-[#b2b5be] hover:text-[#131722] hover:bg-[#f0f3fa]"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Right group */}
      <div className="flex items-center h-full gap-1">
        <div className="relative">
          <button
            onClick={() => setLayoutDropdown(!layoutDropdown)}
            className="flex items-center gap-1 px-2 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
            title="Select layout"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          {layoutDropdown && (
            <div className="absolute top-9 right-0 w-36 bg-white border border-[#e0e3eb] rounded-lg shadow-xl py-1.5 z-50">
              {(['1x1', '2x1', '2x2'] as LayoutMode[]).map((mode) => (
                <button
                  key={mode}
                  onClick={() => {
                    setLayoutMode(mode)
                    setLayoutDropdown(false)
                  }}
                  className={clsx(
                    'w-full text-left px-3.5 py-2 text-xs hover:bg-[#f0f3fa]',
                    layoutMode === mode ? 'text-[#2962ff] font-semibold' : 'text-[#131722]'
                  )}
                >
                  Layout {mode}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={() => void handleSaveChart()}
          className="flex items-center gap-1 px-2 h-7 rounded text-[#131722] hover:bg-[#f0f3fa] transition-colors"
        >
          <Save className="w-4 h-4 text-[#5d606b]" />
          <span className="text-[12px] font-medium hidden sm:inline">Save</span>
        </button>

        <div className="w-[1px] h-5 bg-[#e0e3eb] mx-0.5 hidden sm:block" />

        <button
          onClick={onOpenSearch}
          className="w-7 h-7 rounded hidden sm:flex items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
          title="Quick Search"
        >
          <Search className="w-4 h-4" />
        </button>
        <button
          onClick={onOpenIndicators}
          className="w-7 h-7 rounded hidden sm:flex items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
          title="Chart Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
        <button
          onClick={() => toast.success('Snapshot copied!')}
          className="w-7 h-7 rounded hidden sm:flex items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
          title="Take a snapshot"
        >
          <Camera className="w-4 h-4" />
        </button>
        <button
          onClick={() => {
            if (!document.fullscreenElement) document.documentElement.requestFullscreen()
            else document.exitFullscreen()
          }}
          className="w-7 h-7 rounded flex items-center justify-center text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]"
          title="Fullscreen mode"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => toast.success('Paper Trading Panel Ready')}
          className="hidden md:flex items-center px-3 h-7 rounded-full border border-[#e0e3eb] hover:bg-[#f0f3fa] text-[#131722] font-semibold text-xs ml-1"
        >
          Trade
        </button>

        <UserMenu />

        <button
          onClick={() => {
            navigator.clipboard.writeText(window.location.href)
            toast.success('Chart link copied!')
          }}
          className="px-3 h-7 rounded-md bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] text-white font-bold text-[11px] leading-tight flex items-center ml-1 shadow-sm"
        >
          Pro
        </button>
      </div>
    </header>
  )
}
