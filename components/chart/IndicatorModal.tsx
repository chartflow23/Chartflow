'use client'

import { Plus, X, Eye, EyeOff } from 'lucide-react'
import { useChartStore } from '@/store/chartStore'
import { INDICATOR_METADATA, type IndicatorType } from '@/lib/indicators/calculator'

interface IndicatorModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function IndicatorModal({ isOpen, onClose }: IndicatorModalProps) {
  const { activeIndicators, addIndicator, removeIndicator, toggleIndicator } = useChartStore()

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#0d0d10]/95 border border-white/15 rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#121216]">
          <h3 className="text-base font-bold text-white">Indicators, Metrics &amp; Technicals</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex-1 overflow-y-auto space-y-6">
          <div>
            <span className="text-xs text-zinc-500 font-semibold uppercase tracking-wider block mb-2.5">
              Active On Chart ({activeIndicators.length})
            </span>
            {activeIndicators.length === 0 ? (
              <p className="text-xs text-zinc-500 italic">No indicators added yet.</p>
            ) : (
              <div className="space-y-2">
                {activeIndicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#121216] border border-white/10 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: ind.color }} />
                      <span className="font-bold text-white text-sm">{ind.type}</span>
                      <span className="text-zinc-400 font-mono">
                        ({Object.entries(ind.params).map(([k, v]) => `${k}:${v}`).join(', ')})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleIndicator(ind.id)}
                        className="p-1.5 text-zinc-400 hover:text-white"
                      >
                        {ind.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-zinc-600" />}
                      </button>
                      <button
                        onClick={() => removeIndicator(ind.id)}
                        className="p-1.5 text-zinc-400 hover:text-[#f23645]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <span className="text-xs text-zinc-500 font-semibold uppercase tracking-wider block mb-2.5">
              Technicals Library
            </span>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(INDICATOR_METADATA) as IndicatorType[]).map((type) => {
                const meta = INDICATOR_METADATA[type]
                return (
                  <div
                    key={type}
                    className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#121216]/70 hover:bg-[#16161c] border border-white/10 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{meta.label}</div>
                      <div className="text-xs text-zinc-400 mt-0.5">{meta.description}</div>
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
                      className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] hover:opacity-95 text-white text-xs font-bold flex items-center gap-1 transition-all"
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
