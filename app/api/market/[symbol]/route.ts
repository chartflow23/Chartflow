import { NextRequest, NextResponse } from 'next/server'
import {
  BINANCE_INTERVALS,
  YAHOO_PLANS,
  aggregateCandles,
  isCryptoSymbol,
  resolveYahooSymbol,
  type Candle,
  type YahooPlan,
} from '@/lib/market/config'

const BINANCE_HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com']
const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']

// Ticker-only requests need a handful of candles, not a full history.
const YAHOO_TICKER_PLAN = { interval: '1d', range: '5d' }

// Yahoo starts returning 429 when hit with a large burst (e.g. a watchlist
// subscribing to 20 symbols at once), so cap concurrent upstream calls.
const YAHOO_MAX_CONCURRENT = 4
let yahooActive = 0
const yahooWaiters: Array<() => void> = []

async function withYahooSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (yahooActive >= YAHOO_MAX_CONCURRENT) {
    await new Promise<void>((resolve) => yahooWaiters.push(resolve))
  }

  yahooActive++
  try {
    return await fn()
  } finally {
    yahooActive--
    const next = yahooWaiters.shift()
    if (next) next()
  }
}

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

type Ticker = {
  symbol: string
  price: number
  change: number
  changePercent: number
  high24h: number
  low24h: number
  volume24h: number
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
    // Large Yahoo payloads exceed Next's 2 MB data-cache limit, so we
    // bypass it and use the small in-memory cache in GET() instead.
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Upstream ${res.status}`)
  return res.json()
}

async function fetchFromHosts(hosts: string[], path: string): Promise<any> {
  let lastError: unknown = null

  for (const host of hosts) {
    try {
      return await getJson(`${host}${path}`)
    } catch (err) {
      lastError = err
    }
  }

  throw lastError ?? new Error('All upstream hosts failed')
}

// ── Period helpers (UTC) ────────────────────────────────────
function sameUtcDay(a: number, b: number): boolean {
  const da = new Date(a)
  const db = new Date(b)
  return (
    da.getUTCFullYear() === db.getUTCFullYear() &&
    da.getUTCMonth() === db.getUTCMonth() &&
    da.getUTCDate() === db.getUTCDate()
  )
}

function mondayOf(time: number): number {
  const d = new Date(time)
  const day = d.getUTCDay() // 0 = Sunday
  const diff = (day + 6) % 7 // days since Monday
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff)
}

function sameUtcWeek(a: number, b: number): boolean {
  return mondayOf(a) === mondayOf(b)
}

function sameUtcMonth(a: number, b: number): boolean {
  const da = new Date(a)
  const db = new Date(b)
  return da.getUTCFullYear() === db.getUTCFullYear() && da.getUTCMonth() === db.getUTCMonth()
}

/**
 * Yahoo sometimes appends a partial bar for the in-progress week/month with a
 * timestamp inside the period instead of at its start. Merge those into the
 * real period bar so the chart does not show a duplicate candle.
 */
function mergeSamePeriod(candles: Candle[], timeframe: string): Candle[] {
  const same = (a: number, b: number) => {
    if (timeframe === '1d') return sameUtcDay(a, b)
    if (timeframe === '1w') return sameUtcWeek(a, b)
    if (timeframe === '1M') return sameUtcMonth(a, b)
    return false
  }

  const out: Candle[] = []
  for (const candle of candles) {
    const prev = out[out.length - 1]
    if (prev && same(prev.time, candle.time)) {
      prev.high = Math.max(prev.high, candle.high)
      prev.low = Math.min(prev.low, candle.low)
      prev.close = candle.close
      prev.volume += candle.volume
    } else {
      out.push({ ...candle })
    }
  }
  return out
}

function livePriceBelongsToBar(timeframe: string, barTime: number, marketTime: number): boolean {
  if (timeframe === '1d') return sameUtcDay(barTime, marketTime)
  if (timeframe === '1w') return sameUtcWeek(barTime, marketTime)
  if (timeframe === '1M') return sameUtcMonth(barTime, marketTime)
  return true
}

/** Binance public market data — true real-time source, no API key. */
async function cryptoPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly = false
) {
  const interval = BINANCE_INTERVALS[timeframe] ?? '1h'

  const [rawKlines, rawTicker] = await Promise.all([
    tickerOnly
      ? Promise.resolve([] as any[])
      : fetchFromHosts(
          BINANCE_HOSTS,
          `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
        ),
    fetchFromHosts(
      BINANCE_HOSTS,
      `/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`
    ).catch(() => null),
  ])

  if (!tickerOnly && (!Array.isArray(rawKlines) || rawKlines.length === 0)) {
    throw new Error(`No Binance candles for ${symbol}`)
  }

  if (tickerOnly && !rawTicker) {
    throw new Error(`No Binance ticker for ${symbol}`)
  }

  const klines: Candle[] = Array.isArray(rawKlines)
    ? rawKlines.map((d: any[], i: number) => ({
        time: Number(d[0]),
        open: Number(d[1]),
        high: Number(d[2]),
        low: Number(d[3]),
        close: Number(d[4]),
        volume: Number(d[5]),
        isClosed: i < rawKlines.length - 1,
      }))
    : []

  const last = klines[klines.length - 1]
  const price = rawTicker ? Number(rawTicker.lastPrice) : last.close

  const ticker: Ticker = {
    symbol,
    price,
    change: rawTicker ? Number(rawTicker.priceChange) : 0,
    changePercent: rawTicker ? Number(rawTicker.priceChangePercent) : 0,
    high24h: rawTicker ? Number(rawTicker.highPrice) : last?.high ?? price,
    low24h: rawTicker ? Number(rawTicker.lowPrice) : last?.low ?? price,
    volume24h: rawTicker ? Number(rawTicker.volume) : last?.volume ?? 0,
  }

  return {
    klines,
    ticker,
    source: 'binance' as const,
    live: true,
    delayed: false,
  }
}

/** Yahoo Finance — delayed feed for forex, indices, commodities and stocks. */
async function yahooPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly = false
) {
  const yahooSymbol = resolveYahooSymbol(symbol)
  const plan: YahooPlan = tickerOnly
    ? YAHOO_TICKER_PLAN
    : (YAHOO_PLANS[timeframe] ?? YAHOO_PLANS['1h'])

  const path =
    `/v8/finance/chart/${encodeURIComponent(yahooSymbol)}` +
    `?interval=${plan.interval}&range=${plan.range}&includePrePost=false`

  const data = await withYahooSlot(() => fetchFromHosts(YAHOO_HOSTS, path))

  const result = data?.chart?.result?.[0]
  if (!result) {
    const message = data?.chart?.error?.description || `No chart data for ${yahooSymbol}`
    throw new Error(message)
  }

  const meta = result.meta || {}
  const quote = result.indicators?.quote?.[0] || {}
  const timestamps: number[] = result.timestamp || []

  const decimals = Number.isFinite(meta.priceHint) ? Number(meta.priceHint) : 2

  let klines: Candle[] = []
  for (let i = 0; i < timestamps.length; i++) {
    const o = quote.open?.[i]
    const h = quote.high?.[i]
    const l = quote.low?.[i]
    const c = quote.close?.[i]
    if (o == null || h == null || l == null || c == null) continue

    klines.push({
      time: timestamps[i] * 1000,
      open: Number(o),
      high: Number(h),
      low: Number(l),
      close: Number(c),
      volume: Number(quote.volume?.[i] || 0),
      isClosed: i < timestamps.length - 1,
    })
  }

  if (plan.bucketMs) {
    klines = aggregateCandles(klines, plan.bucketMs)
  } else if (timeframe === '1d' || timeframe === '1w' || timeframe === '1M') {
    klines = mergeSamePeriod(klines, timeframe)
  }

  if (klines.length === 0) {
    throw new Error(`No usable candles for ${yahooSymbol}`)
  }

  const marketPrice = Number(meta.regularMarketPrice)
  const marketTime = Number(meta.regularMarketTime) * 1000

  // Keep the last candle consistent with the live quote shown in the header.
  const lastBar = klines[klines.length - 1]
  if (
    Number.isFinite(marketPrice) &&
    marketPrice > 0 &&
    Number.isFinite(marketTime) &&
    livePriceBelongsToBar(timeframe, lastBar.time, marketTime)
  ) {
    lastBar.close = marketPrice
    lastBar.high = Math.max(lastBar.high, marketPrice)
    lastBar.low = Math.min(lastBar.low, marketPrice)
  }

  if (klines.length > limit) klines = klines.slice(-limit)

  const last = klines[klines.length - 1]
  const price = Number.isFinite(marketPrice) && marketPrice > 0 ? marketPrice : last.close

  // `fulldayChange*` is the change vs. the previous session close.
  // Never use `chartPreviousClose` — it refers to the start of the range.
  const change = Number(meta.fulldayChange ?? meta.regularMarketChange ?? 0)
  const changePercent = Number(
    meta.fulldayChangePercent ?? meta.regularMarketChangePercent ?? 0
  )

  const ticker: Ticker = {
    symbol,
    price: Number(price.toFixed(decimals)),
    change: Number(change.toFixed(decimals)),
    changePercent: Number(changePercent.toFixed(2)),
    high24h: Number(Number(meta.regularMarketDayHigh ?? last.high).toFixed(decimals)),
    low24h: Number(Number(meta.regularMarketDayLow ?? last.low).toFixed(decimals)),
    volume24h: Number(meta.regularMarketVolume ?? last.volume ?? 0),
  }

  return {
    klines,
    ticker,
    source: 'yahoo' as const,
    live: false,
    delayed: true,
  }
}

// Small per-instance cache: coalesces bursts (e.g. a watchlist subscribing to
// dozens of symbols) without relying on Next's 2 MB data cache. Expired entries
// are kept briefly so a transient upstream failure can still serve the last
// real value instead of breaking the UI.
const CANDLE_TTL_MS = 12_000
const TICKER_TTL_MS = 25_000
const STALE_TTL_MS = 10 * 60_000

const memoryCache = new Map<
  string,
  { expires: number; staleUntil: number; payload: any }
>()

function pruneCache() {
  if (memoryCache.size < 500) return
  const now = Date.now()
  for (const key of Array.from(memoryCache.keys())) {
    const entry = memoryCache.get(key)
    if (entry && entry.staleUntil <= now) memoryCache.delete(key)
  }
}

export async function GET(req: NextRequest, { params }: { params: { symbol: string } }) {
  try {
    const symbol = (params.symbol || 'EURUSD').toUpperCase()
    const url = new URL(req.url)

    // No `interval` means the caller only needs the 24h ticker (watchlists).
    const tickerOnly = !url.searchParams.has('interval')
    const timeframe = url.searchParams.get('interval') || '1h'

    const requestedLimit = Number(url.searchParams.get('limit') || 1000)
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(1000, Math.max(10, Math.floor(requestedLimit)))
      : 1000

    const cacheKey = `${symbol}:${tickerOnly ? 'ticker' : timeframe}:${limit}`
    const cached = memoryCache.get(cacheKey)
    const now = Date.now()

    if (cached && cached.expires > now) {
      return NextResponse.json(cached.payload, {
        headers: { 'Cache-Control': 'no-store', 'X-Market-Cache': 'HIT' },
      })
    }

    try {
      const payload = isCryptoSymbol(symbol)
        ? await cryptoPayload(symbol, timeframe, limit, tickerOnly)
        : await yahooPayload(symbol, timeframe, limit, tickerOnly)

      const ttl = tickerOnly ? TICKER_TTL_MS : CANDLE_TTL_MS
      memoryCache.set(cacheKey, {
        expires: now + ttl,
        staleUntil: now + STALE_TTL_MS,
        payload,
      })
      pruneCache()

      return NextResponse.json(payload, {
        headers: {
          // Never let a CDN serve a stale last candle.
          'Cache-Control': 'no-store',
          'X-Market-Cache': 'MISS',
        },
      })
    } catch (err) {
      if (cached && cached.staleUntil > now) {
        return NextResponse.json(cached.payload, {
          headers: { 'Cache-Control': 'no-store', 'X-Market-Cache': 'STALE' },
        })
      }
      throw err
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Market data unavailable', klines: [] },
      { status: 502 }
    )
  }
}
