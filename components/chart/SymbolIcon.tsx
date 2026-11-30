'use client'

import { useState } from 'react'

interface SymbolIconProps {
  symbol: string
  size?: number
  className?: string
}

export default function SymbolIcon({ symbol, size = 20, className = '' }: SymbolIconProps) {
  const sym = symbol.toUpperCase().replace('USDT', '')
  const [failed, setFailed] = useState(false)

  // 1. Commodities / Futures Custom Badges
  if (sym === 'GOLD' || sym === 'XAU' || sym === 'XAUUSD' || sym === 'XAUSD') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-gradient-to-tr from-amber-600 via-amber-400 to-yellow-200 border border-amber-300 text-[10px] font-black text-amber-950 flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title={sym === 'GOLD' ? 'Gold Futures' : 'Gold Spot (XAU/USD)'}
      >
        Au
      </div>
    )
  }

  if (sym === 'SILVER' || sym === 'XAG' || sym === 'XAGUSD') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-gradient-to-tr from-slate-400 via-gray-200 to-slate-100 border border-slate-300 text-[10px] font-black text-slate-800 flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Silver"
      >
        Ag
      </div>
    )
  }

  if (sym === 'USOIL' || sym === 'BRENT' || sym === 'WTI') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#131722] border border-amber-500/40 text-[9px] font-black text-amber-400 flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Crude Oil"
      >
        🛢️
      </div>
    )
  }

  if (sym === 'NATGAS') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-cyan-600 text-white text-[9px] font-black flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Natural Gas"
      >
        GAS
      </div>
    )
  }

  // 2. Forex / Currencies
  if (sym === 'EURUSD' || sym === 'EUR') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#003399] border border-blue-400 text-[9px] font-black text-amber-300 flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Euro / US Dollar"
      >
        €
      </div>
    )
  }

  if (sym === 'GBPUSD' || sym === 'GBP') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#1e293b] border border-purple-400 text-[9px] font-black text-purple-300 flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="British Pound"
      >
        £
      </div>
    )
  }

  if (sym === 'USDJPY' || sym === 'JPY') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-rose-600 border border-rose-300 text-[9px] font-black text-white flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Japanese Yen"
      >
        ¥
      </div>
    )
  }

  if (sym === 'DXY' || sym === 'USD') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-emerald-700 border border-emerald-300 text-[10px] font-black text-white flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="US Dollar Index"
      >
        $
      </div>
    )
  }

  // 3. Stocks & Indices
  if (sym === 'AAPL') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#131722] text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Apple Inc."
      >
        
      </div>
    )
  }

  if (sym === 'NVDA') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#76b900] text-black text-[9px] font-black flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="NVIDIA"
      >
        NV
      </div>
    )
  }

  if (sym === 'TSLA') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#e82127] text-white text-[9px] font-black flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title="Tesla"
      >
        T
      </div>
    )
  }

  if (sym === 'MSFT') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-white border border-[#e0e3eb] grid grid-cols-2 p-0.5 gap-0.5 shrink-0 shadow-xs ${className}`}
        title="Microsoft"
      >
        <span className="bg-[#f25022] rounded-[1px]" />
        <span className="bg-[#7fba00] rounded-[1px]" />
        <span className="bg-[#00a4ef] rounded-[1px]" />
        <span className="bg-[#ffb900] rounded-[1px]" />
      </div>
    )
  }

  if (sym === 'SPX' || sym === 'NDX' || sym === 'DJIA') {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#2962ff] text-white text-[8px] font-black flex items-center justify-center shrink-0 shadow-xs ${className}`}
        title={sym}
      >
        {sym}
      </div>
    )
  }

  // 4. Fallback Crypto from Coincap CDN
  const base = symbol.replace(/USDT$|BUSD$|USD$/i, '').toLowerCase()

  if (failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-full bg-[#131722] text-white text-[9px] font-bold flex items-center justify-center shrink-0 ${className}`}
      >
        {base.slice(0, 3).toUpperCase()}
      </div>
    )
  }

  return (
    <img
      src={`https://assets.coincap.io/assets/icons/${base}@2x.png`}
      alt={base.toUpperCase()}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className={`rounded-full object-cover bg-slate-100 shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
