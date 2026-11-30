// ============================================================
// Technical Indicators Calculator
// Pure TypeScript — no dependencies
// ============================================================

export type OHLCV = {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

// ---- Simple Moving Average ----
export function SMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = []
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      result.push(null)
    } else {
      const slice = values.slice(i - period + 1, i + 1)
      result.push(slice.reduce((a, b) => a + b, 0) / period)
    }
  }
  return result
}

// ---- Exponential Moving Average ----
export function EMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = []
  const k = 2 / (period + 1)
  let ema: number | null = null

  for (let i = 0; i < values.length; i++) {
    if (ema === null) {
      if (i >= period - 1) {
        ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period
        result.push(ema)
      } else {
        result.push(null)
      }
    } else {
      ema = values[i] * k + ema * (1 - k)
      result.push(ema)
    }
  }
  return result
}

// ---- Weighted Moving Average ----
export function WMA(values: number[], period: number): (number | null)[] {
  const result: (number | null)[] = []
  const weights = Array.from({ length: period }, (_, i) => i + 1)
  const weightSum = weights.reduce((a, b) => a + b, 0)

  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      result.push(null)
    } else {
      const slice = values.slice(i - period + 1, i + 1)
      const weighted = slice.reduce((acc, val, idx) => acc + val * weights[idx], 0)
      result.push(weighted / weightSum)
    }
  }
  return result
}

// ---- RSI (Wilder's Smoothing / RMA) ----
export function RSI(closes: number[], period = 14): (number | null)[] {
  const result: (number | null)[] = []
  if (closes.length === 0) return result

  const gains: number[] = []
  const losses: number[] = []

  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1]
    gains.push(diff > 0 ? diff : 0)
    losses.push(diff < 0 ? -diff : 0)
  }

  result.push(null)
  let avgGain = 0
  let avgLoss = 0

  for (let i = 0; i < gains.length; i++) {
    if (i < period - 1) {
      result.push(null)
    } else if (i === period - 1) {
      avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period
      avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss
      result.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + rs))
    } else {
      avgGain = (avgGain * (period - 1) + gains[i]) / period
      avgLoss = (avgLoss * (period - 1) + losses[i]) / period
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss
      result.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + rs))
    }
  }
  return result
}

// ---- MACD ----
export type MACDResult = {
  macd: number | null
  signal: number | null
  histogram: number | null
}

export function MACD(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MACDResult[] {
  const fastEMA = EMA(closes, fastPeriod)
  const slowEMA = EMA(closes, slowPeriod)

  const macdLine: (number | null)[] = fastEMA.map((f, i) =>
    f !== null && slowEMA[i] !== null ? f - (slowEMA[i] as number) : null
  )

  const macdValues = macdLine.filter((v) => v !== null) as number[]
  const signalValues = EMA(macdValues, signalPeriod)

  let sigIdx = 0
  const result: MACDResult[] = []

  for (let i = 0; i < closes.length; i++) {
    const macd = macdLine[i]
    if (macd === null) {
      result.push({ macd: null, signal: null, histogram: null })
    } else {
      const signal = signalValues[sigIdx] ?? null
      result.push({
        macd,
        signal,
        histogram: macd !== null && signal !== null ? macd - signal : null,
      })
      sigIdx++
    }
  }

  return result
}

// ---- Bollinger Bands ----
export type BollingerResult = {
  upper: number | null
  middle: number | null
  lower: number | null
}

export function BollingerBands(
  closes: number[],
  period = 20,
  stdDevMultiplier = 2
): BollingerResult[] {
  const sma = SMA(closes, period)
  return sma.map((middle, i) => {
    if (middle === null || i < period - 1) {
      return { upper: null, middle: null, lower: null }
    }
    const slice = closes.slice(i - period + 1, i + 1)
    const mean = middle
    const variance = slice.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / period
    const stdDev = Math.sqrt(variance)
    return {
      upper: middle + stdDevMultiplier * stdDev,
      middle,
      lower: middle - stdDevMultiplier * stdDev,
    }
  })
}

// ---- ATR (Average True Range) ----
export function ATR(candles: OHLCV[], period = 14): (number | null)[] {
  const trueRanges: number[] = []
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      trueRanges.push(candles[i].high - candles[i].low)
    } else {
      const hl = candles[i].high - candles[i].low
      const hpc = Math.abs(candles[i].high - candles[i - 1].close)
      const lpc = Math.abs(candles[i].low - candles[i - 1].close)
      trueRanges.push(Math.max(hl, hpc, lpc))
    }
  }
  return SMA(trueRanges, period)
}

// ---- Stochastic Oscillator ----
export type StochasticResult = { k: number | null; d: number | null }

export function Stochastic(
  candles: OHLCV[],
  kPeriod = 14,
  dPeriod = 3
): StochasticResult[] {
  const kValues: (number | null)[] = []

  for (let i = 0; i < candles.length; i++) {
    if (i < kPeriod - 1) {
      kValues.push(null)
      continue
    }
    const slice = candles.slice(i - kPeriod + 1, i + 1)
    const highest = Math.max(...slice.map((c) => c.high))
    const lowest = Math.min(...slice.map((c) => c.low))
    const k = highest === lowest ? 0 : ((candles[i].close - lowest) / (highest - lowest)) * 100
    kValues.push(k)
  }

  const validK = kValues.filter((v): v is number => v !== null)
  const dRaw = SMA(validK, dPeriod)

  let dIdx = 0
  const result: StochasticResult[] = []
  for (const k of kValues) {
    if (k === null) {
      result.push({ k: null, d: null })
    } else {
      result.push({ k, d: dRaw[dIdx] ?? null })
      dIdx++
    }
  }
  return result
}

// ---- Volume Weighted Average Price (Session-Reset UTC Daily) ----
export function VWAP(candles: OHLCV[]): number[] {
  let cumulativePV = 0
  let cumulativeV = 0
  let currentDay = -1
  return candles.map((c) => {
    const dayBucket = Math.floor(c.time / 86400000)
    if (dayBucket !== currentDay) {
      currentDay = dayBucket
      cumulativePV = 0
      cumulativeV = 0
    }
    const typicalPrice = (c.high + c.low + c.close) / 3
    cumulativePV += typicalPrice * c.volume
    cumulativeV += c.volume
    return cumulativeV === 0 ? typicalPrice : cumulativePV / cumulativeV
  })
}

// ---- Support & Resistance (Pivot Points) ----
export type PivotPoints = {
  pp: number; r1: number; r2: number; r3: number
  s1: number; s2: number; s3: number
}

export function PivotPointsClassic(candle: OHLCV): PivotPoints {
  const pp = (candle.high + candle.low + candle.close) / 3
  return {
    pp,
    r1: 2 * pp - candle.low,
    r2: pp + (candle.high - candle.low),
    r3: candle.high + 2 * (pp - candle.low),
    s1: 2 * pp - candle.high,
    s2: pp - (candle.high - candle.low),
    s3: candle.low - 2 * (candle.high - pp),
  }
}

// ---- Ichimoku Cloud ----
export type IchimokuResult = {
  tenkan: number | null
  kijun: number | null
  senkouA: number | null
  senkouB: number | null
  chikou: number | null
}

export function Ichimoku(
  candles: OHLCV[],
  tenkanPeriod = 9,
  kijunPeriod = 26,
  senkouBPeriod = 52,
  displacement = 26
): IchimokuResult[] {
  const midpoint = (arr: OHLCV[]) =>
    (Math.max(...arr.map((c) => c.high)) + Math.min(...arr.map((c) => c.low))) / 2

  return candles.map((_, i) => ({
    tenkan: i >= tenkanPeriod - 1 ? midpoint(candles.slice(i - tenkanPeriod + 1, i + 1)) : null,
    kijun: i >= kijunPeriod - 1 ? midpoint(candles.slice(i - kijunPeriod + 1, i + 1)) : null,
    senkouA:
      i >= kijunPeriod - 1 && i >= tenkanPeriod - 1
        ? (midpoint(candles.slice(i - tenkanPeriod + 1, i + 1)) +
            midpoint(candles.slice(i - kijunPeriod + 1, i + 1))) /
          2
        : null,
    senkouB:
      i >= senkouBPeriod - 1
        ? midpoint(candles.slice(i - senkouBPeriod + 1, i + 1))
        : null,
    chikou: candles[i - displacement]?.close ?? null,
  }))
}

export type IndicatorType =
  | 'SMA' | 'EMA' | 'WMA'
  | 'RSI' | 'MACD'
  | 'BB' | 'ATR'
  | 'STOCH' | 'VWAP'
  | 'ICHIMOKU'

export const INDICATOR_METADATA: Record<IndicatorType, {
  label: string
  description: string
  defaultParams: Record<string, number>
  panel: 'main' | 'sub'
  color: string
}> = {
  SMA:      { label: 'Simple MA',         description: 'Simple Moving Average',           defaultParams: { period: 20 },             panel: 'main', color: '#F0883E' },
  EMA:      { label: 'Exponential MA',    description: 'Exponential Moving Average',       defaultParams: { period: 20 },             panel: 'main', color: '#58A6FF' },
  WMA:      { label: 'Weighted MA',       description: 'Weighted Moving Average',          defaultParams: { period: 20 },             panel: 'main', color: '#8957E5' },
  RSI:      { label: 'RSI',              description: 'Relative Strength Index',          defaultParams: { period: 14 },             panel: 'sub',  color: '#39C5CF' },
  MACD:     { label: 'MACD',             description: 'Moving Average Convergence/Div',   defaultParams: { fast: 12, slow: 26, sig: 9 }, panel: 'sub', color: '#58A6FF' },
  BB:       { label: 'Bollinger Bands',   description: 'Bollinger Bands (Volatility)',     defaultParams: { period: 20, std: 2 },     panel: 'main', color: '#E3B341' },
  ATR:      { label: 'ATR',              description: 'Average True Range',               defaultParams: { period: 14 },             panel: 'sub',  color: '#F0883E' },
  STOCH:    { label: 'Stochastic',        description: 'Stochastic Oscillator',           defaultParams: { k: 14, d: 3 },            panel: 'sub',  color: '#8957E5' },
  VWAP:     { label: 'VWAP',             description: 'Volume Weighted Average Price',    defaultParams: {},                         panel: 'main', color: '#E3B341' },
  ICHIMOKU: { label: 'Ichimoku Cloud',    description: 'Ichimoku Kinko Hyo',              defaultParams: { t: 9, k: 26, s: 52 },     panel: 'main', color: '#58A6FF' },
}
