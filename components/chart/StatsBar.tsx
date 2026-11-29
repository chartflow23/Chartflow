'use client'

import { useChartStore } from '@/store/chartStore'
import { isCryptoSymbol } from '@/lib/market/config'
import { TrendingUp, TrendingDown, BarChart2, Activity } from 'lucide-react'

function fmt(n: number, dec = 2) {
  if (!n) return '—'
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (n >= 1e3) return n.toLocaleString('en-US', { maximumFractionDigits: dec })
  return n.toFixed(dec)
}

export default function StatsBar() {
  const {
    symbol,
    currentPrice,
    changePercent,
    change,
    high24h,
    low24h,
    volume24h,
    ohlc,
    dayOpen,
    isConnected,
    dataSource,
  } = useChartStore()

  const isUp = changePercent >= 0
  const isCrypto = isCryptoSymbol(symbol)
  const sourceKnown = dataSource.source !== 'unknown'
  const live = sourceKnown ? dataSource.live : isCrypto
  const sourceLabel = (
    sourceKnown ? dataSource.source : isCrypto ? 'binance' : 'yahoo'
  ).toUpperCase()
  const base = symbol.replace(/USDT|BUSD|BTC|ETH$/, '')

  const stats = [
    {
      label: 'Last',
      value:
        currentPrice >= 1000
          ? currentPrice.toFixed(2)
          : currentPrice >= 1
          ? currentPrice.toFixed(4)
          : currentPrice.toFixed(6),
      colored: true,
    },
    {
      label: '24h Change',
      value: `${isUp ? '+' : ''}${change.toFixed(2)} (${isUp ? '+' : ''}${changePercent.toFixed(2)}%)`,
      colored: true,
    },
    { label: '24h High', value: fmt(high24h), color: '#089981' },
    { label: '24h Low', value: fmt(low24h), color: '#f23645' },
    { label: '24h Vol', value: fmt(volume24h) + ' ' + base, color: '#a1a1aa' },
    { label: 'Day Open', value: fmt(dayOpen || ohlc.open), color: '#a1a1aa' },
  ]

  return (
    <div className="h-[32px] bg-[#0e0e12] border-b border-white/[0.07] px-3 flex items-center gap-6 text-[11px] select-none shrink-0 overflow-x-auto scrollbar-none">
      {/* Live status dot */}
      <span className="flex items-center gap-1.5 shrink-0">
        <span
          className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-[#089981] animate-pulse' : 'bg-zinc-600'}`}
        />
        <span className="text-zinc-500 font-mono font-semibold tracking-wider uppercase text-[10px]">{symbol}</span>
        <span
          title={
            dataSource.closed
              ? 'Market closed — showing the last real price from the previous session'
              : live
              ? `Real-time ${sourceLabel} feed`
              : `${sourceLabel} feed — quotes may be delayed by the exchange`
          }
          className={`px-1 py-0.5 rounded text-[9px] font-bold tracking-wider ${
            dataSource.closed
              ? 'bg-zinc-500/15 text-zinc-400'
              : live
              ? 'bg-[#089981]/15 text-[#089981]'
              : 'bg-amber-500/10 text-amber-500'
          }`}
        >
          {dataSource.closed ? 'CLOSED' : live ? 'LIVE' : 'DELAYED'}
        </span>
      </span>

      {stats.map((s) => (
        <span key={s.label} className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
          <span className="text-zinc-600 uppercase tracking-wide">{s.label}</span>
          <span
            style={{ color: s.colored ? (isUp ? '#089981' : '#f23645') : s.color || '#d4d4d8' }}
            className="font-semibold"
          >
            {s.value || '—'}
          </span>
        </span>
      ))}

      <span className="ml-auto flex items-center gap-1 shrink-0 text-zinc-700">
        {isUp ? <TrendingUp className="w-3 h-3 text-[#089981]" /> : <TrendingDown className="w-3 h-3 text-[#f23645]" />}
        <Activity className="w-3 h-3" />
        <BarChart2 className="w-3 h-3" />
      </span>
    </div>
  )
}
