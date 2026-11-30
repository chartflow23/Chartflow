import { NextRequest, NextResponse } from 'next/server'
import {
  BINANCE_INTERVALS,
  YAHOO_PLANS,
  OANDA_GRANULARITIES,
  TRADINGVIEW_RESOLUTIONS,
  aggregateCandles,
  isCryptoSymbol,
  isOandaSymbol,
  isSpotGoldSymbol,
  resolveOandaSymbol,
  resolveTradingViewSymbol,
  resolveYahooSymbol,
  type Candle,
  type YahooPlan,
} from '@/lib/market/config'

const BINANCE_HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com']
const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']
const SWISSQUOTE_XAU_URL =
  'https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD'
const TRADINGVIEW_SCAN_URL = 'https://scanner.tradingview.com/global/scan'
const TRADINGVIEW_WS_URL = 'wss://data.tradingview.com/socket.io/websocket'
const UPSTREAM_TIMEOUT_MS = 8_000

// OANDA v20. Only a Personal Access Token is needed for market data —
// an account ID is not required for candles/pricing endpoints.
const OANDA_API_TOKEN = process.env.OANDA_API_TOKEN
const OANDA_HOST =
  process.env.OANDA_ENV === 'live'
    ? 'https://api-fxtrade.oanda.com'
    : 'https://api-fxpractice.oanda.com'

function isOandaConfigured(): boolean {
  return Boolean(OANDA_API_TOKEN)
}

const BAR_MS: Record<string, number> = {
  '1m': 60_000,
  '3m': 180_000,
  '5m': 300_000,
  '15m': 900_000,
  '30m': 1_800_000,
  '1h': 3_600_000,
  '2h': 7_200_000,
  '4h': 14_400_000,
  '6h': 21_600_000,
  '12h': 43_200_000,
  '1d': 86_400_000,
  '3d': 259_200_000,
  '1w': 604_800_000,
  '1M': 2_592_000_000,
}

/**
 * Crypto trades 24/7. Stocks/forex/metals do not: on weekends (and whenever
 * the last real tick is much older than the bar) we must say "closed" instead
 * of presenting the final Friday price as if the market were still open.
 */
function marketIsClosed(symbol: string, timeframe: string, asOf?: number): boolean {
  if (isCryptoSymbol(symbol)) return false
  const now = new Date()
  const day = now.getUTCDay()
  const utcHour = now.getUTCHours()
  // Saturday all day, or Sunday before 22:00 UTC (FX/Gold/Futures Sydney open)
  if (day === 6 || (day === 0 && utcHour < 22)) return true
  if (!asOf || !Number.isFinite(asOf)) return false
  const bar = BAR_MS[timeframe] ?? 3_600_000
  return Date.now() - asOf > Math.max(bar * 2.5, 2 * 3_600_000)
}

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

const TV_MAX_CONCURRENT = 4
let tvActive = 0
const tvWaiters: Array<() => void> = []

async function withTvSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (tvActive >= TV_MAX_CONCURRENT) {
    await new Promise<void>((resolve) => tvWaiters.push(resolve))
  }

  tvActive++
  try {
    return await fn()
  } finally {
    tvActive--
    const next = tvWaiters.shift()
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
  open24h: number
}

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
    // Large Yahoo payloads exceed Next's 2 MB data-cache limit, so we
    // bypass it and use the small in-memory cache in GET() instead.
    cache: 'no-store',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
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

  const open24 = rawTicker ? Number(rawTicker.openPrice) : (last?.open ?? price)

  const ticker: Ticker = {
    symbol,
    price,
    change: rawTicker ? Number(rawTicker.priceChange) : 0,
    changePercent: rawTicker ? Number(rawTicker.priceChangePercent) : 0,
    high24h: rawTicker ? Number(rawTicker.highPrice) : last?.high ?? price,
    low24h: rawTicker ? Number(rawTicker.lowPrice) : last?.low ?? price,
    volume24h: rawTicker ? Number(rawTicker.volume) : last?.volume ?? 0,
    open24h: Number.isFinite(open24) && open24 > 0 ? open24 : price,
  }

  return {
    klines,
    ticker,
    asOf: Date.now(),
    source: 'binance' as const,
    live: true,
    delayed: false,
  }
}

/**
 * OANDA v20 — real-time spot feed for XAU/USD and XAG/USD.
 * Requires OANDA_API_TOKEN in the environment (server-side only).
 */
async function oandaPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly: boolean
) {
  const instrument = resolveOandaSymbol(symbol)
  if (!instrument || !OANDA_API_TOKEN) throw new Error('OANDA is not configured')

  const headers = {
    Authorization: `Bearer ${OANDA_API_TOKEN}`,
    Accept: 'application/json',
    'User-Agent': BROWSER_UA,
  }

  async function getCandles(granularity: string, count: number): Promise<any[]> {
    const url =
      `${OANDA_HOST}/v3/instruments/${instrument}/candles` +
      `?granularity=${granularity}&count=${count}&price=M`

    const res = await fetch(url, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
    if (!res.ok) throw new Error(`OANDA ${res.status}`)
    const json = await res.json()
    if (!Array.isArray(json?.candles) || json.candles.length === 0) {
      throw new Error(`No OANDA candles for ${instrument}`)
    }
    return json.candles
  }

  const plan = OANDA_GRANULARITIES[timeframe] ?? OANDA_GRANULARITIES['1h']

  // One small H1 request gives us a genuine 24h change/high/low/volume.
  const dayCandles = await getCandles('H1', 24)

  const raw = tickerOnly ? [] : await getCandles(plan.granularity, limit)

  let klines: Candle[] = raw.map((c: any, i: number) => ({
    time: Date.parse(c.time),
    open: Number(c.mid?.o ?? c.open),
    high: Number(c.mid?.h ?? c.high),
    low: Number(c.mid?.l ?? c.low),
    close: Number(c.mid?.c ?? c.close),
    volume: Number(c.volume || 0),
    isClosed: c.complete === true && i < raw.length - 1,
  }))

  if (plan.bucketMs) klines = aggregateCandles(klines, plan.bucketMs)
  if (klines.length > limit) klines = klines.slice(-limit)

  const lastDay = dayCandles[dayCandles.length - 1]
  const firstDay = dayCandles[0]
  const price = Number(lastDay.mid?.c ?? lastDay.close)
  const open24 = Number(firstDay.mid?.o ?? firstDay.open)
  const change = price - open24
  const changePercent = open24 ? (change / open24) * 100 : 0

  const ticker: Ticker = {
    symbol,
    price,
    change,
    changePercent,
    high24h: Math.max(...dayCandles.map((c: any) => Number(c.mid?.h ?? c.high))),
    low24h: Math.min(...dayCandles.map((c: any) => Number(c.mid?.l ?? c.low))),
    volume24h: dayCandles.reduce((sum: number, c: any) => sum + Number(c.volume || 0), 0),
    open24h: open24,
  }

  return {
    klines,
    ticker,
    asOf: Date.parse(lastDay.time),
    source: 'oanda' as const,
    live: true,
    delayed: false,
  }
}

type SpotQuoteSnapshot = {
  price: number
  asOf: number
  open24h?: number
  high24h?: number
  low24h?: number
  volume24h?: number
  prevClose?: number
  change?: number
  changePercent?: number
}

async function fetchSwissquoteXau(): Promise<{ price: number; asOf: number } | null> {
  const res = await fetch(SWISSQUOTE_XAU_URL, {
    headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) return null
  const json = await res.json()
  const first = Array.isArray(json) ? json[0] : null
  const profiles: any[] = Array.isArray(first?.spreadProfilePrices) ? first.spreadProfilePrices : []
  const chosen =
    profiles.find((p) => p.spreadProfile === 'elite') ||
    profiles.find((p) => p.spreadProfile === 'prime') ||
    profiles[0]
  if (!chosen) return null
  const bid = Number(chosen.bid)
  const ask = Number(chosen.ask)
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0) return null
  const mid = (bid + ask) / 2
  const ts = Number(first?.ts)
  return {
    price: Number(mid.toFixed(2)),
    asOf: Number.isFinite(ts) && ts > 0 ? ts : Date.now(),
  }
}

async function fetchTradingViewTicker(tvSymbol: string): Promise<SpotQuoteSnapshot | null> {
  const res = await fetch(TRADINGVIEW_SCAN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': BROWSER_UA,
      Accept: 'application/json',
    },
    body: JSON.stringify({
      symbols: { tickers: [tvSymbol], query: { types: [] } },
      columns: ['close', 'change', 'change_abs', 'high', 'low', 'open', 'volume'],
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) return null
  const json = await res.json()
  const row = json?.data?.[0]?.d
  if (!Array.isArray(row)) return null

  const close = Number(row[0])
  if (!Number.isFinite(close) || close <= 0) return null

  const changePercent = Number(row[1])
  const changeAbs = Number(row[2])
  const high = Number(row[3])
  const low = Number(row[4])
  const open = Number(row[5])
  const volume = Number(row[6])
  const prevClose = Number.isFinite(changeAbs) ? close - changeAbs : undefined

  return {
    price: close,
    asOf: Date.now(),
    open24h: Number.isFinite(open) && open > 0 ? open : undefined,
    high24h: Number.isFinite(high) && high > 0 ? high : undefined,
    low24h: Number.isFinite(low) && low > 0 ? low : undefined,
    volume24h: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    prevClose: prevClose && prevClose > 0 ? prevClose : undefined,
    change: Number.isFinite(changeAbs) ? changeAbs : undefined,
    changePercent: Number.isFinite(changePercent) ? changePercent : undefined,
  }
}

async function fetchTradingViewBars(
  tvSymbol: string,
  resolution: string,
  count: number
): Promise<Candle[]> {
  return withTvSlot(
    () =>
      new Promise<Candle[]>((resolve, reject) => {
        const ws = new (WebSocket as any)(TRADINGVIEW_WS_URL, {
          headers: {
            Origin: 'https://www.tradingview.com',
            'User-Agent': BROWSER_UA,
          },
        }) as WebSocket

        const session = `cs_${Math.random().toString(36).slice(2, 12)}`
        const send = (m: string, p: any[]) => {
          const body = JSON.stringify({ m, p })
          ws.send(`~m~${body.length}~m~${body}`)
        }

        let settled = false
        const bars: Candle[] = []
        const finish = (err?: Error) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          try {
            ws.close()
          } catch {}
          if (err) reject(err)
          else resolve(bars)
        }

        const timer = setTimeout(() => {
          if (bars.length > 0) finish()
          else finish(new Error(`TradingView WS timeout for ${tvSymbol}`))
        }, UPSTREAM_TIMEOUT_MS)

        ws.onopen = () => {
          send('set_auth_token', ['unauthorized_user_token'])
          send('chart_create_session', [session, ''])
          send('resolve_symbol', [
            session,
            'sds_sym_1',
            `={"adjustment":"splits","symbol":"${tvSymbol}"}`,
          ])
          send('create_series', [session, 'sds_1', 's1', 'sds_sym_1', resolution, count])
        }

        ws.onmessage = (ev) => {
          const raw = String(ev.data)
          let idx = 0
          while (idx < raw.length) {
            if (!raw.startsWith('~m~', idx)) break
            const nextM = raw.indexOf('~m~', idx + 3)
            if (nextM === -1) break
            const len = parseInt(raw.slice(idx + 3, nextM), 10)
            const start = nextM + 3
            const msg = raw.slice(start, start + len)
            idx = start + len

            if (msg.startsWith('~h~')) {
              try {
                ws.send(`~m~${msg.length}~m~${msg}`)
              } catch {}
              continue
            }

            try {
              const parsed = JSON.parse(msg)
              if (parsed.m === 'timescale_update') {
                const s = parsed.p?.[1]?.sds_1?.s
                if (Array.isArray(s)) {
                  for (const item of s) {
                    const v = item?.v
                    if (!Array.isArray(v) || v.length < 5) continue
                    const t = Number(v[0]) * 1000
                    const o = Number(v[1])
                    const h = Number(v[2])
                    const l = Number(v[3])
                    const c = Number(v[4])
                    const vol = Number(v[5] || 0)
                    if (!Number.isFinite(t) || !Number.isFinite(c)) continue
                    bars.push({
                      time: t,
                      open: o,
                      high: h,
                      low: l,
                      close: c,
                      volume: vol,
                      isClosed: true,
                    })
                  }
                }
              } else if (parsed.m === 'series_completed' && bars.length > 0) {
                bars.sort((a, b) => a.time - b.time)
                bars[bars.length - 1].isClosed = false
                finish()
                return
              } else if (parsed.m === 'series_error' || parsed.m === 'symbol_error') {
                finish(new Error(`TradingView series error for ${tvSymbol}`))
                return
              }
            } catch {}
          }
        }

        ws.onerror = () => {
          finish(new Error(`TradingView WS error for ${tvSymbol}`))
        }
      })
  )
}

/**
 * Primary feed for XAUUSD Spot Gold and global non-crypto symbols:
 * streams exact TradingView OHLCV candlesticks + live quotes so candles
 * and prices match TradingView bar-for-bar without gaps.
 */
async function tradingViewPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly: boolean
): Promise<MarketPayload> {
  const tvSymbol = resolveTradingViewSymbol(symbol)
  if (!tvSymbol) throw new Error(`No TradingView mapping for ${symbol}`)

  const tvPlan = TRADINGVIEW_RESOLUTIONS[timeframe] ?? TRADINGVIEW_RESOLUTIONS['1h']
  const rawCount = tvPlan.bucketMs ? Math.min(3000, limit * 3) : limit

  const [tvQuote, sq, rawBars] = await Promise.all([
    fetchTradingViewTicker(tvSymbol).catch(() => null),
    isSpotGoldSymbol(symbol) ? fetchSwissquoteXau().catch(() => null) : Promise.resolve(null),
    tickerOnly ? Promise.resolve([] as Candle[]) : fetchTradingViewBars(tvSymbol, tvPlan.resolution, rawCount),
  ])

  let klines = rawBars
  if (!tickerOnly) {
    if (klines.length === 0) throw new Error(`No TradingView bars for ${tvSymbol}`)
    if (tvPlan.bucketMs) {
      klines = aggregateCandles(klines, tvPlan.bucketMs)
    }
    if (klines.length > limit) {
      klines = klines.slice(-limit)
    }
  }

  const now = Date.now()
  const sqFresh = Boolean(sq && now - sq.asOf < 120_000)
  const lastBar = klines[klines.length - 1]

  // When TradingView chart bars are loaded, lastBar.close is already the live
  // real-time OANDA:XAUUSD tick — keeping both candle and ticker 1:1 with TradingView.
  const livePrice =
    lastBar?.close ?? (isSpotGoldSymbol(symbol) && sqFresh && sq ? sq.price : tvQuote?.price ?? 0)

  if (!livePrice || !Number.isFinite(livePrice)) {
    throw new Error(`No live quote for ${tvSymbol}`)
  }

  const prevClose = tvQuote?.prevClose
  const change =
    prevClose && prevClose > 0
      ? livePrice - prevClose
      : tvQuote?.change ?? 0
  const changePercent =
    prevClose && prevClose > 0
      ? (change / prevClose) * 100
      : tvQuote?.changePercent ?? 0

  const high24h = Math.max(tvQuote?.high24h ?? lastBar?.high ?? livePrice, livePrice)
  const low24h = Math.min(tvQuote?.low24h ?? lastBar?.low ?? livePrice, livePrice)
  const open24h = tvQuote?.open24h ?? lastBar?.open ?? livePrice
  const volume24h = tvQuote?.volume24h ?? lastBar?.volume ?? 0

  const asOf =
    sqFresh && sq
      ? sq.asOf
      : lastBar && livePriceBelongsToBar(timeframe, lastBar.time, now)
      ? Math.max(lastBar.time, now - 5_000)
      : lastBar?.time ?? tvQuote?.asOf ?? now

  const ticker: Ticker = {
    symbol,
    price: livePrice,
    change: Number(change.toFixed(5)),
    changePercent: Number(changePercent.toFixed(2)),
    high24h,
    low24h,
    volume24h,
    open24h,
  }

  return {
    klines,
    ticker,
    asOf,
    source: isSpotGoldSymbol(symbol) ? 'oanda-spot' : 'tradingview',
    live: true,
    delayed: false,
  }
}

/**
 * Spot Gold (XAUUSD) fallback if TradingView WS is unreachable.
 */
async function spotGoldPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly: boolean
) {
  const [sq, tv, yahoo] = await Promise.all([
    fetchSwissquoteXau().catch(() => null),
    fetchTradingViewTicker('OANDA:XAUUSD').catch(() => null),
    tickerOnly
      ? Promise.resolve(null)
      : yahooPayload('GOLD', timeframe, limit, false).catch(() => null),
  ])

  const now = Date.now()
  const sqFresh = Boolean(sq && now - sq.asOf < 120_000)

  const spotPrice =
    sqFresh && sq ? sq.price : tv?.price ?? sq?.price ?? yahoo?.ticker?.price ?? 0

  if (!spotPrice || !Number.isFinite(spotPrice)) {
    throw new Error('Spot Gold (XAUUSD) feed unavailable')
  }

  const asOf = sqFresh && sq ? sq.asOf : tv?.asOf ?? sq?.asOf ?? yahoo?.asOf ?? now

  let klines: Candle[] = []
  if (!tickerOnly && yahoo && Array.isArray(yahoo.klines) && yahoo.klines.length > 0) {
    const futuresRef = yahoo.ticker.price || yahoo.klines[yahoo.klines.length - 1].close
    const ratio = futuresRef > 0 ? spotPrice / futuresRef : 1

    klines = yahoo.klines.map((c) => ({
      time: c.time,
      open: Number((c.open * ratio).toFixed(2)),
      high: Number((c.high * ratio).toFixed(2)),
      low: Number((c.low * ratio).toFixed(2)),
      close: Number((c.close * ratio).toFixed(2)),
      volume: c.volume,
      isClosed: c.isClosed,
    }))

    const lastBar = klines[klines.length - 1]
    if (lastBar && livePriceBelongsToBar(timeframe, lastBar.time, asOf)) {
      lastBar.close = Number(spotPrice.toFixed(2))
      lastBar.high = Number(Math.max(lastBar.high, spotPrice).toFixed(2))
      lastBar.low = Number(Math.min(lastBar.low, spotPrice).toFixed(2))
    }
  }

  const prevClose = tv?.prevClose
  const change =
    prevClose && prevClose > 0
      ? Number((spotPrice - prevClose).toFixed(2))
      : tv?.change ?? yahoo?.ticker?.change ?? 0
  const changePercent =
    prevClose && prevClose > 0
      ? Number(((change / prevClose) * 100).toFixed(2))
      : tv?.changePercent ?? yahoo?.ticker?.changePercent ?? 0

  const highBase = tv?.high24h ?? yahoo?.ticker?.high24h ?? spotPrice
  const lowBase = tv?.low24h ?? yahoo?.ticker?.low24h ?? spotPrice
  const high24h = Number(Math.max(highBase, spotPrice).toFixed(2))
  const low24h = Number(Math.min(lowBase, spotPrice).toFixed(2))
  const open24h = tv?.open24h ?? yahoo?.ticker?.open24h ?? spotPrice
  const volume24h = tv?.volume24h ?? yahoo?.ticker?.volume24h ?? 0

  const ticker: Ticker = {
    symbol,
    price: Number(spotPrice.toFixed(2)),
    change,
    changePercent,
    high24h,
    low24h,
    volume24h,
    open24h: Number(open24h.toFixed(2)),
  }

  return {
    klines,
    ticker,
    asOf,
    source: 'oanda-spot' as const,
    live: true,
    delayed: false,
  }
}

/** Yahoo Finance — fallback delayed feed for forex, indices, commodities and stocks. */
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
  } else if (BAR_MS[timeframe]) {
    // Align intraday candles to exact bar boundaries so Yahoo's trailing
    // minute-stamped live quote merges into the active bar instead of creating a stub.
    klines = aggregateCandles(klines, BAR_MS[timeframe])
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

  // `chartPreviousClose` is the price at the START of the requested range —
  // for a 1h chart with range=1mo it can be thousands of points away. Never
  // use it as the session open. Use the real open when present, otherwise
  // derive it from the 24h change, which Yahoo reports vs the previous close.
  const reportedOpen = Number(meta.regularMarketOpen)
  const derivedOpen = price - change
  const openRaw =
    Number.isFinite(reportedOpen) &&
    reportedOpen > 0 &&
    Math.abs(reportedOpen - price) / price < 0.25
      ? reportedOpen
      : derivedOpen
  const open24h =
    Number.isFinite(openRaw) && openRaw > 0 ? Number(openRaw.toFixed(decimals)) : price

  const ticker: Ticker = {
    symbol,
    price: Number(price.toFixed(decimals)),
    change: Number(change.toFixed(decimals)),
    changePercent: Number(changePercent.toFixed(2)),
    high24h: Number(Number(meta.regularMarketDayHigh ?? last.high).toFixed(decimals)),
    low24h: Number(Number(meta.regularMarketDayLow ?? last.low).toFixed(decimals)),
    volume24h: Number(meta.regularMarketVolume ?? last.volume ?? 0),
    open24h,
  }

  return {
    klines,
    ticker,
    asOf: Number.isFinite(marketTime) && marketTime > 0 ? marketTime : Date.now(),
    source: 'yahoo' as const,
    live: false,
    delayed: true,
  }
}

// Small per-instance cache + in-flight coalescing: avoids duplicate upstream
// requests when multiple UI panels ask for the same symbol concurrently.
const CANDLE_TTL_MS = 12_000
const TICKER_TTL_MS = 25_000
const OANDA_TTL_MS = 3_000
const STALE_TTL_MS = 10 * 60_000

const memoryCache = new Map<
  string,
  { expires: number; staleUntil: number; payload: any }
>()
const inFlight = new Map<string, Promise<any>>()

function pruneCache() {
  if (memoryCache.size < 500) return
  const now = Date.now()
  for (const key of Array.from(memoryCache.keys())) {
    const entry = memoryCache.get(key)
    if (entry && entry.staleUntil <= now) memoryCache.delete(key)
  }
}

type MarketPayload = {
  klines: Candle[]
  ticker: Ticker
  asOf: number
  source: 'binance' | 'oanda' | 'oanda-spot' | 'tradingview' | 'yahoo'
  live: boolean
  delayed: boolean
}

async function resolveMarketPayload(
  symbol: string,
  timeframe: string,
  limit: number,
  tickerOnly: boolean
): Promise<MarketPayload> {
  if (isCryptoSymbol(symbol)) {
    return cryptoPayload(symbol, timeframe, limit, tickerOnly)
  }
  if (isOandaSymbol(symbol) && isOandaConfigured()) {
    try {
      return await oandaPayload(symbol, timeframe, limit, tickerOnly)
    } catch {
      // Fall through to TradingView / fallback
    }
  }
  if (resolveTradingViewSymbol(symbol)) {
    try {
      return await tradingViewPayload(symbol, timeframe, limit, tickerOnly)
    } catch {
      if (isSpotGoldSymbol(symbol)) {
        try {
          return await spotGoldPayload(symbol, timeframe, limit, tickerOnly)
        } catch {}
      }
      return yahooPayload(symbol, timeframe, limit, tickerOnly)
    }
  }
  if (isSpotGoldSymbol(symbol)) {
    try {
      return await spotGoldPayload(symbol, timeframe, limit, tickerOnly)
    } catch {
      return yahooPayload(symbol, timeframe, limit, tickerOnly)
    }
  }
  return yahooPayload(symbol, timeframe, limit, tickerOnly)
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
      return NextResponse.json(
        {
          ...cached.payload,
          marketClosed: marketIsClosed(symbol, timeframe, cached.payload.asOf),
        },
        { headers: { 'Cache-Control': 'no-store', 'X-Market-Cache': 'HIT' } }
      )
    }

    try {
      let pending = inFlight.get(cacheKey)
      if (!pending) {
        pending = resolveMarketPayload(symbol, timeframe, limit, tickerOnly).finally(() => {
          inFlight.delete(cacheKey)
        })
        inFlight.set(cacheKey, pending)
      }

      const payload = await pending
      const resolvedClosed = marketIsClosed(symbol, timeframe, payload.asOf)

      const ttl =
        payload.source === 'oanda' || payload.source === 'oanda-spot'
          ? OANDA_TTL_MS
          : payload.source === 'tradingview' && !tickerOnly
          ? 8_000
          : tickerOnly
          ? TICKER_TTL_MS
          : CANDLE_TTL_MS
      memoryCache.set(cacheKey, {
        expires: Date.now() + ttl,
        staleUntil: Date.now() + STALE_TTL_MS,
        payload,
      })
      pruneCache()

      return NextResponse.json(
        { ...payload, marketClosed: resolvedClosed },
        {
          headers: {
            // Never let a CDN serve a stale last candle.
            'Cache-Control': 'no-store',
            'X-Market-Cache': 'MISS',
          },
        }
      )
    } catch (err) {
      if (cached && cached.staleUntil > now) {
        return NextResponse.json(
          {
            ...cached.payload,
            marketClosed: marketIsClosed(symbol, timeframe, cached.payload.asOf),
          },
          { headers: { 'Cache-Control': 'no-store', 'X-Market-Cache': 'STALE' } }
        )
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
