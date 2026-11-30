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
  Layers,
  Bell,
  HelpCircle,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  CheckCircle2,
} from 'lucide-react'
import { useWatchlistStore } from '@/store/watchlistStore'
import { useChartStore } from '@/store/chartStore'
import { useAuth } from '@/components/auth/auth-context'
import { binanceWS, fetchTicker24h, GLOBAL_MARKETS, type OrderBook } from '@/lib/websocket/binance'
import { isCryptoSymbol } from '@/lib/market/config'
import { useRouter } from 'next/navigation'
import SymbolIcon from '@/components/chart/SymbolIcon'
import clsx from 'clsx'
import toast from 'react-hot-toast'

type ActiveTab = 'watchlist' | 'orderbook' | 'strategies' | 'alerts' | 'layers' | 'help'

const MARKET_SECTIONS = [
  {
    id: 'stocks',
    name: 'STOCKS',
    symbols: ['AAPL', 'NVDA', 'TSLA', 'MSFT', 'SPX'],
  },
  {
    id: 'futures',
    name: 'GOLD & FUTURES',
    symbols: ['XAUUSD', 'GOLD', 'USOIL', 'SILVER', 'BRENT'],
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

const TAB_TITLES: Record<ActiveTab, string> = {
  watchlist: 'Watchlist',
  orderbook: 'Order Book',
  strategies: 'Pine Strategies',
  alerts: 'Price Alerts',
  layers: 'Object Tree',
  help: 'Shortcuts & Help',
}

export default function TVRightDock() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<ActiveTab>('watchlist')
  const [isOpen, setIsOpen] = useState(true)
  const [orderBook, setOrderBook] = useState<OrderBook | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})

  const [alertCondition, setAlertCondition] = useState<'above' | 'below'>('above')
  const [alertPriceInput, setAlertPriceInput] = useState('')
  const [alertNoteInput, setAlertNoteInput] = useState('')

  const { items, updatePrice } = useWatchlistStore()
  const { requireAuth } = useAuth()
  const {
    symbol,
    currentPrice,
    change,
    changePercent,
    volume24h,
    high24h,
    low24h,
    savedStrategies,
    deleteStrategy,
    dataSource,
    priceAlerts,
    addPriceAlert,
    removePriceAlert,
    markAlertTriggered,
    activeIndicators,
    toggleIndicator,
    removeIndicator,
    drawings,
    drawingsHidden,
    drawingsLocked,
    toggleDrawingsHidden,
    toggleDrawingsLocked,
    selectedDrawingId,
    setSelectedDrawingId,
    removeDrawing,
  } = useChartStore()

  const feedIsLive = dataSource.source !== 'unknown' ? dataSource.live : isCryptoSymbol(symbol)
  const feedClosed = dataSource.closed && !isCryptoSymbol(symbol)

  // Open specific tab via header events (e.g. Alert button)
  useEffect(() => {
    const onOpenRightTab = (e: Event) => {
      const detail = (e as CustomEvent<ActiveTab>).detail
      if (detail && TAB_TITLES[detail]) {
        setActiveTab(detail)
        setIsOpen(true)
      }
    }
    window.addEventListener('chartflow:open-right-tab', onOpenRightTab)
    return () => window.removeEventListener('chartflow:open-right-tab', onOpenRightTab)
  }, [])

  // Pre-fill alert price when switching symbol or when price arrives and field is empty
  useEffect(() => {
    setAlertPriceInput('')
  }, [symbol])

  // Real-time alert trigger watcher
  useEffect(() => {
    if (!currentPrice || priceAlerts.length === 0) return
    priceAlerts.forEach((alert) => {
      if (alert.triggered || alert.symbol !== symbol) return
      const hit =
        (alert.condition === 'above' && currentPrice >= alert.price) ||
        (alert.condition === 'below' && currentPrice <= alert.price)
      if (hit) {
        markAlertTriggered(alert.id)
        toast.success(
          `Alert triggered: ${alert.symbol} ${alert.condition === 'above' ? '≥' : '≤'} ${formatPrice(alert.symbol, alert.price)}${alert.note ? ` — ${alert.note}` : ''}`,
          { duration: 6000 }
        )
      }
    })
  }, [currentPrice, symbol, priceAlerts, markAlertTriggered])

  // Subscribe to all multi-market symbols
  useEffect(() => {
    const unsubs: (() => void)[] = []
    const allSymbols = MARKET_SECTIONS.flatMap((sec) => sec.symbols)

    allSymbols.forEach((sym) => {
      // Crypto uses WebSocket miniTicker; seed initial 24h snapshot once.
      // Non-crypto symbols use REST polling which fires immediately inside subscribeTicker.
      if (isCryptoSymbol(sym)) {
        fetchTicker24h(sym)
          .then((t) => updatePrice(sym, t))
          .catch(() => {})
      }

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

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault()
    if (!requireAuth('Sign in with Google to save and sync price alerts.')) return
    const parsed = parseFloat(alertPriceInput || (currentPrice > 0 ? String(currentPrice) : ''))
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error('Enter a valid target price')
      return
    }
    addPriceAlert({
      symbol,
      condition: alertCondition,
      price: parsed,
      note: alertNoteInput.trim() || undefined,
    })
    setAlertPriceInput('')
    setAlertNoteInput('')
    toast.success(`Alert set: ${symbol} ${alertCondition === 'above' ? 'above' : 'below'} ${formatPrice(symbol, parsed)}`)
  }

  const isUp = changePercent >= 0
  const base = symbol.replace('USDT', '')
  const marketAsset = GLOBAL_MARKETS[symbol.toUpperCase()]
  const assetName = marketAsset ? marketAsset.name : `${base} / TetherUS`
  const assetCategory = marketAsset ? `${marketAsset.exchange} · ${marketAsset.category.toUpperCase()}` : 'Binance · Spot Crypto'
  const assetUnit = marketAsset ? (marketAsset.category === 'forex' ? '' : 'USD') : 'USDT'

  const symbolDrawings = drawings.filter((d) => d.symbol === symbol)
  const pendingAlertsCount = priceAlerts.filter((a) => !a.triggered).length

  return (
    <div className="flex h-full select-none z-20">
      {isOpen && (
        <aside className="w-72 sm:w-80 h-full bg-white border-l border-[#e0e3eb] flex flex-col text-xs text-[#131722]">
          {/* Header */}
          <div className="h-[40px] px-3 border-b border-[#e0e3eb] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-1.5 font-bold text-[13px] text-[#131722]">
              {TAB_TITLES[activeTab]}
            </div>
            <div className="flex items-center gap-1 text-[#5d606b]">
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('chartflow:open-search'))}
                title="Search or switch symbol (Ctrl+K)"
                className="p-1 rounded hover:bg-[#f0f3fa] hover:text-[#131722] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() => toggleTab('layers')}
                title="Manage layers & indicators"
                className="p-1 rounded hover:bg-[#f0f3fa] hover:text-[#131722] transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── WATCHLIST TAB ── */}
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
                  <button
                    onClick={() => toggleTab('alerts')}
                    title="Set price alert"
                    className="p-1 rounded hover:bg-[#f0f3fa] text-[#787b86] hover:text-[#131722]"
                  >
                    <Bell className="w-4 h-4" />
                  </button>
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
                  <div
                    className={clsx(
                      'flex items-center gap-1.5 text-[11px] font-medium mt-1',
                      feedClosed ? 'text-[#787b86]' : feedIsLive ? 'text-[#089981]' : 'text-amber-600'
                    )}
                  >
                    <span
                      className={clsx(
                        'w-1.5 h-1.5 rounded-full',
                        feedClosed ? 'bg-zinc-400' : feedIsLive ? 'bg-[#089981]' : 'bg-amber-500'
                      )}
                    />
                    {feedClosed ? 'Market Closed' : feedIsLive ? 'Market Open' : 'Delayed Quote'}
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
                    {symbol} institutional liquidity &amp; depth indicators remain tracked across live feeds.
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
                    <span
                      className={clsx(
                        'font-medium flex items-center gap-1',
                        feedClosed ? 'text-[#787b86]' : feedIsLive ? 'text-[#089981]' : 'text-amber-600'
                      )}
                    >
                      <span
                        className={clsx(
                          'w-1.5 h-1.5 rounded-full',
                          feedClosed ? 'bg-zinc-400' : feedIsLive ? 'bg-[#089981]' : 'bg-amber-500'
                        )}
                      />
                      {feedClosed ? 'Session Closed' : feedIsLive ? 'Real-time Direct' : 'Delayed Quote'}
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

          {/* ── PRICE ALERTS TAB ── */}
          {activeTab === 'alerts' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              <form onSubmit={handleCreateAlert} className="p-3 border-b border-[#e0e3eb] bg-[#f8f9fd] space-y-2.5 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] text-[#131722]">New Alert for {symbol}</span>
                  <span className="text-[10px] text-[#787b86] font-mono">
                    Last: {currentPrice > 0 ? formatPrice(symbol, currentPrice) : '—'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAlertCondition('above')}
                    className={clsx(
                      'py-1.5 rounded-lg text-[11px] font-semibold border transition-colors',
                      alertCondition === 'above'
                        ? 'bg-[#089981]/10 border-[#089981] text-[#089981]'
                        : 'bg-white border-[#e0e3eb] text-[#5d606b]'
                    )}
                  >
                    Crossing Above (≥)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAlertCondition('below')}
                    className={clsx(
                      'py-1.5 rounded-lg text-[11px] font-semibold border transition-colors',
                      alertCondition === 'below'
                        ? 'bg-[#f23645]/10 border-[#f23645] text-[#f23645]'
                        : 'bg-white border-[#e0e3eb] text-[#5d606b]'
                    )}
                  >
                    Crossing Below (≤)
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  value={alertPriceInput}
                  onChange={(e) => setAlertPriceInput(e.target.value)}
                  placeholder={currentPrice > 0 ? `Target price (e.g. ${formatPrice(symbol, currentPrice)})` : 'Target price'}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e0e3eb] text-xs font-mono text-[#131722] outline-none focus:border-[#2962ff]"
                />
                <input
                  type="text"
                  value={alertNoteInput}
                  onChange={(e) => setAlertNoteInput(e.target.value)}
                  placeholder="Optional note (e.g. Breakout level)"
                  maxLength={60}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#e0e3eb] text-xs text-[#131722] outline-none focus:border-[#2962ff]"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-bold text-xs transition-colors"
                >
                  Create Price Alert
                </button>
              </form>

              <div className="flex-1 p-3 overflow-y-auto space-y-2">
                <div className="text-[11px] font-bold text-[#787b86] uppercase tracking-wider">
                  Alerts ({priceAlerts.length})
                </div>
                {priceAlerts.length === 0 ? (
                  <div className="text-xs text-[#787b86] text-center py-8">
                    No alerts yet. Set a target price above to receive live notifications while the chart is open.
                  </div>
                ) : (
                  priceAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={clsx(
                        'p-2.5 rounded-lg border flex items-start justify-between gap-2',
                        alert.triggered
                          ? 'bg-emerald-50/60 border-emerald-200'
                          : 'bg-[#fbfcfd] border-[#e0e3eb]'
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-[#131722]">{alert.symbol}</span>
                          <span
                            className={clsx(
                              'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                              alert.condition === 'above'
                                ? 'bg-emerald-50 text-[#089981]'
                                : 'bg-red-50 text-[#f23645]'
                            )}
                          >
                            {alert.condition === 'above' ? '≥' : '≤'} {formatPrice(alert.symbol, alert.price)}
                          </span>
                          {alert.triggered && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#089981]" />
                          )}
                        </div>
                        {alert.note && (
                          <div className="text-[11px] text-[#5d606b] mt-0.5 truncate">{alert.note}</div>
                        )}
                      </div>
                      <button
                        onClick={() => removePriceAlert(alert.id)}
                        className="text-[#787b86] hover:text-[#f23645] p-1 rounded hover:bg-red-50 shrink-0"
                        title="Delete alert"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ── OBJECT TREE / LAYERS TAB ── */}
          {activeTab === 'layers' && (
            <div className="flex-1 p-3 overflow-y-auto space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-[#787b86] uppercase tracking-wider">
                    Indicators ({activeIndicators.length})
                  </span>
                </div>
                {activeIndicators.length === 0 ? (
                  <div className="text-xs text-[#787b86] py-3 px-3 rounded-lg bg-[#f8f9fd] border border-[#e0e3eb]">
                    No active indicators.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {activeIndicators.map((ind) => (
                      <div
                        key={ind.id}
                        className="px-2.5 py-2 rounded-lg border border-[#e0e3eb] bg-[#fbfcfd] flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ind.color }} />
                          <span className="font-semibold text-xs text-[#131722] truncate">
                            {ind.type}({Object.values(ind.params).join(',')})
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => toggleIndicator(ind.id)}
                            className="p-1 rounded text-[#5d606b] hover:bg-[#f0f3fa] hover:text-[#131722]"
                            title={ind.visible ? 'Hide' : 'Show'}
                          >
                            {ind.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => removeIndicator(ind.id)}
                            className="p-1 rounded text-[#5d606b] hover:bg-red-50 hover:text-[#f23645]"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold text-[#787b86] uppercase tracking-wider">
                    Drawings · {symbol} ({symbolDrawings.length})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={toggleDrawingsHidden}
                      title={drawingsHidden ? 'Show all drawings' : 'Hide all drawings'}
                      className="p-1 rounded text-[#5d606b] hover:bg-[#f0f3fa]"
                    >
                      {drawingsHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={toggleDrawingsLocked}
                      title={drawingsLocked ? 'Unlock drawings' : 'Lock drawings'}
                      className="p-1 rounded text-[#5d606b] hover:bg-[#f0f3fa]"
                    >
                      {drawingsLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                {symbolDrawings.length === 0 ? (
                  <div className="text-xs text-[#787b86] py-3 px-3 rounded-lg bg-[#f8f9fd] border border-[#e0e3eb]">
                    No drawings on {symbol} yet.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {symbolDrawings.map((d) => (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDrawingId(d.id)}
                        className={clsx(
                          'px-2.5 py-2 rounded-lg border flex items-center justify-between cursor-pointer transition-colors',
                          selectedDrawingId === d.id
                            ? 'bg-[#e3effd]/60 border-[#2962ff]'
                            : 'bg-[#fbfcfd] border-[#e0e3eb] hover:bg-[#f8f9fd]'
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: d.color }} />
                          <span className="font-medium text-xs text-[#131722] truncate">
                            {d.text?.trim() ? `${d.text.trim()} · ` : ''}
                            <span className="capitalize text-[#5d606b]">{d.tool.replace(/_/g, ' ')}</span>
                          </span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            removeDrawing(d.id)
                          }}
                          className="p-1 rounded text-[#5d606b] hover:bg-red-50 hover:text-[#f23645]"
                          title="Delete drawing"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── SHORTCUTS & HELP TAB ── */}
          {activeTab === 'help' && (
            <div className="flex-1 p-3 overflow-y-auto space-y-3">
              <div className="p-3 rounded-xl bg-[#f8f9fd] border border-[#e0e3eb] space-y-2">
                <div className="font-bold text-xs text-[#131722]">Keyboard Shortcuts</div>
                <div className="space-y-1.5 text-[11px]">
                  {[
                    ['Ctrl + K', 'Search symbols'],
                    ['1 – 7', 'Switch timeframe (1m → 1w)'],
                    ['Ctrl + Z', 'Undo last drawing'],
                    ['Ctrl + Shift + Z', 'Redo drawing'],
                    ['Delete / Backspace', 'Delete selected drawing'],
                    ['Escape', 'Reset to Crosshair'],
                  ].map(([k, desc]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <span className="text-[#5d606b]">{desc}</span>
                      <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#e0e3eb] font-mono text-[10px] font-semibold text-[#131722]">
                        {k}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#f8f9fd] border border-[#e0e3eb] space-y-1.5 text-[11px] text-[#5d606b]">
                <div className="font-bold text-xs text-[#131722]">Channel Branding &amp; Snapshots</div>
                <p className="leading-relaxed">
                  Open your profile menu in the top-right to upload your Telegram or YouTube channel logo. Every chart snapshot you take via the Camera icon automatically includes your protective watermark.
                </p>
              </div>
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
            onClick={() => toggleTab('alerts')}
            title="Price Alerts"
            className={clsx(
              'relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'alerts' ? 'bg-[#131722] text-white shadow-sm' : 'text-[#5d606b] hover:bg-[#f0f3fa]'
            )}
          >
            <Bell className="w-4 h-4" />
            {pendingAlertsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#ff3b5c] text-white text-[9px] font-bold flex items-center justify-center">
                {pendingAlertsCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex flex-col items-center gap-1 text-[#787b86]">
          <button
            onClick={() => toggleTab('layers')}
            title="Object Tree & Layers"
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'layers' ? 'bg-[#131722] text-white shadow-sm' : 'hover:bg-[#f0f3fa]'
            )}
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            onClick={() => toggleTab('help')}
            title="Shortcuts & Help"
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
              isOpen && activeTab === 'help' ? 'bg-[#131722] text-white shadow-sm' : 'hover:bg-[#f0f3fa]'
            )}
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </nav>
    </div>
  )
}
