// ============================================================
// Shared market-data configuration.
//
// Crypto  -> Binance public market data (real-time, no API key).
// Gold    -> OANDA v20 (real-time, requires OANDA_API_TOKEN).
// Others  -> Yahoo Finance (delayed feed, no API key).
//
// This module is imported by both the server route and the
// browser data layer, so it must stay free of side effects.
// ============================================================

export type Candle = {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  isClosed: boolean
}

/** Binance kline intervals. Our timeframe names already match. */
export const BINANCE_INTERVALS: Record<string, string> = {
  '1m': '1m',
  '3m': '3m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1h': '1h',
  '2h': '2h',
  '4h': '4h',
  '6h': '6h',
  '12h': '12h',
  '1d': '1d',
  '3d': '3d',
  '1w': '1w',
  '1M': '1M',
}

const CRYPTO_QUOTES = ['USDT', 'USDC', 'FDUSD', 'BUSD', 'TUSD', 'BTC', 'ETH', 'BNB']

export function isCryptoSymbol(symbol: string): boolean {
  const s = symbol.toUpperCase()
  return CRYPTO_QUOTES.some((quote) => s.length > quote.length && s.endsWith(quote))
}

// ── OANDA / Spot Metals (real-time metals/forex) ─────────────
export const OANDA_SYMBOLS: Record<string, string> = {
  XAUUSD: 'XAU_USD',
  XAUSD: 'XAU_USD',
  SILVER: 'XAG_USD',
  XAGUSD: 'XAG_USD',
}

export function resolveOandaSymbol(raw: string): string | null {
  return OANDA_SYMBOLS[raw.toUpperCase()] ?? null
}

export function isOandaSymbol(symbol: string): boolean {
  return Boolean(resolveOandaSymbol(symbol))
}

export const SPOT_GOLD_SYMBOLS = new Set(['XAUUSD', 'XAUSD'])

export function isSpotGoldSymbol(symbol: string): boolean {
  return SPOT_GOLD_SYMBOLS.has(symbol.toUpperCase())
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** OANDA v20 granularities. Missing ones are built by aggregation. */
export const OANDA_GRANULARITIES: Record<
  string,
  { granularity: string; bucketMs?: number }
> = {
  '1m': { granularity: 'M1' },
  '3m': { granularity: 'M1', bucketMs: 3 * MINUTE },
  '5m': { granularity: 'M5' },
  '15m': { granularity: 'M15' },
  '30m': { granularity: 'M30' },
  '1h': { granularity: 'H1' },
  '2h': { granularity: 'H2' },
  '4h': { granularity: 'H4' },
  '6h': { granularity: 'H6' },
  '12h': { granularity: 'H12' },
  '1d': { granularity: 'D' },
  '3d': { granularity: 'D', bucketMs: 3 * DAY },
  '1w': { granularity: 'W' },
  '1M': { granularity: 'M' },
}

/** Source metadata sent by /api/market so the UI shows the correct badge. */
export type MarketSourceMeta = {
  source: string
  live: boolean
  delayed: boolean
  closed: boolean
}

export const UNKNOWN_SOURCE: MarketSourceMeta = {
  source: 'unknown',
  live: false,
  delayed: true,
  closed: false,
}

/** Map our internal symbols to Yahoo Finance tickers. */
export const YAHOO_SYMBOLS: Record<string, string> = {
  GOLD: 'GC=F',
  XAUUSD: 'GC=F',
  SILVER: 'SI=F',
  XAGUSD: 'SI=F',
  USOIL: 'CL=F',
  WTI: 'CL=F',
  BRENT: 'BZ=F',
  NATGAS: 'NG=F',
  EURUSD: 'EURUSD=X',
  GBPUSD: 'GBPUSD=X',
  USDJPY: 'USDJPY=X',
  DXY: 'DX-Y.NYB',
  USD: 'DX-Y.NYB',
  AUDUSD: 'AUDUSD=X',
  USDCAD: 'CAD=X',
  USDCHF: 'CHF=X',
  SPX: '^GSPC',
  NDX: '^IXIC',
  DJIA: '^DJI',
  AAPL: 'AAPL',
  NVDA: 'NVDA',
  TSLA: 'TSLA',
  MSFT: 'MSFT',
  AMZN: 'AMZN',
  GOOGL: 'GOOGL',
  META: 'META',
  BTCUSDT: 'BTC-USD',
  ETHUSDT: 'ETH-USD',
  SOLUSDT: 'SOL-USD',
  BNBUSDT: 'BNB-USD',
  XRPUSDT: 'XRP-USD',
  DOGEUSDT: 'DOGE-USD',
  ADAUSDT: 'ADA-USD',
}

export function resolveYahooSymbol(raw: string): string {
  const s = raw.toUpperCase()
  if (YAHOO_SYMBOLS[s]) return YAHOO_SYMBOLS[s]
  if (s.endsWith('USDT')) return `${s.slice(0, -4)}-USD`
  return s
}

export type YahooPlan = {
  /** Native Yahoo interval to request. */
  interval: string
  /** Yahoo range window. */
  range: string
  /** When set, native candles are merged into buckets of this size. */
  bucketMs?: number
}

const HOUR = 60 * 60 * 1000

/**
 * Exact TradingView symbol mappings so charts match TradingView OHLCV
 * candlesticks directly (e.g. OANDA:XAUUSD for Spot Gold vs COMEX:GC1! for Futures).
 */
export const TRADINGVIEW_SYMBOLS: Record<string, string> = {
  XAUUSD: 'OANDA:XAUUSD',
  XAUSD: 'OANDA:XAUUSD',
  GOLD: 'COMEX:GC1!',
  XAGUSD: 'OANDA:XAGUSD',
  SILVER: 'COMEX:SI1!',
  USOIL: 'TVC:USOIL',
  WTI: 'TVC:USOIL',
  BRENT: 'TVC:UKOIL',
  NATGAS: 'NYMEX:NG1!',
  EURUSD: 'OANDA:EURUSD',
  GBPUSD: 'OANDA:GBPUSD',
  USDJPY: 'OANDA:USDJPY',
  AUDUSD: 'OANDA:AUDUSD',
  USDCAD: 'OANDA:USDCAD',
  USDCHF: 'OANDA:USDCHF',
  DXY: 'TVC:DXY',
  USD: 'TVC:DXY',
  SPX: 'SP:SPX',
  NDX: 'NASDAQ:NDX',
  DJIA: 'DJ:DJI',
  AAPL: 'NASDAQ:AAPL',
  NVDA: 'NASDAQ:NVDA',
  TSLA: 'NASDAQ:TSLA',
  MSFT: 'NASDAQ:MSFT',
  AMZN: 'NASDAQ:AMZN',
  GOOGL: 'NASDAQ:GOOGL',
  META: 'NASDAQ:META',
}

export function resolveTradingViewSymbol(raw: string): string | null {
  return TRADINGVIEW_SYMBOLS[raw.toUpperCase()] ?? null
}

export type TradingViewPlan = {
  resolution: string
  bucketMs?: number
}

export const TRADINGVIEW_RESOLUTIONS: Record<string, TradingViewPlan> = {
  '1m': { resolution: '1' },
  '3m': { resolution: '3' },
  '5m': { resolution: '5' },
  '15m': { resolution: '15' },
  '30m': { resolution: '30' },
  '1h': { resolution: '60' },
  '2h': { resolution: '120' },
  '4h': { resolution: '240' },
  '6h': { resolution: '120', bucketMs: 6 * HOUR },
  '12h': { resolution: '240', bucketMs: 12 * HOUR },
  '1d': { resolution: '1D' },
  '3d': { resolution: '1D', bucketMs: 72 * HOUR },
  '1w': { resolution: '1W' },
  '1M': { resolution: '1M' },
}

/**
 * Yahoo has no 3m / 2h / 4h / 6h / 12h / 3d intervals, so we request the
 * nearest native interval and aggregate it ourselves.
 */
export const YAHOO_PLANS: Record<string, YahooPlan> = {
  '1m': { interval: '1m', range: '7d' },
  '3m': { interval: '5m', range: '60d' },
  '5m': { interval: '5m', range: '60d' },
  '15m': { interval: '15m', range: '60d' },
  '30m': { interval: '30m', range: '60d' },
  '1h': { interval: '60m', range: '730d' },
  '2h': { interval: '60m', range: '730d', bucketMs: 2 * HOUR },
  '4h': { interval: '60m', range: '730d', bucketMs: 4 * HOUR },
  '6h': { interval: '60m', range: '730d', bucketMs: 6 * HOUR },
  '12h': { interval: '60m', range: '730d', bucketMs: 12 * HOUR },
  '1d': { interval: '1d', range: '5y' },
  '3d': { interval: '1d', range: '10y', bucketMs: 72 * HOUR },
  '1w': { interval: '1wk', range: '10y' },
  '1M': { interval: '1mo', range: '10y' },
}

/**
 * Merge candles into fixed UTC buckets. Used to build the timeframes Yahoo
 * does not provide natively.
 */
export function aggregateCandles<T extends Candle>(candles: T[], bucketMs: number): T[] {
  const out: T[] = []

  for (const candle of candles) {
    const bucket = Math.floor(candle.time / bucketMs) * bucketMs
    const last = out[out.length - 1]

    if (!last || last.time !== bucket) {
      out.push({ ...candle, time: bucket, isClosed: true })
    } else {
      last.high = Math.max(last.high, candle.high)
      last.low = Math.min(last.low, candle.low)
      last.close = candle.close
      last.volume += candle.volume
    }
  }

  if (out.length > 0) out[out.length - 1].isClosed = false
  return out
}
