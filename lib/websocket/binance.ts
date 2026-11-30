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
  open24h?: number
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
  // Commodities / Spot & Futures
  XAUUSD: {
    symbol: 'XAUUSD',
    name: 'Gold Spot / US Dollar',
    category: 'forex',
    basePrice: 3666.00,
    priceDecimals: 2,
    changePercent24h: 0.38,
    volume24h: 185000,
    high24h: 3704.50,
    low24h: 3655.70,
    description: 'Spot Gold (XAU/USD) — Real-Time Spot Price matching TradingView',
    exchange: 'OANDA / SPOT',
  },
  GOLD: {
    symbol: 'GOLD',
    name: 'Gold Futures (COMEX)',
    category: 'futures',
    basePrice: 3690.00,
    priceDecimals: 2,
    changePercent24h: 0.57,
    volume24h: 23000,
    high24h: 3731.30,
    low24h: 3675.70,
    description: 'COMEX Gold Futures Continuous Contract (GC=F)',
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

// ---- Public market-data API ----
// The live feed lives in ./feed so this module stays free of side effects
// and can be imported by both server and client code.
export { binanceWS, fetchKlines, fetchMarketBundle, fetchTicker24h, fetchAllTickers } from './feed'

const SEARCH_REST = 'https://data-api.binance.vision/api/v3'

export async function searchSymbols(query: string): Promise<string[]> {
  const q = query.toUpperCase()
  const globalMatches = Object.keys(GLOBAL_MARKETS).filter(
    (sym) =>
      sym.includes(q) ||
      GLOBAL_MARKETS[sym].name.toUpperCase().includes(q) ||
      GLOBAL_MARKETS[sym].description.toUpperCase().includes(q)
  )

  try {
    const res = await fetch(`${SEARCH_REST}/exchangeInfo`)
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
