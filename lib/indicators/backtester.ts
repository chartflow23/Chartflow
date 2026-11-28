import type { KlineData } from '@/lib/websocket/binance'
import { EMA, RSI, BollingerBands } from '@/lib/indicators/calculator'
import type { BacktestResult, BacktestTrade } from '@/store/chartStore'

export function runStrategyBacktest(
  klines: KlineData[],
  strategyName: string,
  code: string
): BacktestResult {
  if (klines.length < 60) {
    return {
      strategyName,
      netProfitPercent: 0,
      winRate: 0,
      profitFactor: 0,
      maxDrawdownPercent: 0,
      totalTrades: 0,
      trades: [],
    }
  }

  const closes = klines.map((k) => k.close)
  const lowerCode = code.toLowerCase()

  // Detect strategy logic from script or parameters
  const isRsiStrategy = lowerCode.includes('rsi') && !lowerCode.includes('ema')
  const isBbStrategy = lowerCode.includes('bollinger') || lowerCode.includes('bb')

  const emaFast = EMA(closes, 9)
  const emaSlow = EMA(closes, 21)
  const rsi = RSI(closes, 14)
  const bb = BollingerBands(closes, 20, 2)

  const trades: BacktestTrade[] = []
  let inPosition = false
  let entryPrice = 0
  let entryTime = 0
  let entryReason = ''

  let equity = 100
  let peakEquity = 100
  let maxDrawdown = 0

  for (let i = 30; i < klines.length; i++) {
    const k = klines[i]
    const prevK = klines[i - 1]
    let enterLong = false
    let exitLong = false
    let reason = ''

    if (isRsiStrategy) {
      const r = rsi[i]
      const prevR = rsi[i - 1]
      if (r !== null && prevR !== null) {
        if (!inPosition && prevR <= 30 && r > 30) {
          enterLong = true
          reason = 'RSI > 30 Reversal'
        } else if (inPosition && r >= 65) {
          exitLong = true
          reason = 'RSI >= 65 Target'
        }
      }
    } else if (isBbStrategy) {
      const band = bb[i]
      if (band.upper !== null && band.middle !== null) {
        if (!inPosition && prevK.close <= band.upper && k.close > band.upper) {
          enterLong = true
          reason = 'BB Upper Breakout'
        } else if (inPosition && k.close < band.middle) {
          exitLong = true
          reason = 'BB Middle Exit'
        }
      }
    } else {
      // Default: EMA 9/21 Momentum Cross + RSI > 50
      const f = emaFast[i]
      const s = emaSlow[i]
      const pf = emaFast[i - 1]
      const ps = emaSlow[i - 1]
      const r = rsi[i] ?? 55

      if (f !== null && s !== null && pf !== null && ps !== null) {
        if (!inPosition && pf <= ps && f > s && r > 48) {
          enterLong = true
          reason = 'EMA 9/21 Bull Cross'
        } else if (inPosition && pf >= ps && f < s) {
          exitLong = true
          reason = 'EMA 9/21 Bear Cross'
        }
      }
    }

    if (enterLong && !inPosition) {
      inPosition = true
      entryPrice = k.close
      entryTime = k.time
      entryReason = reason
    } else if (exitLong && inPosition) {
      const pnlPercent = ((k.close - entryPrice) / entryPrice) * 100 - 0.1 // 0.1% fee
      equity = equity * (1 + pnlPercent / 100)
      if (equity > peakEquity) peakEquity = equity
      const dd = ((peakEquity - equity) / peakEquity) * 100
      if (dd > maxDrawdown) maxDrawdown = dd

      trades.push({
        id: trades.length + 1,
        type: 'LONG',
        entryTime,
        entryPrice,
        exitTime: k.time,
        exitPrice: k.close,
        pnlPercent,
        reason: `${entryReason} → ${reason}`,
      })
      inPosition = false
    }
  }

  const wins = trades.filter((t) => t.pnlPercent > 0)
  const losses = trades.filter((t) => t.pnlPercent <= 0)
  const grossProfit = wins.reduce((a, b) => a + b.pnlPercent, 0)
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b.pnlPercent, 0))

  return {
    strategyName,
    netProfitPercent: equity - 100,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
    maxDrawdownPercent: maxDrawdown,
    totalTrades: trades.length,
    trades: trades.reverse(),
  }
}
