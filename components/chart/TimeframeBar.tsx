'use client'

import { useChartStore, type Timeframe } from '@/store/chartStore'
import clsx from 'clsx'

const TIMEFRAMES: { label: string; value: Timeframe }[] = [
  { label: '1m',  value: '1m' },
  { label: '3m',  value: '3m' },
  { label: '5m',  value: '5m' },
  { label: '15m', value: '15m' },
  { label: '30m', value: '30m' },
  { label: '1H',  value: '1h' },
  { label: '2H',  value: '2h' },
  { label: '4H',  value: '4h' },
  { label: '1D',  value: '1d' },
  { label: '1W',  value: '1w' },
  { label: '1M',  value: '1M' },
]

export default function TimeframeBar() {
  const { timeframe, setTimeframe } = useChartStore()

  return (
    <div className="flex items-center gap-0.5">
      {TIMEFRAMES.map((tf) => (
        <button
          key={tf.value}
          onClick={() => setTimeframe(tf.value)}
          className={clsx(
            'px-2 py-1 text-xs font-medium rounded transition-colors',
            timeframe === tf.value
              ? 'bg-accent-indigo/20 text-accent-blue'
              : 'text-base-400 hover:text-base-200 hover:bg-base-600'
          )}
        >
          {tf.label}
        </button>
      ))}
    </div>
  )
}
