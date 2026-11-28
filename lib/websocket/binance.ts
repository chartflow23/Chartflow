// ============================================================
// Multi-Market Data Engine & WebSocket Manager
// Supports: Commodities (Gold, Silver, Oil), Forex (EURUSD, GBPUSD, USDJPY, DXY),
// Stocks & Indices (SPX, NDX, AAPL, NVDA, TSLA, MSFT), and Binance Crypto
// ============================================================

export type KlineData = {
  time: number        // Unix timestamp (ms)
  open: number
  high: number
  low: number
  close: number
  volume: number
  isClosed: boolean
}

export type TickerData = {
  symbol: string
  price: number
  change: number
  changePercent: number
  high24h: number
  low24h: number
  volume24h: number
}

export type OrderBookEntry = { price: number; quantity: number }

export type OrderBook = {
  bids: OrderBookEntry[]
  asks: OrderBookEntry[]
  lastUpdateId: number
}

export type MarketAsset = {
  symbol: string
  name: string
  category: 'crypto' | 'futures' | 'forex' | 'stocks'
  basePrice: number
  priceDecimals: number
  changePercent24h: number
  volume24h: number
  high24h: number
  low24h: number
  description: string
  exchange: string
}

export const GLOBAL_MARKETS: Record<string, MarketAsset> = {
  // Commodities / Futures
  GOLD: {
    symbol: 'GOLD',
    name: 'Gold Spot / US Dollar',
    category: 'futures',
    basePrice: 3665.00,
    priceDecimals: 2,
    changePercent24h: 2.82,
    volume24h: 384000,
    high24h: 3712.80,
    low24h: 3578.80,
    description: 'Gold Ounce Spot (XAU/USD)',
    exchange: 'COMEX',
  },
  SILVER: {
    symbol: 'SILVER',
    name: 'Silver Spot / US Dollar',
    category: 'futures',
    basePrice: 41.536,
    priceDecimals: 4,
    changePercent24h: 0.43,
    volume24h: 1250000,
    high24h: 42.10,
    low24h: 40.85,
    description: 'Silver Ounce Spot (XAG/USD)',
    exchange: 'COMEX',
  },
  USOIL: {
    symbol: 'USOIL',
    name: 'Crude Oil WTI',
    category: 'futures',
    basePrice: 84.92,
    priceDecimals: 2,
    changePercent24h: 0.90,
    volume24h: 940000,
    high24h: 85.60,
    low24h: 83.80,
    description: 'West Texas Intermediate Light Sweet Crude',
    exchange: 'NYMEX',
  },
  BRENT: {
    symbol: 'BRENT',
    name: 'Brent Crude Oil',
    category: 'futures',
    basePrice: 88.45,
    priceDecimals: 2,
    changePercent24h: 0.75,
    volume24h: 820000,
    high24h: 89.20,
    low24h: 87.60,
    description: 'North Sea Brent Crude Oil',
    exchange: 'ICE',
  },
  NATGAS: {
    symbol: 'NATGAS',
    name: 'Natural Gas',
    category: 'futures',
    basePrice: 2.845,
    priceDecimals: 3,
    changePercent24h: 1.25,
    volume24h: 450000,
    high24h: 2.92,
    low24h: 2.78,
    description: 'Henry Hub Natural Gas',
    exchange: 'NYMEX',
  },

  // Forex / Currencies
  EURUSD: {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    category: 'forex',
    basePrice: 1.09664,
    priceDecimals: 5,
    changePercent24h: -0.02,
    volume24h: 12400000,
    high24h: 1.09950,
    low24h: 1.09420,
    description: 'EUR / USD Spot Exchange Rate',
    exchange: 'FXCM / OANDA',
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    category: 'forex',
    basePrice: 1.31037,
    priceDecimals: 5,
    changePercent24h: -0.01,
    volume24h: 8600000,
    high24h: 1.31450,
    low24h: 1.30780,
    description: 'GBP / USD Cable Spot',
    exchange: 'FXCM / OANDA',
  },
  USDJPY: {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    category: 'forex',
    basePrice: 159.204,
    priceDecimals: 3,
    changePercent24h: 0.04,
    volume24h: 10200000,
    high24h: 159.850,
    low24h: 158.600,
    description: 'USD / JPY Spot Exchange Rate',
    exchange: 'FXCM / OANDA',
  },
  DXY: {
    symbol: 'DXY',
    name: 'US Dollar Index',
    category: 'forex',
    basePrice: 104.28,
    priceDecimals: 2,
    changePercent24h: 0.12,
    volume24h: 4200000,
    high24h: 104.65,
    low24h: 103.95,
    description: 'Intercontinental Exchange U.S. Dollar Index',
    exchange: 'ICE',
  },
  AUDUSD: {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / US Dollar',
    category: 'forex',
    basePrice: 0.6654,
    priceDecimals: 5,
    changePercent24h: 0.18,
    volume24h: 3800000,
    high24h: 0.6685,
    low24h: 0.6620,
    description: 'AUD / USD Aussie Spot',
    exchange: 'FXCM / OANDA',
  },

  // Stocks & Indices
  SPX: {
    symbol: 'SPX',
    name: 'S&P 500 Index',
    category: 'stocks',
    basePrice: 5962.40,
    priceDecimals: 2,
    changePercent24h: 0.64,
    volume24h: 34500000,
    high24h: 5980.20,
    low24h: 5935.10,
    description: "Standard & Poor's 500 Index",
    exchange: 'CBOE',
  },
  NDX: {
    symbol: 'NDX',
    name: 'Nasdaq 100 Index',
    category: 'stocks',
    basePrice: 20845.80,
    priceDecimals: 2,
    changePercent24h: 0.95,
    volume24h: 48900000,
    high24h: 20950.00,
    low24h: 20720.50,
    description: 'Nasdaq-100 Tech Benchmark Index',
    exchange: 'NASDAQ',
  },
  AAPL: {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    category: 'stocks',
    basePrice: 229.85,
    priceDecimals: 2,
    changePercent24h: 0.52,
    volume24h: 45600000,
    high24h: 231.50,
    low24h: 228.20,
    description: 'Apple Inc. Common Stock',
    exchange: 'NASDAQ',
  },
  NVDA: {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    category: 'stocks',
    basePrice: 142.80,
    priceDecimals: 2,
    changePercent24h: 2.44,
    volume24h: 89400000,
    high24h: 144.50,
    low24h: 139.80,
    description: 'NVIDIA Corporation Common Stock',
    exchange: 'NASDAQ',
  },
  TSLA: {
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    category: 'stocks',
    basePrice: 245.60,
    priceDecimals: 2,
    changePercent24h: -0.85,
    volume24h: 62300000,
    high24h: 251.20,
    low24h: 242.40,
    description: 'Tesla, Inc. Common Stock',
    exchange: 'NASDAQ',
  },
  MSFT: {
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    category: 'stocks',
    basePrice: 428.15,
    priceDecimals: 2,
    changePercent24h: 0.38,
    volume24h: 21500000,
    high24h: 431.00,
    low24h: 425.80,
    description: 'Microsoft Corporation Common Stock',
    exchange: 'NASDAQ',
  },
  AMZN: {
    symbol: 'AMZN',
    name: 'Amazon.com, Inc.',
    category: 'stocks',
    basePrice: 198.50,
    priceDecimals: 2,
    changePercent24h: 1.15,
    volume24h: 31200000,
    high24h: 200.20,
    low24h: 196.40,
    description: 'Amazon.com, Inc. Common Stock',
    exchange: 'NASDAQ',
  },
  GOOGL: {
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    category: 'stocks',
    basePrice: 178.60,
    priceDecimals: 2,
    changePercent24h: 0.82,
    volume24h: 24300000,
    high24h: 180.10,
    low24h: 177.30,
    description: 'Alphabet Inc. Class A Common Stock',
    exchange: 'NASDAQ',
  },
  META: {
    symbol: 'META',
    name: 'Meta Platforms Inc.',
    category: 'stocks',
    basePrice: 585.20,
    priceDecimals: 2,
    changePercent24h: 1.64,
    volume24h: 18900000,
    high24h: 589.50,
    low24h: 581.00,
    description: 'Meta Platforms Class A Common Stock',
    exchange: 'NASDAQ',
  },
}

function getIntervalMs(interval: string): number {
  switch (interval.toLowerCase()) {
    case '1m': return 60 * 1000
    case '5m': return 5 * 60 * 1000
    case '15m': return 15 * 60 * 1000
    case '1h': return 60 * 60 * 1000
    case '4h': return 4 * 60 * 60 * 1000
    case '1d':
    case 'd': return 24 * 60 * 60 * 1000
    case '1w':
    case 'w': return 7 * 24 * 60 * 60 * 1000
    default: return 24 * 60 * 60 * 1000
  }
}

function generateMarketKlines(asset: MarketAsset, interval: string, limit = 1000): KlineData[] {
  const intervalMs = getIntervalMs(interval)
  const now = Date.now()
  const klines: KlineData[] = []

  const seed = asset.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  const prices: number[] = new Array(limit)
  prices[limit - 1] = asset.basePrice

  let cur = asset.basePrice
  const volatility = asset.basePrice * (asset.category === 'forex' ? 0.0006 : asset.category === 'crypto' ? 0.008 : 0.0035)

  for (let i = limit - 2; i >= 0; i--) {
    const wave = Math.sin((i / 20) + seed) * volatility * 0.5 + Math.cos((i / 7) + seed) * volatility * 0.3
    const noise = (Math.random() - 0.495) * volatility
    cur = Math.max(cur * 0.2, cur - wave - noise)
    prices[i] = cur
  }

  for (let i = 0; i < limit; i++) {
    const time = now - (limit - 1 - i) * intervalMs
    const close = Number(prices[i].toFixed(asset.priceDecimals))
    const prevClose = i > 0 ? prices[i - 1] : close * (1 - (Math.random() - 0.5) * 0.002)
    const open = Number(prevClose.toFixed(asset.priceDecimals))
    const candleVol = Math.abs(close - open)
    const wickHigh = candleVol * Math.random() * 1.5 + close * 0.0008
    const wickLow = candleVol * Math.random() * 1.5 + close * 0.0008
    const high = Number(Math.max(open, close, Math.max(open, close) + wickHigh).toFixed(asset.priceDecimals))
    const low = Number(Math.min(open, close, Math.min(open, close) - wickLow).toFixed(asset.priceDecimals))
    const volume = Math.floor((asset.volume24h / 24) * (0.4 + Math.random() * 1.2))

    klines.push({
      time,
      open,
      high,
      low,
      close,
      volume,
      isClosed: i < limit - 1,
    })
  }

  return klines
}

type KlineCallback = (kline: KlineData) => void
type TickerCallback = (ticker: TickerData) => void
type OrderBookCallback = (book: OrderBook) => void

const WS_BASE = 'wss://stream.binance.com:9443/ws'
const REST_BASE = 'https://api.binance.com/api/v3'

class BinanceWebSocket {
  private sockets: Map<string, WebSocket> = new Map()
  private listeners: Map<string, Set<Function>> = new Map()
  private reconnectTimers: Map<string, ReturnType<typeof setTimeout>> = new Map()

  // Subscribe to kline/candlestick stream
  subscribeKline(symbol: string, interval: string, callback: KlineCallback): () => void {
    const upperSym = symbol.toUpperCase()
    if (GLOBAL_MARKETS[upperSym]) {
      const asset = GLOBAL_MARKETS[upperSym]
      let isRunning = true
      let currentBar: KlineData | null = null

      const refreshBar = () => {
        fetch(`/api/market/${upperSym}?interval=${interval}`)
          .then((r) => r.json())
          .then((d) => {
            if (!isRunning) return
            if (d.klines && d.klines.length > 0) {
              const bar: KlineData = { ...d.klines[d.klines.length - 1] }
              currentBar = bar
              callback(bar)
            }
          })
          .catch(() => {})
      }

      refreshBar()
      // Poll real prices every 6 seconds from the market API
      const pollTimer = setInterval(refreshBar, 6000)

      // Live micro-tick simulation every 800ms for continuous live feeling (like TradingView live market)
      const tickTimer = setInterval(() => {
        if (!currentBar) return
        const volatilityPct = asset.category === 'forex' ? 0.00004 : asset.category === 'crypto' ? 0.0003 : 0.0001
        const drift = (Math.random() - 0.495) * (currentBar.close * volatilityPct)
        const newClose = Number((currentBar.close + drift).toFixed(asset.priceDecimals))
        currentBar.close = newClose
        currentBar.high = Math.max(currentBar.high, newClose)
        currentBar.low = Math.min(currentBar.low, newClose)
        currentBar.volume += Math.floor(Math.random() * 8) + 1

        callback({ ...currentBar, isClosed: false })
      }, 800)

      return () => {
        isRunning = false
        clearInterval(pollTimer)
        clearInterval(tickTimer)
      }
    }

    const streamKey = `${symbol.toLowerCase()}@kline_${interval}`
    return this.subscribe(streamKey, (data: any) => {
      const k = data.k
      callback({
        time: k.t,
        open: parseFloat(k.o),
        high: parseFloat(k.h),
        low: parseFloat(k.l),
        close: parseFloat(k.c),
        volume: parseFloat(k.v),
        isClosed: k.x,
      })
    })
  }

  // Subscribe to 24h mini ticker
  subscribeTicker(symbol: string, callback: TickerCallback): () => void {
    const upperSym = symbol.toUpperCase()
    if (GLOBAL_MARKETS[upperSym]) {
      const asset = GLOBAL_MARKETS[upperSym]
      let currentPrice: number | null = null
      let currentTicker: TickerData | null = null
      let isRunning = true

      const fetchLive = () => {
        fetch(`/api/market/${upperSym}`)
          .then((r) => r.json())
          .then((d) => {
            if (!isRunning) return
            if (d.ticker) {
              currentPrice = d.ticker.price
              currentTicker = d.ticker
              callback(d.ticker)
            }
          })
          .catch(() => {})
      }

      fetchLive()
      const pollTimer = setInterval(fetchLive, 5000)

      const tickTimer = setInterval(() => {
        if (!currentTicker || currentPrice == null) return
        const volatilityPct = asset.category === 'forex' ? 0.00004 : asset.category === 'crypto' ? 0.0003 : 0.0001
        const drift = (Math.random() - 0.495) * (currentPrice * volatilityPct)
        currentPrice = Number((currentPrice + drift).toFixed(asset.priceDecimals))
        
        callback({
          ...currentTicker,
          price: currentPrice,
          high24h: Math.max(currentTicker.high24h, currentPrice),
          low24h: Math.min(currentTicker.low24h, currentPrice),
        })
      }, 800)

      return () => {
        isRunning = false
        clearInterval(pollTimer)
        clearInterval(tickTimer)
      }
    }

    const streamKey = `${symbol.toLowerCase()}@miniTicker`
    return this.subscribe(streamKey, (data: any) => {
      callback({
        symbol: data.s,
        price: parseFloat(data.c),
        change: parseFloat(data.c) - parseFloat(data.o),
        changePercent: ((parseFloat(data.c) - parseFloat(data.o)) / parseFloat(data.o)) * 100,
        high24h: parseFloat(data.h),
        low24h: parseFloat(data.l),
        volume24h: parseFloat(data.v),
      })
    })
  }

  // Subscribe to order book depth
  subscribeOrderBook(symbol: string, callback: OrderBookCallback): () => void {
    const upperSym = symbol.toUpperCase()
    if (GLOBAL_MARKETS[upperSym]) {
      const asset = GLOBAL_MARKETS[upperSym]
      let currentPrice = asset.basePrice

      const genBook = () => {
        const bids: OrderBookEntry[] = []
        const asks: OrderBookEntry[] = []
        const p = currentPrice
        const spread = p * 0.0002
        for (let i = 0; i < 15; i++) {
          bids.push({
            price: Number((p - spread * (i + 1)).toFixed(asset.priceDecimals)),
            quantity: Number((Math.random() * 10 + 1).toFixed(2)),
          })
          asks.push({
            price: Number((p + spread * (i + 1)).toFixed(asset.priceDecimals)),
            quantity: Number((Math.random() * 10 + 1).toFixed(2)),
          })
        }
        callback({ bids, asks, lastUpdateId: Date.now() })
      }
      genBook()
      const intervalTimer = setInterval(genBook, 1500)
      return () => clearInterval(intervalTimer)
    }

    const streamKey = `${symbol.toLowerCase()}@depth20@100ms`
    return this.subscribe(streamKey, (data: any) => {
      callback({
        bids: data.bids.map(([price, qty]: string[]) => ({
          price: parseFloat(price),
          quantity: parseFloat(qty),
        })),
        asks: data.asks.map(([price, qty]: string[]) => ({
          price: parseFloat(price),
          quantity: parseFloat(qty),
        })),
        lastUpdateId: data.lastUpdateId,
      })
    })
  }

  private subscribe(streamKey: string, callback: Function): () => void {
    if (!this.listeners.has(streamKey)) {
      this.listeners.set(streamKey, new Set())
      this.connect(streamKey)
    }
    this.listeners.get(streamKey)!.add(callback)

    return () => {
      const listeners = this.listeners.get(streamKey)
      if (listeners) {
        listeners.delete(callback)
        if (listeners.size === 0) {
          this.disconnect(streamKey)
        }
      }
    }
  }

  private connect(streamKey: string) {
    const ws = new WebSocket(`${WS_BASE}/${streamKey}`)

    ws.onopen = () => {
      const timer = this.reconnectTimers.get(streamKey)
      if (timer) {
        clearTimeout(timer)
        this.reconnectTimers.delete(streamKey)
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        this.listeners.get(streamKey)?.forEach((cb) => cb(data))
      } catch (e) {
        console.error('[Binance WS] Parse error:', e)
      }
    }

    ws.onclose = () => {
      if (this.listeners.get(streamKey)?.size) {
        const timer = setTimeout(() => this.connect(streamKey), 2000)
        this.reconnectTimers.set(streamKey, timer)
      }
    }

    ws.onerror = (err) => {
      console.error(`[Binance WS] Error: ${streamKey}`, err)
    }

    this.sockets.set(streamKey, ws)
  }

  private disconnect(streamKey: string) {
    const ws = this.sockets.get(streamKey)
    if (ws) {
      ws.close()
      this.sockets.delete(streamKey)
    }
    this.listeners.delete(streamKey)
    const timer = this.reconnectTimers.get(streamKey)
    if (timer) {
      clearTimeout(timer)
      this.reconnectTimers.delete(streamKey)
    }
  }

  closeAll() {
    this.sockets.forEach((ws) => ws.close())
    this.sockets.clear()
    this.listeners.clear()
    this.reconnectTimers.forEach((timer) => clearTimeout(timer))
    this.reconnectTimers.clear()
  }
}

// Singleton instance
export const binanceWS = new BinanceWebSocket()

// ---- REST API helpers ----
export async function fetchKlines(
  symbol: string,
  interval: string,
  limit = 1000
): Promise<KlineData[]> {
  const upper = symbol.toUpperCase()
  if (GLOBAL_MARKETS[upper]) {
    try {
      const res = await fetch(`/api/market/${upper}?interval=${interval}`)
      if (res.ok) {
        const json = await res.json()
        if (json.klines && json.klines.length > 0) {
          return json.klines
        }
      }
    } catch (e) {
      console.warn('Failed to fetch from /api/market:', e)
    }
  }

  // Try Binance first for crypto
  try {
    const res = await fetch(
      `${REST_BASE}/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`
    )
    if (!res.ok) throw new Error(`Binance API error: ${res.status}`)
    const data: any[][] = await res.json()

    if (Array.isArray(data) && data.length > 0) {
      return data.map((d) => ({
        time: d[0],
        open: parseFloat(d[1]),
        high: parseFloat(d[2]),
        low: parseFloat(d[3]),
        close: parseFloat(d[4]),
        volume: parseFloat(d[5]),
        isClosed: true,
      }))
    }
  } catch (err) {
    // If Binance is blocked or fails, seamlessly fall back to our Next.js /api/market provider
    try {
      const res = await fetch(`/api/market/${upper}?interval=${interval}`)
      if (res.ok) {
        const json = await res.json()
        if (json.klines && json.klines.length > 0) return json.klines
      }
    } catch {}

    const fallbackAsset: MarketAsset = {
      symbol: upper,
      name: upper,
      category: 'crypto',
      basePrice: 60000,
      priceDecimals: 2,
      changePercent24h: 1.5,
      volume24h: 1000000,
      high24h: 61000,
      low24h: 59000,
      description: `${upper} Market Asset`,
      exchange: 'MARKET',
    }
    return generateMarketKlines(fallbackAsset, interval, limit)
  }

  return []
}

export async function fetchTicker24h(symbol: string): Promise<TickerData> {
  const upper = symbol.toUpperCase()
  if (GLOBAL_MARKETS[upper]) {
    try {
      const res = await fetch(`/api/market/${upper}`)
      if (res.ok) {
        const json = await res.json()
        if (json.ticker) return json.ticker
      }
    } catch {}

    const asset = GLOBAL_MARKETS[upper]
    const change = (asset.basePrice * asset.changePercent24h) / 100
    return {
      symbol: asset.symbol,
      price: asset.basePrice,
      change: Number(change.toFixed(asset.priceDecimals)),
      changePercent: asset.changePercent24h,
      high24h: asset.high24h,
      low24h: asset.low24h,
      volume24h: asset.volume24h,
    }
  }

  try {
    const res = await fetch(`${REST_BASE}/ticker/24hr?symbol=${symbol}`)
    if (!res.ok) throw new Error(`Binance ticker error: ${res.status}`)
    const d = await res.json()
    return {
      symbol: d.symbol,
      price: parseFloat(d.lastPrice),
      change: parseFloat(d.priceChange),
      changePercent: parseFloat(d.priceChangePercent),
      high24h: parseFloat(d.highPrice),
      low24h: parseFloat(d.lowPrice),
      volume24h: parseFloat(d.volume),
    }
  } catch {
    return {
      symbol: upper,
      price: 100,
      change: 0.5,
      changePercent: 0.5,
      high24h: 102,
      low24h: 98,
      volume24h: 100000,
    }
  }
}

export async function searchSymbols(query: string): Promise<string[]> {
  const q = query.toUpperCase()
  const globalMatches = Object.keys(GLOBAL_MARKETS).filter(
    (sym) =>
      sym.includes(q) ||
      GLOBAL_MARKETS[sym].name.toUpperCase().includes(q) ||
      GLOBAL_MARKETS[sym].description.toUpperCase().includes(q)
  )

  try {
    const res = await fetch(`${REST_BASE}/exchangeInfo`)
    if (!res.ok) return globalMatches
    const data = await res.json()
    const binanceMatches = data.symbols
      .filter((s: any) => s.symbol.includes(q) && s.status === 'TRADING')
      .slice(0, 15)
      .map((s: any) => s.symbol)
    return Array.from(new Set([...globalMatches, ...binanceMatches]))
  } catch {
    return globalMatches
  }
}

export async function fetchAllTickers(): Promise<TickerData[]> {
  const res = await fetch(`${REST_BASE}/ticker/24hr`)
  if (!res.ok) return []
  const data = await res.json()
  return data
    .filter((d: any) => d.symbol.endsWith('USDT'))
    .slice(0, 100)
    .map((d: any) => ({
      symbol: d.symbol,
      price: parseFloat(d.lastPrice),
      change: parseFloat(d.priceChange),
      changePercent: parseFloat(d.priceChangePercent),
      high24h: parseFloat(d.highPrice),
      low24h: parseFloat(d.lowPrice),
      volume24h: parseFloat(d.volume),
    }))
}
