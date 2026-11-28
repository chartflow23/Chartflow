import { NextRequest, NextResponse } from 'next/server'

const YAHOO_MAP: Record<string, string> = {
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

export async function GET(
  req: NextRequest,
  { params }: { params: { symbol: string } }
) {
  try {
    const rawSym = (params.symbol || 'EURUSD').toUpperCase()
    let yahooSym = YAHOO_MAP[rawSym]
    if (!yahooSym) {
      if (rawSym.endsWith('USDT')) {
        yahooSym = `${rawSym.replace('USDT', '')}-USD`
      } else {
        yahooSym = rawSym
      }
    }

    const url = new URL(req.url)
    const intervalParam = url.searchParams.get('interval') || '1d'

    let it = intervalParam.toLowerCase()
    let range = '1y'

    if (it === '1m') {
      it = '1m'
      range = '7d'
    } else if (it === '3m' || it === '5m') {
      it = '5m'
      range = '60d'
    } else if (it === '15m') {
      it = '15m'
      range = '60d'
    } else if (it === '30m') {
      it = '30m'
      range = '60d'
    } else if (it === '1h' || it === '2h') {
      it = '1h'
      range = '730d'
    } else if (it === '4h') {
      it = '1h'
      range = '730d'
    } else if (it === '1d' || it === 'd') {
      it = '1d'
      range = '5y'
    } else if (it === '1w' || it === 'w' || it === '1wk') {
      it = '1wk'
      range = '10y'
    } else if (it === '1m' || it === '1mo') {
      it = '1mo'
      range = '10y'
    }

    const targetUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=${it}&range=${range}`

    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      next: { revalidate: 10 },
    })

    if (!res.ok) {
      return NextResponse.json(
        { error: `Market data provider error: ${res.status}` },
        { status: 502 }
      )
    }

    const data = await res.json()
    const res0 = data.chart?.result?.[0]
    if (!res0) {
      return NextResponse.json({ error: 'No chart data available' }, { status: 404 })
    }

    const meta = res0.meta || {}
    const quote = res0.indicators?.quote?.[0] || {}
    const timestamps = res0.timestamp || []
    const opens = quote.open || []
    const highs = quote.high || []
    const lows = quote.low || []
    const closes = quote.close || []
    const volumes = quote.volume || []

    const klines = []
    for (let i = 0; i < timestamps.length; i++) {
      const o = opens[i]
      const h = highs[i]
      const l = lows[i]
      const c = closes[i]
      if (o == null || h == null || l == null || c == null) continue

      klines.push({
        time: timestamps[i] * 1000,
        open: Number(o),
        high: Number(h),
        low: Number(l),
        close: Number(c),
        volume: Number(volumes[i] || 0),
        isClosed: i < timestamps.length - 1,
      })
    }

    const price = meta.regularMarketPrice || (klines.length > 0 ? klines[klines.length - 1].close : 100)
    
    // For previous close: prefer previous day's close or second-to-last bar, or fulldayChange if available
    let prevClose = meta.previousClose
    if (!prevClose && meta.fulldayChange != null && meta.regularMarketPrice != null) {
      prevClose = meta.regularMarketPrice - meta.fulldayChange
    }
    if (!prevClose && klines.length > 1) {
      prevClose = klines[klines.length - 2].close
    }
    if (!prevClose) {
      prevClose = price
    }

    const change = meta.fulldayChange ?? (price - prevClose)
    const changePercent = meta.regularMarketChangePercent ?? meta.fulldayChangePercent ?? (prevClose ? (change / prevClose) * 100 : 0)

    const ticker = {
      symbol: rawSym,
      price: Number(price.toFixed(meta.priceHint ?? 2)),
      change: Number(change.toFixed(meta.priceHint ?? 2)),
      changePercent: Number(changePercent.toFixed(2)),
      high24h: Number((meta.regularMarketDayHigh || (klines.length > 0 ? klines[klines.length - 1].high : price)).toFixed(meta.priceHint ?? 2)),
      low24h: Number((meta.regularMarketDayLow || (klines.length > 0 ? klines[klines.length - 1].low : price)).toFixed(meta.priceHint ?? 2)),
      volume24h: Number(meta.regularMarketVolume || 1000000),
    }

    return NextResponse.json({ klines, ticker })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 })
  }
}
