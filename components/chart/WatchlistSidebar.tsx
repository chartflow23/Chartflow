'use client'

import { useEffect, useState } from 'react'
import { TrendingUp, TrendingDown, Plus, Search, BarChart3 } from 'lucide-react'
import { useWatchlistStore } from '@/store/watchlistStore'
import { binanceWS, fetchTicker24h } from '@/lib/websocket/binance'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'

export default function WatchlistSidebar() {
  const router = useRouter()
  const { groups, activeGroupId, items, setActiveGroup, updatePrice } = useWatchlistStore()
  const activeGroup = groups.find((g) => g.id === activeGroupId) || groups[0]

  useEffect(() => {
    if (!activeGroup) return

    // Fetch initial prices and subscribe
    const unsubs: (() => void)[] = []
    activeGroup.symbols.forEach(async (sym) => {
      try {
        const t = await fetchTicker24h(sym)
        updatePrice(sym, t)
      } catch {}

      const unsub = binanceWS.subscribeTicker(sym, (ticker) => {
        updatePrice(sym, ticker)
      })
      unsubs.push(unsub)
    })

    return () => {
      unsubs.forEach((u) => u())
    }
  }, [activeGroup, updatePrice])

  return (
    <aside className="w-72 border-l border-base-500 bg-base-700/60 flex flex-col h-full select-none">
      <div className="p-3 border-b border-base-500 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-accent-blue" />
          <span className="font-semibold text-xs uppercase tracking-wider text-base-200">Watchlist</span>
        </div>
        <select
          value={activeGroupId}
          onChange={(e) => setActiveGroup(e.target.value)}
          className="bg-base-800 border border-base-500 text-base-200 text-xs rounded px-2 py-1 outline-none"
        >
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-base-500/40">
        {activeGroup?.symbols.map((sym) => {
          const item = items[sym]
          const isUp = item ? item.changePercent >= 0 : true

          return (
            <div
              key={sym}
              onClick={() => router.push(`/chart/${sym}`)}
              className="p-3 hover:bg-base-600/60 cursor-pointer transition-colors flex items-center justify-between group"
            >
              <div>
                <div className="text-xs font-bold text-base-100 group-hover:text-accent-blue transition-colors">
                  {sym.replace('USDT', '')}
                  <span className="text-base-400 font-normal">/USDT</span>
                </div>
                <div className="text-[10px] text-base-400">
                  Vol: {item?.volume24h ? (item.volume24h / 1e6).toFixed(1) + 'M' : '—'}
                </div>
              </div>

              <div className="text-right font-mono">
                <div className="text-xs font-semibold text-base-100">
                  {item?.price !== undefined
                    ? `$${item.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}`
                    : '—'}
                </div>
                <div
                  className={clsx(
                    'text-[10px] font-medium flex items-center justify-end gap-0.5',
                    isUp ? 'text-green-400' : 'text-red-400'
                  )}
                >
                  {isUp ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                  {item ? `${item.changePercent >= 0 ? '+' : ''}${item.changePercent.toFixed(2)}%` : '—'}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
