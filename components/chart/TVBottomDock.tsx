'use client'

import { useState } from 'react'
import {
  Code2,
  Sliders,
  DollarSign,
  Play,
  Save,
  X,
} from 'lucide-react'
import { useChartStore } from '@/store/chartStore'
import { isCryptoSymbol } from '@/lib/market/config'
import { runStrategyBacktest } from '@/lib/indicators/backtester'
import clsx from 'clsx'
import toast from 'react-hot-toast'

type BottomTab = 'pine' | 'tester' | 'paper'

export default function TVBottomDock() {
  const [activeTab, setActiveTab] = useState<BottomTab | null>(null)
  const {
    symbol,
    klines,
    currentPrice,
    backtestResult,
    setBacktestResult,
    saveStrategy,
    savedStrategies,
    dataSource,
  } = useChartStore()

  const sourceKnown = dataSource.source !== 'unknown'
  const live = sourceKnown ? dataSource.live : isCryptoSymbol(symbol)
  const closed = dataSource.closed && !isCryptoSymbol(symbol)
  const sourceLabel = (
    sourceKnown ? dataSource.source : isCryptoSymbol(symbol) ? 'binance' : 'yahoo'
  ).toUpperCase()

  const [strategyName, setStrategyName] = useState('EMA 9/21 Momentum Cross')
  const [code, setCode] = useState(savedStrategies[0]?.code || '')

  const [paperBalance, setPaperBalance] = useState(100000)
  const [paperPosition, setPaperPosition] = useState<{ side: 'LONG' | 'SHORT'; qty: number; entry: number } | null>(null)

  const toggleTab = (tab: BottomTab) => {
    setActiveTab(activeTab === tab ? null : tab)
  }

  const handleRunBacktest = () => {
    if (!klines || klines.length < 60) {
      toast.error('Waiting for historical chart candles to load...')
      return
    }
    const result = runStrategyBacktest(klines, strategyName, code)
    setBacktestResult(result)
    setActiveTab('tester')
    toast.success(`Backtest complete: ${result.totalTrades} trades executed`)
  }

  const handleSaveStrategy = () => {
    saveStrategy({
      name: strategyName || 'Untitled Strategy',
      description: `Tested on ${symbol}`,
      code,
      lastResult: backtestResult
        ? {
            symbol,
            netProfitPercent: backtestResult.netProfitPercent,
            winRate: backtestResult.winRate,
          }
        : undefined,
    })
    toast.success('Strategy saved to your Vault!')
  }

  const handlePaperOrder = (side: 'LONG' | 'SHORT') => {
    if (!currentPrice) return
    if (paperPosition) {
      const pnl =
        paperPosition.side === 'LONG'
          ? (currentPrice - paperPosition.entry) * paperPosition.qty
          : (paperPosition.entry - currentPrice) * paperPosition.qty
      setPaperBalance((b) => b + pnl)
      setPaperPosition(null)
      toast.success(`Closed ${paperPosition.side}: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`)
    } else {
      const qty = 10000 / currentPrice
      setPaperPosition({ side, qty, entry: currentPrice })
      toast.success(`Opened ${side} $10,000 @ $${currentPrice.toFixed(2)}`)
    }
  }

  const unrealizedPnl = paperPosition && currentPrice
    ? paperPosition.side === 'LONG'
      ? (currentPrice - paperPosition.entry) * paperPosition.qty
      : (paperPosition.entry - currentPrice) * paperPosition.qty
    : 0

  return (
    <div className="w-full bg-white border-t border-[#e0e3eb] flex flex-col z-20 select-none text-[#131722]">
      {activeTab && (
        <div className="h-64 border-b border-[#e0e3eb] bg-[#f8f9fd] flex flex-col text-xs">
          {/* STRATEGY EDITOR */}
          {activeTab === 'pine' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="h-10 bg-[#121216] border-b border-white/10 px-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={strategyName}
                    onChange={(e) => setStrategyName(e.target.value)}
                    className="bg-white/5 border border-white/10 text-white text-xs font-semibold px-2.5 py-1 rounded-md outline-none w-56 focus:border-[#ff5e3a]"
                  />
                  <select
                    onChange={(e) => {
                      const found = savedStrategies.find((s) => s.id === e.target.value)
                      if (found) {
                        setStrategyName(found.name)
                        setCode(found.code)
                      }
                    }}
                    className="bg-white/5 border border-white/10 text-zinc-400 text-xs px-2.5 py-1 rounded-md outline-none"
                  >
                    <option value="" className="bg-[#141418]">Load preset...</option>
                    {savedStrategies.map((s) => (
                      <option key={s.id} value={s.id} className="bg-[#141418]">
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveStrategy}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-medium"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Strategy
                  </button>
                  <button
                    onClick={handleRunBacktest}
                    className="flex items-center gap-1.5 px-3.5 py-1 rounded-md bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-xs font-bold"
                  >
                    <Play className="w-3 h-3 fill-current" /> Run Backtest on {symbol}
                  </button>
                  <button onClick={() => setActiveTab(null)} className="text-zinc-400 hover:text-white ml-1">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="flex-1 bg-[#09090b] text-zinc-200 p-4 font-mono text-xs outline-none resize-none leading-relaxed"
                spellCheck={false}
              />
            </div>
          )}

          {/* STRATEGY TESTER */}
          {activeTab === 'tester' && (
            <div className="flex-1 flex flex-col overflow-hidden p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-white text-xs">
                    {backtestResult ? backtestResult.strategyName : 'Strategy Tester'} ({symbol})
                  </span>
                  <button
                    onClick={handleRunBacktest}
                    className="px-3 py-1 rounded-md bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] text-white text-[11px] font-bold"
                  >
                    Re-run on Live Candles
                  </button>
                </div>
                <button onClick={() => setActiveTab(null)} className="text-zinc-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!backtestResult ? (
                <div className="flex-1 flex items-center justify-center text-zinc-500 text-xs">
                  Click &quot;Run Backtest&quot; in the Strategy Editor to test across the last 1,000 candles of {symbol}.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-5 gap-3 font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-[#121216] border border-white/10">
                      <div className="text-[10px] text-zinc-500 font-sans">Net Profit</div>
                      <div className={clsx('text-sm font-bold', backtestResult.netProfitPercent >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                        {backtestResult.netProfitPercent >= 0 ? '+' : ''}
                        {backtestResult.netProfitPercent.toFixed(2)}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#121216] border border-white/10">
                      <div className="text-[10px] text-zinc-500 font-sans">Win Rate</div>
                      <div className="text-sm font-bold text-white">{backtestResult.winRate.toFixed(1)}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#121216] border border-white/10">
                      <div className="text-[10px] text-zinc-500 font-sans">Profit Factor</div>
                      <div className="text-sm font-bold text-white">{backtestResult.profitFactor.toFixed(2)}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#121216] border border-white/10">
                      <div className="text-[10px] text-zinc-500 font-sans">Max Drawdown</div>
                      <div className="text-sm font-bold text-[#f23645]">-{backtestResult.maxDrawdownPercent.toFixed(2)}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#121216] border border-white/10">
                      <div className="text-[10px] text-zinc-500 font-sans">Closed Trades</div>
                      <div className="text-sm font-bold text-white">{backtestResult.totalTrades}</div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto border border-white/10 rounded-lg bg-[#121216]">
                    <table className="w-full text-left text-[11px] font-mono tabular-nums">
                      <thead className="bg-white/5 text-zinc-400 font-sans sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Signal</th>
                          <th className="px-3 py-2">Entry</th>
                          <th className="px-3 py-2">Exit</th>
                          <th className="px-3 py-2 text-right">PnL %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {backtestResult.trades.map((t) => (
                          <tr key={t.id} className="hover:bg-white/[0.04]">
                            <td className="px-3 py-1.5 text-zinc-500">{t.id}</td>
                            <td className="px-3 py-1.5 font-sans text-zinc-200">{t.reason}</td>
                            <td className="px-3 py-1.5 text-white">${t.entryPrice.toFixed(2)}</td>
                            <td className="px-3 py-1.5 text-white">${t.exitPrice.toFixed(2)}</td>
                            <td className={clsx('px-3 py-1.5 text-right font-bold', t.pnlPercent >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                              {t.pnlPercent >= 0 ? '+' : ''}{t.pnlPercent.toFixed(2)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* PAPER TRADING PANEL */}
          {activeTab === 'paper' && (
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">Paper Trading Simulator — {symbol}</div>
                  <div className="text-[11px] text-zinc-500">$10,000 fixed order size per click</div>
                </div>
                <div className="flex items-center gap-4 font-mono tabular-nums">
                  <div className="text-right">
                    <div className="text-[10px] text-zinc-500 font-sans">Account Equity</div>
                    <div className="text-sm font-bold text-white">
                      ${(paperBalance + unrealizedPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <button onClick={() => setActiveTab(null)} className="text-zinc-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {paperPosition ? (
                <div className="p-3.5 rounded-xl bg-[#121216] border border-white/10 flex items-center justify-between font-mono tabular-nums">
                  <div>
                    <span className={clsx('font-bold mr-2', paperPosition.side === 'LONG' ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {paperPosition.side}
                    </span>
                    <span className="text-white">{paperPosition.qty.toFixed(4)} {symbol.replace('USDT', '')}</span>
                    <span className="text-zinc-500 ml-2">@ ${paperPosition.entry.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={clsx('font-bold', unrealizedPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
                    </span>
                    <button
                      onClick={() => handlePaperOrder(paperPosition.side)}
                      className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-sans text-xs font-bold"
                    >
                      Close Position
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handlePaperOrder('LONG')}
                    className="py-3 rounded-xl bg-[#089981] hover:bg-[#067a67] text-white font-bold text-xs uppercase transition-colors"
                  >
                    Buy / Long Market @ ${currentPrice ? currentPrice.toFixed(2) : '—'}
                  </button>
                  <button
                    onClick={() => handlePaperOrder('SHORT')}
                    className="py-3 rounded-xl bg-[#f23645] hover:bg-[#cc2431] text-white font-bold text-xs uppercase transition-colors"
                  >
                    Sell / Short Market @ ${currentPrice ? currentPrice.toFixed(2) : '—'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dock Bar */}
      <div className="h-[32px] px-3 flex items-center justify-between text-xs font-medium bg-white border-t border-[#e0e3eb]">
        <div className="flex items-center h-full gap-1">
          <button
            onClick={() => toggleTab('pine')}
            className={clsx(
              'px-3 h-6 rounded flex items-center gap-1.5 transition-colors',
              activeTab === 'pine' ? 'text-[#2962ff] bg-[#e3effd] font-semibold' : 'text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]'
            )}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Pine Editor</span>
          </button>

          <button
            onClick={() => toggleTab('tester')}
            className={clsx(
              'px-3 h-6 rounded flex items-center gap-1.5 transition-colors',
              activeTab === 'tester' ? 'text-[#2962ff] bg-[#e3effd] font-semibold' : 'text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]'
            )}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Strategy Tester</span>
            {backtestResult && (
              <span className={clsx('text-[10px] font-mono font-bold', backtestResult.netProfitPercent >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                {backtestResult.netProfitPercent >= 0 ? '+' : ''}{backtestResult.netProfitPercent.toFixed(1)}%
              </span>
            )}
          </button>

          <button
            onClick={() => toggleTab('paper')}
            className={clsx(
              'px-3 h-6 rounded flex items-center gap-1.5 transition-colors',
              activeTab === 'paper' ? 'text-[#2962ff] bg-[#e3effd] font-semibold' : 'text-[#5d606b] hover:text-[#131722] hover:bg-[#f0f3fa]'
            )}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Trading Panel</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[#787b86] text-[11px] font-mono">
          <span>
            {sourceLabel} {closed ? 'CLOSED' : live ? 'LIVE' : 'DELAYED'}
          </span>
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              closed ? 'bg-zinc-500' : live ? 'bg-[#089981]' : 'bg-amber-500'
            }`}
          />
        </div>
      </div>
    </div>
  )
}
