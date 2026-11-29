'use client'

import { useEffect, useState } from 'react'
import {
  Crosshair,
  TrendingUp,
  Spline,
  Square,
  Ruler,
  Magnet,
  Lock,
  Eye,
  EyeOff,
  Trash2,
  RotateCcw,
  Target,
  Type,
  Columns,
} from 'lucide-react'
import { useChartStore, type DrawingTool } from '@/store/chartStore'
import { useAuth } from '@/components/auth/auth-context'
import clsx from 'clsx'
import toast from 'react-hot-toast'

interface SubTool {
  id: DrawingTool
  label: string
  hotkey?: string
}

interface ToolGroup {
  id: string
  label: string
  activeTool: DrawingTool
  icon: any
  subtools: SubTool[]
}

const TOOL_GROUPS: ToolGroup[] = [
  {
    id: 'cursors',
    label: 'Cursors',
    activeTool: 'crosshair',
    icon: Crosshair,
    subtools: [
      { id: 'crosshair', label: 'Crosshair', hotkey: 'C' },
      { id: 'cursor', label: 'Arrow' },
    ],
  },
  {
    id: 'trend_lines',
    label: 'Trend Line Tools',
    activeTool: 'trend_line',
    icon: TrendingUp,
    subtools: [
      { id: 'trend_line', label: 'Trend Line', hotkey: 'T' },
      { id: 'ray', label: 'Ray' },
      { id: 'extended_line', label: 'Extended Line' },
      { id: 'info_line', label: 'Info Line' },
      { id: 'horizontal_line', label: 'Horizontal Line', hotkey: 'H' },
      { id: 'vertical_line', label: 'Vertical Line' },
      { id: 'cross_line', label: 'Cross Line' },
    ],
  },
  {
    id: 'channels',
    label: 'Channels & Pitchforks',
    activeTool: 'parallel_channel',
    icon: Columns,
    subtools: [
      { id: 'parallel_channel', label: 'Parallel Channel' },
      { id: 'pitchfork', label: 'Pitchfork' },
      { id: 'gann_fan', label: 'Gann Fan' },
    ],
  },
  {
    id: 'fibonacci',
    label: 'FIBONACCI',
    activeTool: 'fibonacci_retracement',
    icon: Spline,
    subtools: [
      { id: 'fibonacci_retracement', label: 'Fib retracement', hotkey: 'Alt F' },
      { id: 'trend_based_fib_extension', label: 'Trend based fib extension' },
      { id: 'fib_channel', label: 'Fib channel' },
      { id: 'fib_time_zone', label: 'Fib time zone' },
      { id: 'fib_resistance_fan', label: 'Fib resistance fan' },
      { id: 'trend_based_fib_time', label: 'Trend based fib time' },
      { id: 'fib_circles', label: 'Fib circles' },
      { id: 'fib_spiral', label: 'Fib spiral' },
      { id: 'fib_resistance_arcs', label: 'Fib resistance arcs' },
      { id: 'fib_wedge', label: 'Fib wedge' },
      { id: 'pitchfork', label: 'Pitchfork' },
    ],
  },
  {
    id: 'gann',
    label: 'GANN',
    activeTool: 'gann_fan',
    icon: Ruler,
    subtools: [
      { id: 'gann_box', label: 'Gann box' },
      { id: 'gann_square_fixed', label: 'Gann square fixed' },
      { id: 'gann_square', label: 'Gann square' },
      { id: 'gann_fan', label: 'Gann fan' },
    ],
  },
  {
    id: 'geometric',
    label: 'Geometric Shapes',
    activeTool: 'rectangle',
    icon: Square,
    subtools: [
      { id: 'rectangle', label: 'Rectangle', hotkey: 'R' },
      { id: 'ellipse', label: 'Ellipse' },
      { id: 'triangle', label: 'Triangle' },
    ],
  },
  {
    id: 'annotations',
    label: 'Annotation Tools',
    activeTool: 'text',
    icon: Type,
    subtools: [
      { id: 'text', label: 'Text' },
      { id: 'callout', label: 'Callout' },
      { id: 'arrow', label: 'Arrow Marker' },
    ],
  },
  {
    id: 'positions',
    label: 'Forecasting & Measurement',
    activeTool: 'long_position',
    icon: Target,
    subtools: [
      { id: 'long_position', label: 'Long Position' },
      { id: 'short_position', label: 'Short Position' },
    ],
  },
  {
    id: 'prediction',
    label: 'Measure',
    activeTool: 'measure',
    icon: Ruler,
    subtools: [
      { id: 'measure', label: 'Measure', hotkey: 'M' },
      { id: 'price_range', label: 'Price Range' },
      { id: 'date_range', label: 'Date Range' },
    ],
  },
]

const QUICK_COLORS = ['#2962ff', '#089981', '#f23645', '#ff7b1c', '#8957e5', '#131722']

export default function TVLeftRail() {
  const {
    symbol,
    activeTool,
    setActiveTool,
    activeDrawingColor,
    setActiveDrawingColor,
    activeLineWidth,
    setActiveLineWidth,
    isMagnet,
    toggleMagnet,
    drawingsLocked,
    toggleDrawingsLocked,
    drawingsHidden,
    toggleDrawingsHidden,
    undoDrawing,
    clearDrawings,
  } = useChartStore()

  const [openDrawer, setOpenDrawer] = useState<string | null>(null)
  const [showColorPicker, setShowColorPicker] = useState(false)

  const { user, requireAuth } = useAuth()

  const selectTool = (tool: DrawingTool) => {
    if (tool === 'crosshair' || tool === 'cursor') {
      setActiveTool(tool)
      return
    }

    if (!user) {
      try {
        sessionStorage.setItem('chartflow:pending-tool', tool)
      } catch {}
      requireAuth(
        'Sign in with Google to draw on charts and keep every drawing saved to your workspace.'
      )
      return
    }

    setActiveTool(tool)
  }

  // After the Google redirect, restore the tool the visitor tried to use.
  useEffect(() => {
    if (!user) return
    let pending: string | null = null
    try {
      pending = sessionStorage.getItem('chartflow:pending-tool')
    } catch {}
    if (!pending) return
    try {
      sessionStorage.removeItem('chartflow:pending-tool')
    } catch {}
    setActiveTool(pending as DrawingTool)
  }, [user, setActiveTool])

  return (
    <aside className="w-[72px] h-full bg-white border-r border-[#e0e3eb] flex flex-col items-center py-2 select-none z-30 justify-between">
      <div className="flex flex-col items-center gap-1.5 w-full">
        {TOOL_GROUPS.map((group) => {
          const Icon = group.icon
          const isActive =
            activeTool === group.activeTool ||
            group.subtools.some((st) => st.id === activeTool)

          return (
            <div
              key={group.id}
              className="relative w-full flex flex-col items-center justify-center"
              onMouseEnter={() => setOpenDrawer(group.id)}
              onMouseLeave={() => setOpenDrawer(null)}
            >
              <button
                onClick={() => selectTool(group.activeTool)}
                title={group.label}
                className={clsx(
                  'w-10 h-10 rounded flex items-center justify-center transition-colors relative',
                  isActive
                    ? 'text-[#2962ff] bg-[#e3effd] shadow-sm'
                    : 'text-[#131722] hover:bg-[#f0f3fa]'
                )}
              >
                <Icon className="w-5 h-5 stroke-[1.8]" />
                {group.subtools.length > 1 && (
                  <span className="absolute bottom-0 right-0 w-[8px] h-[8px] border-r border-b border-[#787b86] rounded-br" />
                )}
              </button>

              {openDrawer === group.id && (
                <div className="absolute left-[72px] top-0 bg-white border border-[#e0e3eb] rounded-lg shadow-xl py-2 w-72 z-50">
                  <div className="px-3 py-1.5 text-[11px] uppercase font-bold text-[#787b86] border-b border-[#e0e3eb] mb-1.5">
                    {group.label}
                  </div>
                  {group.subtools.map((st) => {
                    const isStActive = activeTool === st.id
                    return (
                      <button
                        key={st.id}
                        onClick={() => {
                          selectTool(st.id)
                          setOpenDrawer(null)
                        }}
                        className={clsx(
                          'w-full text-left px-3 py-2.5 text-sm flex items-center justify-between transition-colors',
                          isStActive
                            ? 'bg-[#e3effd] text-[#2962ff] font-semibold'
                            : 'text-[#131722] hover:bg-[#f0f3fa]'
                        )}
                      >
                        <span>{st.label}</span>
                        {st.hotkey && (
                          <kbd className="text-[11px] text-[#787b86] font-mono">{st.hotkey}</kbd>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}

        {/* Fibonacci Retracement — quick access */}
        <button
          onClick={() => selectTool('fibonacci_retracement')}
          title="Fibonacci Retracement (F)"
          className={clsx(
            'w-10 h-10 rounded flex flex-col items-center justify-center gap-0.5 transition-colors',
            activeTool === 'fibonacci_retracement'
              ? 'text-[#2962ff] bg-[#e3effd] shadow-sm'
              : 'text-[#131722] hover:bg-[#f0f3fa]'
          )}
        >
          <Spline className="w-4 h-4 stroke-[1.8]" />
          <span className="text-[8px] font-bold leading-none">FIB</span>
        </button>

        <div className="w-6 h-[1px] bg-[#e0e3eb] my-1.5" />

        {/* Magnet */}
        <button
          onClick={toggleMagnet}
          title="Magnet"
          className={clsx(
            'w-10 h-10 rounded flex items-center justify-center transition-colors',
            isMagnet ? 'text-[#2962ff] bg-[#e3effd]' : 'text-[#131722] hover:bg-[#f0f3fa]'
          )}
        >
          <Magnet className="w-5 h-5 stroke-[1.8]" />
        </button>

        {/* Lock */}
        <button
          onClick={toggleDrawingsLocked}
          title="Lock"
          className={clsx(
            'w-10 h-10 rounded flex items-center justify-center transition-colors',
            drawingsLocked ? 'text-[#2962ff] bg-[#e3effd]' : 'text-[#131722] hover:bg-[#f0f3fa]'
          )}
        >
          <Lock className="w-5 h-5 stroke-[1.8]" />
        </button>

        {/* Hide */}
        <button
          onClick={toggleDrawingsHidden}
          title="Hide"
          className={clsx(
            'w-10 h-10 rounded flex flex-col items-center justify-center gap-1 transition-colors',
            drawingsHidden ? 'text-[#2962ff] bg-[#e3effd]' : 'text-[#131722] hover:bg-[#f0f3fa]'
          )}
        >
          {drawingsHidden ? <EyeOff className="w-5 h-5 stroke-[1.8]" /> : <Eye className="w-5 h-5 stroke-[1.8]" />}
        </button>

        {/* Undo */}
        <button
          onClick={() => undoDrawing(symbol)}
          title="Undo"
          className="w-10 h-10 rounded flex flex-col items-center justify-center gap-1 text-[#131722] hover:bg-[#f0f3fa]"
        >
          <RotateCcw className="w-5 h-5 stroke-[1.8]" />
        </button>

        {/* Color & Width */}
        <div className="relative">
          <button
            onClick={() => setShowColorPicker(!showColorPicker)}
            title="Color"
            className="w-10 h-10 rounded flex flex-col items-center justify-center gap-1 hover:bg-[#f0f3fa]"
          >
            <span className="w-5 h-5 rounded-full border border-[#e0e3eb]" style={{ backgroundColor: activeDrawingColor }} />
          </button>
          {showColorPicker && (
            <div className="absolute left-[72px] bottom-0 bg-white border border-[#e0e3eb] rounded-lg shadow-xl p-3 w-64 z-50">
              <div className="text-[11px] font-bold text-[#787b86] uppercase mb-2">Color</div>
              <div className="flex gap-2.5 mb-3">
                {QUICK_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => {
                      setActiveDrawingColor(c)
                      setShowColorPicker(false)
                    }}
                    style={{ backgroundColor: c }}
                    className={clsx(
                      'w-6 h-6 rounded-full',
                      activeDrawingColor === c && 'ring-2 ring-[#2962ff] ring-offset-1'
                    )}
                  />
                ))}
              </div>
              <div className="text-[11px] font-bold text-[#787b86] uppercase mb-1.5">Thickness</div>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((w) => (
                  <button
                    key={w}
                    onClick={() => setActiveLineWidth(w)}
                    className={clsx(
                      'flex-1 py-1.5 rounded text-sm font-mono',
                      activeLineWidth === w ? 'bg-[#e3effd] text-[#2962ff] font-bold' : 'hover:bg-[#f0f3fa] text-[#131722]'
                    )}
                  >
                    {w}px
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Trash */}
      <button
        onClick={() => {
          clearDrawings(symbol)
          toast.success(`Removed drawings for ${symbol}`)
        }}
        title="Delete"
        className="w-10 h-10 rounded flex flex-col items-center justify-center gap-1 text-[#131722] hover:text-[#f23645] hover:bg-[#fff0f1] transition-colors"
      >
        <Trash2 className="w-5 h-5 stroke-[1.8]" />
      </button>
    </aside>
  )
}
