'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import TVHeader from '@/components/chart/TVHeader'
import TVLeftRail from '@/components/chart/TVLeftRail'
import TVRightDock from '@/components/chart/TVRightDock'
import TVBottomDock from '@/components/chart/TVBottomDock'
import CustomChartEngine from '@/components/chart/CustomChartEngine'
import IndicatorModal from '@/components/chart/IndicatorModal'
import AIAnalysisModal from '@/components/chart/AIAnalysisModal'
import SymbolSearch from '@/components/chart/SymbolSearch'
import { useChartStore, type Timeframe } from '@/store/chartStore'
import { useChartSync } from '@/hooks/useChartSync'

const TF_KEYS: Record<string, Timeframe> = {
  '1': '1m',
  '2': '5m',
  '3': '15m',
  '4': '1h',
  '5': '4h',
  '6': '1d',
  '7': '1w',
}

export default function ChartPage() {
  const params = useParams()
  const symbol = ((params?.symbol as string) || 'BTCUSDT').toUpperCase()
  useChartSync(symbol)
  const {
    timeframe,
    layoutMode,
    setSymbol,
    setActiveTool,
    setTimeframe,
    undoDrawing,
    redoDrawing,
    removeDrawing,
    selectedDrawingId,
    setSelectedDrawingId,
  } = useChartStore()

  const [showSearch, setShowSearch] = useState(false)
  const [showIndicators, setShowIndicators] = useState(false)
  const [showAI, setShowAI] = useState(false)

  useEffect(() => {
    setSymbol(symbol)
  }, [symbol, setSymbol])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowSearch(true)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redoDrawing(symbol)
        else undoDrawing(symbol)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redoDrawing(symbol)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedDrawingId) {
          e.preventDefault()
          removeDrawing(selectedDrawingId)
          setSelectedDrawingId(null)
        }
      } else if (e.key === 'Escape') {
        setShowSearch(false)
        setShowIndicators(false)
        setShowAI(false)
        setSelectedDrawingId(null)
        setActiveTool('crosshair')
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && TF_KEYS[e.key]) {
        setTimeframe(TF_KEYS[e.key])
      }
    }
    const onOpenSearch = () => setShowSearch(true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('chartflow:open-search', onOpenSearch)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('chartflow:open-search', onOpenSearch)
    }
  }, [setActiveTool, setTimeframe, undoDrawing, redoDrawing, removeDrawing, selectedDrawingId, setSelectedDrawingId, symbol])

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-white text-[#131722] select-none">
      <TVHeader
        onOpenSearch={() => setShowSearch(true)}
        onOpenIndicators={() => setShowIndicators(true)}
        onOpenAI={() => setShowAI(true)}
      />

      <div className="flex-1 flex overflow-hidden relative">
        <TVLeftRail />

        <main className="flex-1 h-full relative overflow-hidden bg-white border-[#e0e3eb]">
          {layoutMode === '1x1' && <CustomChartEngine symbol={symbol} timeframe={timeframe} />}

          {layoutMode === '2x1' && (
            <div className="grid grid-cols-2 h-full w-full gap-[1px] bg-[#e0e3eb]">
              <CustomChartEngine symbol={symbol} timeframe={timeframe} />
              <CustomChartEngine symbol={symbol === 'ETHUSDT' ? 'BTCUSDT' : 'ETHUSDT'} timeframe={timeframe} />
            </div>
          )}

          {layoutMode === '2x2' && (
            <div className="grid grid-cols-2 grid-rows-2 h-full w-full gap-[1px] bg-[#e0e3eb]">
              <CustomChartEngine symbol={symbol} timeframe={timeframe} compact />
              <CustomChartEngine symbol="ETHUSDT" timeframe={timeframe} compact />
              <CustomChartEngine symbol="SOLUSDT" timeframe={timeframe} compact />
              <CustomChartEngine symbol="BNBUSDT" timeframe={timeframe} compact />
            </div>
          )}
        </main>

        <TVRightDock />
      </div>

      <TVBottomDock />

      {showSearch && (
        <SymbolSearch currentSymbol={symbol} onClose={() => setShowSearch(false)} />
      )}
      <IndicatorModal isOpen={showIndicators} onClose={() => setShowIndicators(false)} />
      <AIAnalysisModal isOpen={showAI} onClose={() => setShowAI(false)} />
    </div>
  )
}
