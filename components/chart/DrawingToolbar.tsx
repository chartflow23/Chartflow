'use client'

import { useState } from 'react'
import {
  MousePointer2,
  Crosshair,
  TrendingUp,
  Minus,
  Square,
  Circle,
  Type,
  Ruler,
  Maximize2,
  Trash2,
  Eye,
  Settings2
} from 'lucide-react'
import { useChartStore, type DrawingTool } from '@/store/chartStore'
import clsx from 'clsx'

const TOOLS: { id: DrawingTool; icon: any; label: string }[] = [
  { id: 'cursor', icon: MousePointer2, label: 'Pointer (Cross / Arrow)' },
  { id: 'trend_line', icon: TrendingUp, label: 'Trend Line' },
  { id: 'horizontal_line', icon: Minus, label: 'Horizontal Ray / Level' },
  { id: 'rectangle', icon: Square, label: 'Rectangle Zone (Support/Resistance)' },
  { id: 'ellipse', icon: Circle, label: 'Circle / Highlight' },
  { id: 'text', icon: Type, label: 'Annotation Text' },
  { id: 'measure', icon: Ruler, label: 'Price & Time Range Measure' },
]

export default function DrawingToolbar() {
  const { activeTool, setActiveTool } = useChartStore()

  return (
    <aside className="w-12 border-r border-base-500 bg-base-700/60 flex flex-col items-center py-2 gap-1 z-10 select-none">
      {TOOLS.map((t) => {
        const Icon = t.icon
        const isActive = activeTool === t.id
        return (
          <button
            key={t.id}
            title={t.label}
            onClick={() => setActiveTool(t.id)}
            className={clsx(
              'w-8 h-8 rounded-lg flex items-center justify-center transition-all',
              isActive
                ? 'bg-accent-indigo text-white shadow-md shadow-accent-indigo/30'
                : 'text-base-300 hover:text-base-100 hover:bg-base-600'
            )}
          >
            <Icon className="w-4 h-4" />
          </button>
        )
      })}

      <div className="w-6 h-[1px] bg-base-500 my-1" />

      <button
        title="Clear Drawings"
        className="w-8 h-8 rounded-lg flex items-center justify-center text-base-400 hover:text-accent-red hover:bg-base-600 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </aside>
  )
}
