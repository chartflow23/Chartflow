'use client'

import { useState, useEffect } from 'react'
import {
  ListFilter,
  BookOpen,
  Bookmark,
  Plus,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Trash2,
  Clock,
  Layers,
  Bell,
  HelpCircle,
} from 'lucide-react'
import { useWatchlistStore } from '@/store/watchlistStore'
import { useChartStore } from '@/store/chartStore'
import { binanceWS, fetchTicker24h, GLOBAL_MARKETS, type OrderBook } from '@/lib/websocket/binance'
import { isCryptoSymbol } from '@/lib/market/config'
import { useRouter } from 'next/navigation'
import SymbolIcon from '@/components/chart/SymbolIcon'
import clsx from 'clsx'

type ActiveTab = 'watchlist' | 'orderbook' | 'strategies'

const MARKET_SECTIONS = [
  {
    id: 'stocks',
    name: 'STOCKS',
    symbols: ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'SPX'],
  },
  {
    id: 'futures',
    name: 'FUTURES',
    symbols: ['USOIL', 'GOLD', 'SILVER', 'BRENT'],
  },
  {
    id: 'forex',
    name: 'FOREX',
    symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'DXY'],
  },
  {
    id: 'crypto',
    name: 'CRYPTO',
    symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT'],
  },
]

function fmtVol(v: number): string {
  if (!v) return '—'
  if (v >= 1e9) return (v / 1e9).toFixed(2) + ' B'
  if (v >= 1e6) return (v / 1e6).toFixed(2) + ' M'
  if (v >= 1e3) return (v / 1e3).toFixed(2) + ' K'
  return v.toFixed(2)
}

function formatPrice(sym: string, p: number | undefined): string {
  if (p === undefined) return '—'
  const u = sym.toUpperCase()
  if (u === 'EURUSD' || u === 'GBPUSD' || u === 'AUDUSD') return p.toFixed(5)
  if (u === 'SILVER' || u === 'USDJPY') return p.toFixed(3)
  if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (p < 0.1) return p.toFixed(4)
  return p.toFixed(2)
}

function formatChange(sym: string, c: number | undefined): string {
  if (c === undefined) return '—'
  const u = sym.toUpperCase()
  if (u === 'EURUSD' || u === 'GBPUSD' || u === 'AUDUSD') return (c >= 0 ? '+' : '') + c.toFixed(5)
  if (u === 'SILVER' || u === 'USDJPY') return (c >= 0 ? '+' : '') + c.toFixed(3)
  return (c >= 0 ? '+' : '') + c.toFixed(2)
}

export default function TVRightDock() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<ActiveTab>('watchlist')
  const [isOpen, setIsOpen] = useState(true)
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const { items, updatePrice } = useWatchlistStore()
  const { symbol, currentPrice, change, changePercent, volume24h, high24h, low24h, savedStrategies, deleteStrategy, dataSource } = useChartStore()
  const feedIsLive = dataSource.source !== 'unknown' ? dataSource.live : isCryptoSymbol(symbol)
  const feedClosed = dataSource.closed && !isCryptoSymbol(symbol)

  // Subscribe to all multi-market symbols
  useEffect(() => {
    const unsubs: (() => void)[] = []
    const allSymbols = MARKET_SECTIONS.flatMap((sec) => sec.symbols)

    allSymbols.forEach(async (sym) => {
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
  }, [updatePrice])

  useEffect(() => {
    setOrderBook(null)
    if (!isOpen || activeTab !== 'orderbook' || !isCryptoSymbol(symbol)) return
    const unsub = binanceWS.subscribeOrderBook(symbol, (book) => setOrderBook(book))
    return () => unsub()
  }, [symbol, isOpen, activeTab])

  const toggleTab = (tab: ActiveTab) => {
    if (activeTab === tab && isOpen) setIsOpen(false)
    else {
      setActiveTab(tab)
      setIsOpen(true)
    }
  }

  const toggleSection = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const isUp = changePercent >= 0
  const base = symbol.replace('USDT', '')
  const marketAsset = GLOBAL_MARKETS[symbol.toUpperCase()]
  const assetName = marketAsset ? marketAsset.name : `${base} / TetherUS`
  const assetCategory = marketAsset ? `${marketAsset.exchange} · ${marketAsset.category.toUpperCase()}` : 'Binance · Spot Crypto'
  const assetUnit = marketAsset ? (marketAsset.category === 'forex' ? '' : 'USD') : 'USDT'

  return (
    <div className="flex h-full select-none z-20">
      {isOpen && (
        <aside className="w-76 sm:w-80 h-full bg-white border-l border-[#e0e3eb] flex flex-col text-xs text-[#131722]">
          {/* Header */}
          <div className="h-[40px] px-3 border-b border-[#e0e3eb] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5 font-bold text-[13px] text-[#131722]">
              {activeTab === 'watchlist' ? 'Watchlist' : activeTab === 'orderbook' ? 'Order Book' : 'Pine Strategies'}
            </div>
            <div className="flex items-center gap-1 text-[#5d606b]">
              <button className="p-1 rounded hover:bg-[#f0f3fa]"><Plus className="w-4 h-4" /></button>
              <button className="p-1 rounded hover:bg-[#f0f3fa]"><MoreHorizontal className="w-4 h-4" /></button>
            </div>
          </div>

          {/* ── WATCHLIST TAB (Categorized Multi-Market Exact Layout) ── */}
          {activeTab === 'watchlist' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Table Headers */}
              <div className="grid grid-cols-12 px-3 py-1.5 text-[11px] text-[#787b86] border-b border-[#f0f3fa]">
                <span className="col-span-4">Symbol</span>
                <span className="col-span-3 text-right">Last</span>
                <span className="col-span-3 text-right">Chg</span>
                <span className="col-span-2 text-right">Chg%</span>
              </div>

              {/* Watchlist Scroll Area */}
              <div className="flex-1 overflow-y-auto divide-y divide-[#f8f9fd]">
                {MARKET_SECTIONS.map((sec) => {
                  const isSecCollapsed = collapsed[sec.id]
                  return (
                    <div key={sec.id}>
                      {/* Section Accordion Header */}
                      <button
                        onClick={() => toggleSection(sec.id)}
                        className="w-full px-3 py-1 text-[10px] font-bold text-[#787b86] flex items-center justify-between uppercase tracking-wider bg-[#f8f9fd] hover:bg-[#f0f3fa] transition-colors"
                      >
                        <div className="flex items-center gap-1">
                          {isSecCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          <span>{sec.name}</span>
                        </div>
                        <span className="text-[9px] text-[#787b86]">{sec.symbols.length}</span>
                      </button>

                      {/* Section Items */}
                      {!isSecCollapsed &&
                        sec.symbols.map((sym) => {
                          const isCurrent = sym === symbol
                          const item = items[sym]
                          // For currently active symbol, prioritize the live chartStore price so it is 100% synchronized!
                          const displayPrice = isCurrent && currentPrice > 0 ? currentPrice : item?.price
                          const displayChange = isCurrent && change !== 0 ? change : item?.change
                          const displayChangePct = isCurrent && changePercent !== 0 ? changePercent : item?.changePercent
                          const itemUp = displayChangePct !== undefined ? displayChangePct >= 0 : (item ? item.changePercent >= 0 : true)

                          return (
                            <div
                              key={sym}
                              onClick={() => router.push(`/chart/${sym}`)}
                              className={clsx(
                                'grid grid-cols-12 items-center px-3 py-1.5 cursor-pointer transition-colors tabular-nums text-[12px]',
                                isCurrent
                                  ? 'bg-[#f0f3fa] border-l-2 border-[#131722] font-semibold'
                                  : 'hover:bg-[#f8f9fd]'
                              )}
                            >
                              <div className="col-span-4 flex items-center gap-1.5">
                                <SymbolIcon symbol={sym} size={18} />
                                <span className="font-semibold text-[#131722] truncate">
                                  {sym.replace('USDT', '')}
                                </span>
                              </div>
                              <div className="col-span-3 text-right text-[#131722]">
                                {formatPrice(sym, displayPrice)}
                              </div>
                              <div className={clsx('col-span-3 text-right text-[11px]', itemUp ? 'text-[#089981]' : 'text-[#f23645]')}>
                                {formatChange(sym, displayChange)}
                              </div>
                              <div className={clsx('col-span-2 text-right font-medium', itemUp ? 'text-[#089981]' : 'text-[#f23645]')}>
                                {displayChangePct !== undefined ? `${displayChangePct >= 0 ? '+' : ''}${displayChangePct.toFixed(2)}%` : '—'}
                              </div>
                            </div>
                          )
                        })}
                    </div>
                  )
                })}
              </div>

              {/* ── Bottom Selected Symbol Details Card ── */}
              <div className="border-t-2 border-[#e0e3eb] bg-white p-3.5 space-y-3 shrink-0 overflow-y-auto max-h-[50%]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SymbolIcon symbol={symbol} size={22} />
                    <span className="font-bold text-[15px] text-[#131722]">{symbol.replace('USDT', '')}</span>
                  </div>
                  <MoreHorizontal className="w-4 h-4 text-[#787b86]" />
                </div>

                <div>
                  <div className="text-[12px] text-[#131722] font-semibold">{assetName}</div>
                  <div className="text-[11px] text-[#787b86]">{assetCategory}</div>
                </div>

                {/* Big Price */}
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[26px] font-bold text-[#131722] tabular-nums tracking-tight">
                      {currentPrice > 0 ? formatPrice(symbol, currentPrice) : '—'}
                    </span>
                    {assetUnit && <span className="text-xs font-medium text-[#787b86]">{assetUnit}</span>}
                  </div>
                  <div className={clsx('text-[13px] font-semibold tabular-nums', isUp ? 'text-[#089981]' : 'text-[#f23645]')}>
                    {formatChange(symbol, change)} &nbsp; ({isUp ? '+' : ''}{changePercent.toFixed(2)}%)
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#089981] font-medium mt-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
                    Market open
                  </div>
                </div>

                {/* Volume & 24h High/Low */}
                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#f0f3fa] text-[11px]">
                  <div>
                    <div className="text-[#787b86]">24h Volume</div>
                    <div className="font-semibold text-[#131722] text-[12px] mt-0.5 tabular-nums">{fmtVol(volume24h)}</div>
                  </div>
                  <div>
                    <div className="text-[#787b86]">24h High / Low</div>
                    <div className="font-semibold text-[#131722] text-[12px] mt-0.5 tabular-nums">
                      {high24h && low24h ? `${formatPrice(symbol, high24h)} / ${formatPrice(symbol, low24h)}` : '—'}
                    </div>
                  </div>
                </div>

                {/* News Mini Card */}
                <div className="bg-[#f8f9fd] rounded-lg p-2.5 border border-[#f0f3fa]">
                  <div className="text-[10px] text-[#787b86] font-medium">
                    Market Analysis ·{' '}
                    {feedClosed ? 'Market Closed' : feedIsLive ? 'Live Feed' : 'Delayed Feed'}
                  </div>
                  <div className="text-[11px] font-medium text-[#131722] mt-0.5 leading-snug">
                    {symbol} institutional liquidity & depth indicators remain strong across global exchanges.
                  </div>
                </div>

                {/* Key stats */}
                <div className="pt-2 border-t border-[#f0f3fa] space-y-1.5 text-[11px]">
                  <div className="font-bold text-[#131722] text-[12px] mb-1">Key stats</div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#787b86]">24h Range</span>
                    <span className="font-medium text-[#131722] tabular-nums">
                      {low24h && high24h ? `${formatPrice(symbol, low24h)} – ${formatPrice(symbol, high24h)}` : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#787b86]">Data Feed</span>
                    <span className="font-medium text-[#089981] flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
                      Real-time Direct
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── ORDER BOOK TAB ── */}
          {activeTab === 'orderbook' && (
            <div className="flex-1 flex flex-col p-3 overflow-hidden">
              <div className="text-xs font-semibold text-[#787b86] mb-2">Depth 20 Levels</div>
              {!isCryptoSymbol(symbol) ? (
                <div className="flex-1 flex items-center justify-center text-center text-[#787b86] px-4 leading-relaxed">
                  Live order book is available for crypto pairs only.
                </div>
              ) : orderBook ? (
                <div className="flex-1 flex flex-col justify-between overflow-y-auto text-[11px] tabular-nums font-mono">
                  {/* Asks */}
                  <div className="space-y-0.5">
                    {orderBook.asks.slice(0, 10).reverse().map((a, i) => (
                      <div key={i} className="flex justify-between text-[#f23645] hover:bg-red-50 px-1 py-0.5 rounded">
                        <span>{formatPrice(symbol, a.price)}</span>
                        <span className="text-[#787b86]">{a.quantity.toFixed(3)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Mid price */}
                  <div className="my-2 py-1.5 border-y border-[#e0e3eb] text-center font-bold text-sm text-[#131722]">
                    {formatPrice(symbol, currentPrice)}
                  </div>

                  {/* Bids */}
                  <div className="space-y-0.5">
                    {orderBook.bids.slice(0, 10).map((b, i) => (
                      <div key={i} className="flex justify-between text-[#089981] hover:bg-emerald-50 px-1 py-0.5 rounded">
                        <span>{formatPrice(symbol, b.price)}</span>
                        <span className="text-[#787b86]">{b.quantity.toFixed(3)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-[#787b86]">Loading live orderbook...</div>
              )}
            </div>
          )}

          {/* ── STRATEGIES TAB ── */}
          {activeTab === 'strategies' && (
            <div className="flex-1 p-3 overflow-y-auto space-y-2">
              <div className="text-xs font-bold text-[#131722] mb-1">Saved Pine Scripts</div>
              {savedStrategies.length === 0 ? (
                <div className="text-xs text-[#787b86] text-center py-8">No saved strategies yet.</div>
              ) : (
                savedStrategies.map((s) => (
                  <div key={s.id} className="p-2.5 rounded-lg border border-[#e0e3eb] bg-[#fbfcfd] flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-xs text-[#131722]">{s.name}</div>
                      <div className="text-[10px] text-[#787b86]">{new Date(s.updatedAt).toLocaleDateString()}</div>
                    </div>
                    <button onClick={() => deleteStrategy(s.id)} className="text-[#f23645] hover:bg-red-50 p-1 rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      )}

      {/* Far Right Sidebar Navigation Tabs */}
      <nav className="w-11 h-full bg-white border-l border-[#e0e3eb] flex flex-col items-center py-2 justify-between shrink-0">
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => toggleTab('watchlist')}
            title="Watchlist"
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'watchlist' ? 'bg-[#131722] text-white shadow-sm' : 'text-[#5d606b] hover:bg-[#f0f3fa]'
            )}
          >
            <ListFilter className="w-4 h-4" />
          </button>
          <button
            onClick={() => toggleTab('orderbook')}
            title="Order Book Depth"
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'orderbook' ? 'bg-[#131722] text-white shadow-sm' : 'text-[#5d606b] hover:bg-[#f0f3fa]'
            )}
          >
            <BookOpen className="w-4 h-4" />
          </button>
          <button
            onClick={() => toggleTab('strategies')}
            title="Pine Strategies"
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'strategies' ? 'bg-[#131722] text-white shadow-sm' : 'text-[#5d606b] hover:bg-[#f0f3fa]'
            )}
          >
            <Bookmark className="w-4 h-4" />
          </button>
          <button
            title="Alerts"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5d606b] hover:bg-[#f0f3fa]"
          >
            <Bell className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-1 text-[#787b86]">
          <button title="Layers" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#f0f3fa]">
            <Layers className="w-4 h-4" />
          </button>
          <button title="Help & Support" className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[#f0f3fa]">
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </nav>
    </div>
  )
}
