'use client'

import { useMemo } from 'react'
import { Bot, TrendingUp, TrendingDown, Target, X, Activity } from 'lucide-react'
import { useChartStore } from '@/store/chartStore'
import { EMA, RSI, ATR, PivotPointsClassic } from '@/lib/indicators/calculator'

interface AIAnalysisModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function AIAnalysisModal({ isOpen, onClose }: AIAnalysisModalProps) {
  const { symbol, currentPrice, timeframe, klines } = useChartStore()

  const analysis = useMemo(() => {
    if (!klines || klines.length < 60) return null

    const closes = klines.map((k) => k.close)
    const ema20Arr = EMA(closes, 20)
    const ema50Arr = EMA(closes, 50)
    const rsiArr = RSI(closes, 14)
    const atrArr = ATR(klines, 14)

    const price = currentPrice || closes[closes.length - 1]
    const ema20 = ema20Arr[ema20Arr.length - 1] ?? price
    const ema50 = ema50Arr[ema50Arr.length - 1] ?? price
    const rsi = rsiArr[rsiArr.length - 1] ?? 50
    const atr = atrArr[atrArr.length - 1] ?? price * 0.015

    const prevCandle = klines[klines.length - 2]
    const pivots = PivotPointsClassic(prevCandle)

    const trendScore =
      (price > ema20 ? 1 : -1) +
      (ema20 > ema50 ? 1 : -1) +
      (rsi > 50 && rsi < 70 ? 1 : rsi >= 70 ? -0.5 : rsi <= 30 ? 0.5 : -1)

    const isBullish = trendScore >= 0
    const confidence = Math.min(94, Math.max(52, Math.round(65 + Math.abs(trendScore) * 10)))

    const entry = price
    const stopLoss = isBullish ? price - atr * 1.5 : price + atr * 1.5
    const target1 = isBullish ? price + atr * 2.5 : price - atr * 2.5

    const observations: string[] = [
      price > ema20
        ? `Price ($${price.toFixed(2)}) is trading above EMA(20) ($${ema20.toFixed(2)}), confirming short-term bullish structure.`
        : `Price ($${price.toFixed(2)}) is below EMA(20) ($${ema20.toFixed(2)}), indicating short-term selling pressure.`,
      ema20 > ema50
        ? `Golden alignment: EMA(20) remains above EMA(50) ($${ema50.toFixed(2)}).`
        : `Bearish alignment: EMA(20) is below EMA(50) ($${ema50.toFixed(2)}).`,
      rsi >= 70
        ? `RSI(14) is overbought at ${rsi.toFixed(1)} — watch for profit-taking near R1 ($${pivots.r1.toFixed(2)}).`
        : rsi <= 30
        ? `RSI(14) is oversold at ${rsi.toFixed(1)} — potential bounce near S1 ($${pivots.s1.toFixed(2)}).`
        : `RSI(14) is balanced at ${rsi.toFixed(1)} with room for expansion.`,
    ]

    return {
      isBullish,
      confidence,
      rsi,
      atr,
      pivots,
      entry,
      stopLoss,
      target1,
      observations,
    }
  }, [klines, currentPrice])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#0d0d10]/95 border border-white/15 rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#121216]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#089981]/20 flex items-center justify-center">
              <Bot className="w-4 h-4 text-[#089981]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Quantitative Structure Scanner</h3>
              <p className="text-xs text-zinc-400 font-mono">
                {symbol} • {timeframe.toUpperCase()} • Live OHLCV Telemetry
              </p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!analysis ? (
            <div className="py-10 text-center text-sm text-zinc-500">
              Waiting for historical candle buffer to compute technical structure...
            </div>
          ) : (
            <>
              <div className="p-4 rounded-xl bg-[#121216] border border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-zinc-500 font-semibold uppercase tracking-wider">Computed Bias</div>
                  <div className={`text-base font-bold flex items-center gap-2 mt-0.5 ${analysis.isBullish ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                    {analysis.isBullish ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                    <span>{analysis.isBullish ? 'BULLISH STRUCTURE' : 'BEARISH STRUCTURE'}</span>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-[11px] text-zinc-500 font-sans uppercase">Signal Strength</div>
                  <div className="text-lg font-bold text-white">{analysis.confidence}%</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2.5 font-mono text-xs">
                <div className="p-3 rounded-xl bg-[#121216] border border-white/10">
                  <div className="text-[11px] text-zinc-500 font-sans">RSI (14)</div>
                  <div className="font-bold text-white text-sm mt-0.5">{analysis.rsi.toFixed(1)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121216] border border-white/10">
                  <div className="text-[11px] text-zinc-500 font-sans">ATR (14)</div>
                  <div className="font-bold text-white text-sm mt-0.5">${analysis.atr.toFixed(2)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121216] border border-white/10">
                  <div className="text-[11px] text-zinc-500 font-sans">Pivot S1</div>
                  <div className="font-bold text-[#089981] text-sm mt-0.5">${analysis.pivots.s1.toFixed(2)}</div>
                </div>
                <div className="p-3 rounded-xl bg-[#121216] border border-white/10">
                  <div className="text-[11px] text-zinc-500 font-sans">Pivot R1</div>
                  <div className="font-bold text-[#f23645] text-sm mt-0.5">${analysis.pivots.r1.toFixed(2)}</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#121216] border border-[#ff7b1c]/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-[#ff7b3b]" />
                    ATR-Calibrated Setup ({analysis.isBullish ? 'LONG' : 'SHORT'})
                  </span>
                  <span className="text-xs text-zinc-400 font-mono">R:R 1 : 2.67</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-mono">
                  <div className="p-2.5 rounded-lg bg-[#09090b] border border-white/10">
                    <div className="text-[10px] text-zinc-500 font-sans">Entry</div>
                    <div className="font-bold text-white text-sm mt-0.5">${analysis.entry.toFixed(2)}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#09090b] border border-white/10">
                    <div className="text-[10px] text-[#089981] font-sans">Target 1 (2.5 ATR)</div>
                    <div className="font-bold text-[#089981] text-sm mt-0.5">${analysis.target1.toFixed(2)}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#09090b] border border-white/10">
                    <div className="text-[10px] text-[#f23645] font-sans">Stop (1.5 ATR)</div>
                    <div className="font-bold text-[#f23645] text-sm mt-0.5">${analysis.stopLoss.toFixed(2)}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] text-zinc-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" /> Live Technical Breakdown
                </div>
                {analysis.observations.map((obs, i) => (
                  <div key={i} className="text-xs text-zinc-300 flex items-start gap-2 leading-relaxed">
                    <span className="text-[#ff7b3b] mt-0.5">•</span>
                    <span>{obs}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
