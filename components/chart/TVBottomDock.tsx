'use client'

import { useState, useEffect } from 'react'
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

  useEffect(() => {
    const onOpenTab = (e: Event) => {
      const detail = (e as CustomEvent<BottomTab>).detail
      if (detail === 'pine' || detail === 'tester' || detail === 'paper') {
        setActiveTab(detail)
      }
    }
    window.addEventListener('chartflow:open-bottom-tab', onOpenTab)
    return () => window.removeEventListener('chartflow:open-bottom-tab', onOpenTab)
  }, [])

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
              <div className="h-10 bg-white border-b border-[#e0e3eb] px-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={strategyName}
                    onChange={(e) => setStrategyName(e.target.value)}
                    className="bg-[#f8f9fd] border border-[#e0e3eb] text-[#131722] text-xs font-semibold px-2.5 py-1 rounded-md outline-none w-48 sm:w-56 focus:border-[#2962ff]"
                  />
                  <select
                    onChange={(e) => {
                      const found = savedStrategies.find((s) => s.id === e.target.value)
                      if (found) {
                        setStrategyName(found.name)
                        setCode(found.code)
                      }
                    }}
                    className="bg-[#f8f9fd] border border-[#e0e3eb] text-[#5d606b] text-xs px-2.5 py-1 rounded-md outline-none"
                  >
                    <option value="">Load preset...</option>
                    {savedStrategies.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSaveStrategy}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#f0f3fa] hover:bg-[#e0e3eb] text-[#131722] text-xs font-medium transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Strategy
                  </button>
                  <button
                    onClick={handleRunBacktest}
                    className="flex items-center gap-1.5 px-3.5 py-1 rounded-md bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-xs font-bold shadow-sm"
                  >
                    <Play className="w-3 h-3 fill-current" /> Run Backtest on {symbol}
                  </button>
                  <button onClick={() => setActiveTab(null)} className="text-[#787b86] hover:text-[#131722] ml-1 p-1 rounded hover:bg-[#f0f3fa]">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="flex-1 bg-[#131722] text-zinc-100 p-4 font-mono text-xs outline-none resize-none leading-relaxed"
                spellCheck={false}
              />
            </div>
          )}

          {/* STRATEGY TESTER */}
          {activeTab === 'tester' && (
            <div className="flex-1 flex flex-col overflow-hidden p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-[#131722] text-xs">
                    {backtestResult ? backtestResult.strategyName : 'Strategy Tester'} ({symbol})
                  </span>
                  <button
                    onClick={handleRunBacktest}
                    className="px-3 py-1 rounded-md bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] text-white text-[11px] font-bold shadow-sm hover:opacity-95"
                  >
                    Re-run on Live Candles
                  </button>
                </div>
                <button onClick={() => setActiveTab(null)} className="text-[#787b86] hover:text-[#131722] p-1 rounded hover:bg-[#f0f3fa]">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!backtestResult ? (
                <div className="flex-1 flex items-center justify-center text-[#5d606b] text-xs bg-white border border-[#e0e3eb] rounded-lg">
                  Click &quot;Run Backtest&quot; in the Pine Editor to test across historical candles of {symbol}.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-white border border-[#e0e3eb] shadow-sm">
                      <div className="text-[10px] text-[#787b86] font-sans">Net Profit</div>
                      <div className={clsx('text-sm font-bold', backtestResult.netProfitPercent >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                        {backtestResult.netProfitPercent >= 0 ? '+' : ''}
                        {backtestResult.netProfitPercent.toFixed(2)}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-[#e0e3eb] shadow-sm">
                      <div className="text-[10px] text-[#787b86] font-sans">Win Rate</div>
                      <div className="text-sm font-bold text-[#131722]">{backtestResult.winRate.toFixed(1)}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-[#e0e3eb] shadow-sm">
                      <div className="text-[10px] text-[#787b86] font-sans">Profit Factor</div>
                      <div className="text-sm font-bold text-[#131722]">{backtestResult.profitFactor.toFixed(2)}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-[#e0e3eb] shadow-sm">
                      <div className="text-[10px] text-[#787b86] font-sans">Max Drawdown</div>
                      <div className="text-sm font-bold text-[#f23645]">-{backtestResult.maxDrawdownPercent.toFixed(2)}%</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-[#e0e3eb] shadow-sm">
                      <div className="text-[10px] text-[#787b86] font-sans">Closed Trades</div>
                      <div className="text-sm font-bold text-[#131722]">{backtestResult.totalTrades}</div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto border border-[#e0e3eb] rounded-lg bg-white">
                    <table className="w-full text-left text-[11px] font-mono tabular-nums">
                      <thead className="bg-[#f8f9fd] text-[#5d606b] font-sans sticky top-0 border-b border-[#e0e3eb]">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Signal</th>
                          <th className="px-3 py-2">Entry</th>
                          <th className="px-3 py-2">Exit</th>
                          <th className="px-3 py-2 text-right">PnL %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f0f3fa]">
                        {backtestResult.trades.map((t) => (
                          <tr key={t.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-3 py-1.5 text-[#787b86]">{t.id}</td>
                            <td className="px-3 py-1.5 font-sans text-[#131722] font-medium">{t.reason}</td>
                            <td className="px-3 py-1.5 text-[#131722]">${t.entryPrice.toFixed(2)}</td>
                            <td className="px-3 py-1.5 text-[#131722]">${t.exitPrice.toFixed(2)}</td>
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
                  <div className="text-xs font-bold text-[#131722]">Paper Trading Simulator — {symbol}</div>
                  <div className="text-[11px] text-[#787b86]">$10,000 fixed order size per click</div>
                </div>
                <div className="flex items-center gap-4 font-mono tabular-nums">
                  <div className="text-right">
                    <div className="text-[10px] text-[#787b86] font-sans">Account Equity</div>
                    <div className="text-sm font-bold text-[#131722]">
                      ${(paperBalance + unrealizedPnl).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                  <button onClick={() => setActiveTab(null)} className="text-[#787b86] hover:text-[#131722] p-1 rounded hover:bg-[#f0f3fa]">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {paperPosition ? (
                <div className="p-3.5 rounded-xl bg-white border border-[#e0e3eb] shadow-sm flex items-center justify-between font-mono tabular-nums">
                  <div>
                    <span className={clsx('font-bold mr-2', paperPosition.side === 'LONG' ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {paperPosition.side}
                    </span>
                    <span className="text-[#131722] font-semibold">{paperPosition.qty.toFixed(4)} {symbol.replace('USDT', '')}</span>
                    <span className="text-[#787b86] ml-2">@ ${paperPosition.entry.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={clsx('font-bold', unrealizedPnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]')}>
                      {unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)}
                    </span>
                    <button
                      onClick={() => handlePaperOrder(paperPosition.side)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#131722] hover:bg-[#2a2e39] text-white font-sans text-xs font-bold transition-colors"
                    >
                      Close Position
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handlePaperOrder('LONG')}
                    disabled={!currentPrice}
                    className="py-3 rounded-xl bg-[#089981] hover:bg-[#067a67] disabled:opacity-50 text-white font-bold text-xs uppercase transition-colors shadow-sm"
                  >
                    Buy / Long Market @ ${currentPrice ? currentPrice.toFixed(2) : '—'}
                  </button>
                  <button
                    onClick={() => handlePaperOrder('SHORT')}
                    disabled={!currentPrice}
                    className="py-3 rounded-xl bg-[#f23645] hover:bg-[#cc2431] disabled:opacity-50 text-white font-bold text-xs uppercase transition-colors shadow-sm"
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
