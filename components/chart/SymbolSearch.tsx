'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Search, X, TrendingUp, TrendingDown, Loader2 } from 'lucide-react'
import { searchSymbols, fetchTicker24h, GLOBAL_MARKETS, type TickerData } from '@/lib/websocket/binance'
import { useRouter } from 'next/navigation'
import SymbolIcon from '@/components/chart/SymbolIcon'
import clsx from 'clsx'

const SYMBOL_NAMES: Record<string, string> = {
  XAUUSD: 'Gold Spot / US Dollar (TradingView Spot)',
  GOLD: 'Gold Futures (COMEX GC=F)',
  SILVER: 'Silver Futures / US Dollar (COMEX)',
  USOIL: 'Crude Oil WTI (NYMEX)',
  BRENT: 'Brent Crude Oil (ICE)',
  NATGAS: 'Henry Hub Natural Gas',
  EURUSD: 'Euro / US Dollar Spot',
  GBPUSD: 'British Pound / US Dollar',
  USDJPY: 'US Dollar / Japanese Yen',
  DXY: 'U.S. Dollar Index (ICE)',
  AUDUSD: 'Australian Dollar / US Dollar',
  SPX: "S&P 500 Index (CBOE)",
  NDX: 'Nasdaq 100 Index (NASDAQ)',
  AAPL: 'Apple Inc. Common Stock',
  NVDA: 'NVIDIA Corporation',
  TSLA: 'Tesla, Inc.',
  MSFT: 'Microsoft Corporation',
  AMZN: 'Amazon.com, Inc.',
  GOOGL: 'Alphabet Inc. Class A',
  META: 'Meta Platforms Inc.',
  BTCUSDT: 'Bitcoin / TetherUS',
  ETHUSDT: 'Ethereum / TetherUS',
  BNBUSDT: 'BNB / TetherUS',
  SOLUSDT: 'Solana / TetherUS',
  XRPUSDT: 'XRP / TetherUS',
  ADAUSDT: 'Cardano / TetherUS',
  DOGEUSDT: 'Dogecoin / TetherUS',
  AVAXUSDT: 'Avalanche / TetherUS',
  DOTUSDT: 'Polkadot / TetherUS',
  LINKUSDT: 'Chainlink / TetherUS',
  UNIUSDT: 'Uniswap / TetherUS',
  AAVEUSDT: 'Aave / TetherUS',
  NEARUSDT: 'NEAR Protocol / TetherUS',
  PEPEUSDT: 'Pepe / TetherUS',
}

const CATEGORIES: Record<string, string[]> = {
  All: ['XAUUSD', 'GOLD', 'USOIL', 'SILVER', 'EURUSD', 'GBPUSD', 'USDJPY', 'DXY', 'SPX', 'AAPL', 'NVDA', 'TSLA', 'BTCUSDT', 'ETHUSDT', 'SOLUSDT'],
  'Futures & Gold': ['XAUUSD', 'GOLD', 'SILVER', 'USOIL', 'BRENT', 'NATGAS'],
  'Forex & Dollar': ['XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'DXY', 'AUDUSD'],
  Stocks: ['SPX', 'NDX', 'AAPL', 'NVDA', 'TSLA', 'MSFT', 'AMZN', 'GOOGL', 'META'],
  Crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'NEARUSDT', 'PEPEUSDT'],
}

interface SymbolSearchProps {
  currentSymbol: string
  onClose: () => void
}

export default function SymbolSearch({ currentSymbol, onClose }: SymbolSearchProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>('All')
  const [results, setResults] = useState<string[]>(CATEGORIES.All)
  const [tickers, setTickers] = useState<Record<string, TickerData>>({})
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  useEffect(() => {
    inputRef.current?.focus()
    CATEGORIES.All.forEach(async (sym) => {
      try {
        const t = await fetchTicker24h(sym)
        setTickers((prev) => ({ ...prev, [sym]: t }))
      } catch {}
    })
  }, [])

  const handleCategoryChange = (cat: string) => {
    setCategory(cat)
    setQuery('')
    const list = CATEGORIES[cat] || CATEGORIES.All
    setResults(list)
    setSelectedIdx(0)
    list.forEach(async (sym) => {
      if (!tickers[sym]) {
        try {
          const t = await fetchTicker24h(sym)
          setTickers((prev) => ({ ...prev, [sym]: t }))
        } catch {}
      }
    })
  }

  const handleSearch = useCallback(async (q: string) => {
    setQuery(q)
    setSelectedIdx(0)
    if (!q.trim()) {
      setResults(CATEGORIES[category] || CATEGORIES.All)
      return
    }
    setLoading(true)
    try {
      const found = await searchSymbols(q)
      setResults(found.length ? found : CATEGORIES.All)
    } catch {
      setResults(CATEGORIES.All)
    } finally {
      setLoading(false)
    }
  }, [category])

  const selectSymbol = (sym: string) => {
    router.push(`/chart/${sym}`)
    onClose()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIdx((prev) => Math.min(prev + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIdx((prev) => Math.max(prev - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[selectedIdx]) selectSymbol(results[selectedIdx])
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-start justify-center pt-16 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-[#e0e3eb] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#e0e3eb]">
          <Search className="w-5 h-5 text-[#787b86] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search gold, crude oil, dollar, EURUSD, AAPL, BTC..."
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            className="flex-1 bg-transparent text-[14px] text-[#131722] placeholder-[#787b86] outline-none font-medium"
          />
          {loading && <Loader2 className="w-4 h-4 text-[#2962ff] animate-spin shrink-0" />}
          {query && (
            <button onClick={() => handleSearch('')} className="text-[#787b86] hover:text-[#131722]">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-[#f0f3fa] overflow-x-auto text-xs bg-[#fbfcfd]">
          {Object.keys(CATEGORIES).map((cat) => (
            <button
              key={cat}
              onClick={() => handleCategoryChange(cat)}
              className={clsx(
                'px-3 py-1 rounded-full font-medium transition-colors whitespace-nowrap',
                category === cat && !query
                  ? 'bg-[#131722] text-white'
                  : 'text-[#787b86] hover:bg-[#f0f3fa] hover:text-[#131722]'
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#f8f9fd] max-h-96">
          {results.length === 0 ? (
            <div className="py-12 text-center text-[#787b86] text-sm">No matching symbols found</div>
          ) : (
            results.map((sym, idx) => {
              const ticker = tickers[sym]
              const isUp = ticker ? ticker.changePercent >= 0 : true
              const isSelected = idx === selectedIdx
              const isCurrent = sym === currentSymbol
              const asset = GLOBAL_MARKETS[sym]
              const displayName = asset ? asset.name : SYMBOL_NAMES[sym] || sym
              const displayExchange = asset ? asset.exchange : 'BINANCE'

              return (
                <div
                  key={sym}
                  onClick={() => selectSymbol(sym)}
                  className={clsx(
                    'flex items-center justify-between px-4 py-2.5 cursor-pointer transition-colors text-xs',
                    isSelected ? 'bg-[#f0f3fa]' : 'hover:bg-[#f8f9fd]',
                    isCurrent && 'border-l-4 border-[#2962ff]'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <SymbolIcon symbol={sym} size={24} />
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-[#131722] text-[13px]">
                        <span>{sym}</span>
                        {isCurrent && (
                          <span className="text-[10px] text-[#2962ff] bg-[#e3effd] px-1.5 py-0.2 rounded font-semibold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#787b86] flex items-center gap-1">
                        <span>{displayName}</span>
                        <span>·</span>
                        <span className="font-semibold">{displayExchange}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-[#131722] text-[13px]">
                      {ticker ? (
                        ticker.price >= 1000 ? (
                          `$${ticker.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        ) : ticker.price < 1 ? (
                          `$${ticker.price.toFixed(5)}`
                        ) : (
                          `$${ticker.price.toFixed(2)}`
                        )
                      ) : (
                        '—'
                      )}
                    </div>
                    {ticker && (
                      <div
                        className={clsx(
                          'flex items-center justify-end gap-1 text-[11px] font-semibold',
                          isUp ? 'text-[#089981]' : 'text-[#f23645]'
                        )}
                      >
                        {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        <span>
                          {isUp ? '+' : ''}
                          {ticker.changePercent.toFixed(2)}%
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
