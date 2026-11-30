// ============================================================
// Live market feed.
//
// Crypto      -> Binance WebSocket (real-time, no API key).
// Gold/Silver -> OANDA via our API route (real-time, needs OANDA_API_TOKEN).
// Everything  -> REST polling of our own /api/market route.
//
// There is NO simulated price movement in this file. If an upstream
// source is unavailable the last known value simply stops updating.
// ============================================================

import {
  BINANCE_INTERVALS,
  isCryptoSymbol,
  isOandaSymbol,
  isSpotGoldSymbol,
  UNKNOWN_SOURCE,
  type MarketSourceMeta,
} from '@/lib/market/config'
import type { KlineData, TickerData, OrderBook } from './binance'

type KlineCallback = (kline: KlineData) => void
type TickerCallback = (ticker: TickerData) => void
type OrderBookCallback = (book: OrderBook) => void

// Public Binance market-data endpoints (no API key required).
// Port 443 first: 9443 is blocked on many corporate/mobile networks.
const WS_HOSTS = [
  'wss://stream.binance.com:443/ws',
  'wss://data-stream.binance.vision/ws',
  'wss://stream.binance.com:9443/ws',
]
const REST_HOSTS = ['https://data-api.binance.vision/api/v3', 'https://api.binance.com/api/v3']

const POLL_MS = 15_000
const OANDA_POLL_MS = 4_000
const WS_FALLBACK_MS = 8_000

function pollIntervalFor(symbol: string): number {
  return isOandaSymbol(symbol) || isSpotGoldSymbol(symbol) ? OANDA_POLL_MS : POLL_MS
}

class BinanceWebSocket {
  private sockets: Map<string, WebSocket> = new Map()
  private openSockets: Set<string> = new Set()
  private listeners: Map<string, Set<Function>> = new Map()
  private reconnectTimers: Map<string, ReturnType<typeof setTimeout>> = new Map()
  private wsHostIndex: Map<string, number> = new Map()
  private pollTimers: Map<string, ReturnType<typeof setInterval>> = new Map()

  // ── Candles ────────────────────────────────────────────────
  subscribeKline(symbol: string, interval: string, callback: KlineCallback): () => void {
    const upperSym = symbol.toUpperCase()

    if (!isCryptoSymbol(upperSym)) {
      return this.pollKline(upperSym, interval, callback)
    }

    const streamKey = `${symbol.toLowerCase()}@kline_${BINANCE_INTERVALS[interval] ?? '1h'}`

    const unsub = this.subscribe(streamKey, (data: any) => {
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

    // If the socket cannot open (region block, proxy, offline), fall back
    // to polling so the chart still receives real prices.
    let fallback: (() => void) | null = null
    const guard = setTimeout(() => {
      if (this.openSockets.has(streamKey)) return
      fallback = this.pollKline(upperSym, interval, callback)
    }, WS_FALLBACK_MS)

    return () => {
      clearTimeout(guard)
      unsub()
      fallback?.()
    }
  }

  // ── 24h ticker ─────────────────────────────────────────────
  subscribeTicker(symbol: string, callback: TickerCallback): () => void {
    const upperSym = symbol.toUpperCase()

    if (!isCryptoSymbol(upperSym)) {
      return this.pollTicker(upperSym, callback)
    }

    const streamKey = `${symbol.toLowerCase()}@miniTicker`

    const unsub = this.subscribe(streamKey, (data: any) => {
      const open = parseFloat(data.o)
      const close = parseFloat(data.c)
      callback({
        symbol: data.s,
        price: close,
        change: close - open,
        changePercent: open ? ((close - open) / open) * 100 : 0,
        high24h: parseFloat(data.h),
        low24h: parseFloat(data.l),
        volume24h: parseFloat(data.v),
        open24h: open,
      })
    })

    let fallback: (() => void) | null = null
    const guard = setTimeout(() => {
      if (this.openSockets.has(streamKey)) return
      fallback = this.pollTicker(upperSym, callback)
    }, WS_FALLBACK_MS)

    return () => {
      clearTimeout(guard)
      unsub()
      fallback?.()
    }
  }

  // ── Order book ─────────────────────────────────────────────
  subscribeOrderBook(symbol: string, callback: OrderBookCallback): () => void {
    const upperSym = symbol.toUpperCase()

    // Real depth is only available from Binance. Never invent one.
    if (!isCryptoSymbol(upperSym)) return () => {}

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

  // ── REST polling (shared between subscribers) ───────────────
  private pollKline(symbol: string, interval: string, callback: KlineCallback): () => void {
    return this.poll(
      `poll:kline:${symbol}:${interval}`,
      `/api/market/${symbol}?interval=${encodeURIComponent(interval)}`,
      (json) => {
        const arr = json?.klines
        if (Array.isArray(arr) && arr.length > 0) callback(arr[arr.length - 1])
      },
      (json) => {
        const arr = json?.klines
        if (!Array.isArray(arr) || arr.length === 0) return ''
        const b = arr[arr.length - 1]
        return `${b.time}|${b.open}|${b.high}|${b.low}|${b.close}|${b.volume}`
      }
    )
  }

  private pollTicker(symbol: string, callback: TickerCallback): () => void {
    return this.poll(
      `poll:ticker:${symbol}`,
      `/api/market/${symbol}`,
      (json) => {
        if (json?.ticker) callback(json.ticker)
      },
      (json) => {
        const t = json?.ticker
        if (!t) return ''
        return `${t.price}|${t.change}|${t.changePercent}|${t.high24h}|${t.low24h}|${t.volume24h}`
      }
    )
  }

  private poll(
    streamKey: string,
    url: string,
    emit: (json: any) => void,
    fingerprint: (json: any) => string
  ): () => void {
    if (!this.listeners.has(streamKey)) {
      this.listeners.set(streamKey, new Set())
      this.startPolling(streamKey, url, fingerprint)
    }
    this.listeners.get(streamKey)!.add(emit)

    return () => {
      const listeners = this.listeners.get(streamKey)
      if (!listeners) return
      listeners.delete(emit)

      if (listeners.size === 0) {
        const timer = this.pollTimers.get(streamKey)
        if (timer) clearInterval(timer)
        this.pollTimers.delete(streamKey)
        this.listeners.delete(streamKey)
      }
    }
  }

  private startPolling(streamKey: string, url: string, fingerprint: (json: any) => string) {
    let lastKey = ''

    const tick = async () => {
      try {
        const res = await fetch(url, { cache: 'no-store' })
        if (!res.ok) return
        const json = await res.json()
        const key = fingerprint(json)
        if (!key || key === lastKey) return
        lastKey = key
        this.listeners.get(streamKey)?.forEach((cb) => cb(json))
      } catch {
        // Upstream unreachable — keep the last real value, never fabricate.
      }
    }

    void tick()
    // OANDA has no free public WebSocket, so we poll its REST candles every
    // 4s — visually the same live experience as the Binance stream.
    const symbol = streamKey.split(':')[2] ?? ''
    this.pollTimers.set(streamKey, setInterval(tick, pollIntervalFor(symbol)))
  }

  // ── WebSocket plumbing ─────────────────────────────────────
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
        if (listeners.size === 0) this.disconnect(streamKey)
      }
    }
  }

  private connect(streamKey: string) {
    const hostIndex = this.wsHostIndex.get(streamKey) ?? 0
    const host = WS_HOSTS[hostIndex % WS_HOSTS.length]
    const ws = new WebSocket(`${host}/${streamKey}`)
    let opened = false

    ws.onopen = () => {
      opened = true
      this.openSockets.add(streamKey)
      this.wsHostIndex.set(streamKey, 0)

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
      } catch {
        // Ignore malformed frames.
      }
    }

    ws.onclose = () => {
      this.openSockets.delete(streamKey)
      if (this.listeners.get(streamKey)?.size) {
        // Rotate to the backup host only when the socket never opened.
        if (!opened) {
          this.wsHostIndex.set(streamKey, (hostIndex + 1) % WS_HOSTS.length)
        }
        const timer = setTimeout(() => this.connect(streamKey), 2000)
        this.reconnectTimers.set(streamKey, timer)
      }
    }

    ws.onerror = () => {
      try {
        ws.close()
      } catch {}
    }

    this.sockets.set(streamKey, ws)
  }

  private disconnect(streamKey: string) {
    const ws = this.sockets.get(streamKey)
    if (ws) {
      ws.close()
      this.sockets.delete(streamKey)
    }
    this.openSockets.delete(streamKey)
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
    this.openSockets.clear()
    this.listeners.clear()

    this.reconnectTimers.forEach((timer) => clearTimeout(timer))
    this.reconnectTimers.clear()

    this.pollTimers.forEach((timer) => clearInterval(timer))
    this.pollTimers.clear()
  }
}

export const binanceWS = new BinanceWebSocket()

// ── REST helpers ─────────────────────────────────────────────

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Upstream ${res.status}`)
  return res.json()
}

export async function fetchMarketBundle(
  symbol: string,
  interval: string,
  limit = 1000,
  onSource?: (meta: MarketSourceMeta) => void
): Promise<{ klines: KlineData[]; ticker: TickerData | null }> {
  const upper = symbol.toUpperCase()

  // Primary: our own API route (server-side Binance/OANDA/Spot/Yahoo handling).
  try {
    const json = await fetchJson(
      `/api/market/${upper}?interval=${encodeURIComponent(interval)}&limit=${limit}`
    )
    onSource?.({
      source: json.source ?? UNKNOWN_SOURCE.source,
      live: Boolean(json.live),
      delayed: Boolean(json.delayed),
      closed: Boolean(json.marketClosed),
    })
    if (Array.isArray(json.klines) && json.klines.length > 0) {
      return { klines: json.klines, ticker: json.ticker ?? null }
    }
  } catch {}

  if (!isCryptoSymbol(upper)) return { klines: [], ticker: null }

  // Direct Binance fallback (browser -> Binance).
  const binanceInterval = BINANCE_INTERVALS[interval] ?? '1h'
  for (const base of REST_HOSTS) {
    try {
      const data = await fetchJson(
        `${base}/klines?symbol=${upper}&interval=${binanceInterval}&limit=${limit}`
      )
      if (!Array.isArray(data) || data.length === 0) continue
      const klines = data.map((d: any[], i: number) => ({
        time: Number(d[0]),
        open: parseFloat(d[1]),
        high: parseFloat(d[2]),
        low: parseFloat(d[3]),
        close: parseFloat(d[4]),
        volume: parseFloat(d[5]),
        isClosed: i < data.length - 1,
      }))
      return { klines, ticker: null }
    } catch {}
  }

  return { klines: [], ticker: null }
}

export async function fetchKlines(
  symbol: string,
  interval: string,
  limit = 1000,
  onSource?: (meta: MarketSourceMeta) => void
): Promise<KlineData[]> {
  const { klines } = await fetchMarketBundle(symbol, interval, limit, onSource)
  return klines
}

export async function fetchTicker24h(symbol: string): Promise<TickerData> {
  const upper = symbol.toUpperCase()

  try {
    const json = await fetchJson(`/api/market/${upper}`)
    if (json.ticker) return json.ticker
  } catch {}

  if (!isCryptoSymbol(upper)) throw new Error(`No market data for ${upper}`)

  for (const base of REST_HOSTS) {
    try {
      const d = await fetchJson(`${base}/ticker/24hr?symbol=${upper}`)
      return {
        symbol: d.symbol,
        price: parseFloat(d.lastPrice),
        change: parseFloat(d.priceChange),
        changePercent: parseFloat(d.priceChangePercent),
        high24h: parseFloat(d.highPrice),
        low24h: parseFloat(d.lowPrice),
        volume24h: parseFloat(d.volume),
        open24h: parseFloat(d.openPrice),
      }
    } catch {}
  }

  throw new Error(`No market data for ${upper}`)
}

export async function fetchAllTickers(): Promise<TickerData[]> {
  for (const base of REST_HOSTS) {
    try {
      const data = await fetchJson(`${base}/ticker/24hr`)
      if (!Array.isArray(data)) continue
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
    } catch {}
  }
  return []
}
