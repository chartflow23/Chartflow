'use client'

import { Plus, X, Eye, EyeOff } from 'lucide-react'
import { useChartStore } from '@/store/chartStore'
import { INDICATOR_METADATA, type IndicatorType } from '@/lib/indicators/calculator'

interface IndicatorModalProps {
  isOpen: boolean
  onClose: () => void
}

const PARAM_LABELS: Record<string, string> = {
  period: 'Period',
  std: 'StdDev',
  fast: 'Fast',
  slow: 'Slow',
  sig: 'Signal',
  k: '%K / Kijun',
  d: '%D',
  t: 'Tenkan',
  s: 'Senkou B',
}

export default function IndicatorModal({ isOpen, onClose }: IndicatorModalProps) {
  const {
    activeIndicators,
    addIndicator,
    removeIndicator,
    toggleIndicator,
    updateIndicatorParams,
    updateIndicatorColor,
  } = useChartStore()

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-[#e0e3eb] rounded-2xl shadow-[0_24px_70px_rgba(19,23,34,0.22)] overflow-hidden flex flex-col max-h-[84vh] text-[#131722]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e0e3eb] bg-[#f8f9fd]">
          <div>
            <h3 className="text-base font-bold text-[#131722]">Indicators, Metrics &amp; Technicals</h3>
            <p className="text-[11px] text-[#787b86]">Customize periods, colors, and add overlays or sub-pane oscillators</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#787b86] hover:text-[#131722] hover:bg-[#e0e3eb]/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto space-y-6">
          <div>
            <span className="text-[11px] text-[#787b86] font-bold uppercase tracking-wider block mb-2.5">
              Active On Chart ({activeIndicators.length})
            </span>
            {activeIndicators.length === 0 ? (
              <p className="text-xs text-[#787b86] italic py-3 px-4 rounded-xl bg-[#f8f9fd] border border-[#e0e3eb]">
                No indicators added yet. Pick one from the Technicals Library below.
              </p>
            ) : (
              <div className="space-y-2">
                {activeIndicators.map((ind) => {
                  const entries = Object.entries(ind.params)
                  return (
                    <div
                      key={ind.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#f8f9fd] border border-[#e0e3eb] text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          value={ind.color}
                          onChange={(e) => updateIndicatorColor(ind.id, e.target.value)}
                          title="Indicator color"
                          className="w-5 h-5 rounded cursor-pointer border border-[#e0e3eb] bg-transparent p-0"
                        />
                        <span className="font-bold text-[#131722] text-sm">{ind.type}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                        {entries.map(([key, val]) => (
                          <label key={key} className="inline-flex items-center gap-1 bg-white border border-[#e0e3eb] rounded-lg px-2 py-1 text-[11px] text-[#5d606b]">
                            <span>{PARAM_LABELS[key] || key}:</span>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              step={key === 'std' ? 0.5 : 1}
                              value={val}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value)
                                if (!Number.isFinite(parsed) || parsed <= 0) return
                                updateIndicatorParams(ind.id, { [key]: parsed })
                              }}
                              className="w-12 text-center font-mono font-bold text-[#131722] bg-transparent outline-none"
                            />
                          </label>
                        ))}
                        <button
                          onClick={() => toggleIndicator(ind.id)}
                          title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                          className="p-1.5 rounded-lg text-[#5d606b] hover:text-[#131722] hover:bg-white transition-colors"
                        >
                          {ind.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-[#9598a1]" />}
                        </button>
                        <button
                          onClick={() => removeIndicator(ind.id)}
                          title="Remove indicator"
                          className="p-1.5 rounded-lg text-[#5d606b] hover:text-[#f23645] hover:bg-red-50 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <span className="text-[11px] text-[#787b86] font-bold uppercase tracking-wider block mb-2.5">
              Technicals Library ({Object.keys(INDICATOR_METADATA).length})
            </span>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(INDICATOR_METADATA) as IndicatorType[]).map((type) => {
                const meta = INDICATOR_METADATA[type]
                return (
                  <div
                    key={type}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-white hover:bg-[#f8f9fd] border border-[#e0e3eb] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#131722]">{meta.label}</span>
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[#f0f3fa] text-[#5d606b]">
                            {meta.panel === 'main' ? 'Overlay' : 'Sub-Pane'}
                          </span>
                        </div>
                        <div className="text-xs text-[#787b86] mt-0.5">{meta.description}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        addIndicator({
                          type,
                          params: meta.defaultParams,
                          visible: true,
                          color: meta.color,
                        })
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1 transition-all shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
