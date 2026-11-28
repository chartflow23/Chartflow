import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type WatchlistItem = {
  symbol: string
  price: number
  change: number
  changePercent: number
  volume24h: number
  high24h?: number
  low24h?: number
}

export type WatchlistGroup = {
  id: string
  name: string
  symbols: string[]
}

type WatchlistState = {
  groups: WatchlistGroup[]
  activeGroupId: string
  items: Record<string, WatchlistItem>

  addGroup: (name: string) => void
  removeGroup: (id: string) => void
  renameGroup: (id: string, name: string) => void
  setActiveGroup: (id: string) => void
  addSymbol: (groupId: string, symbol: string) => void
  removeSymbol: (groupId: string, symbol: string) => void
  updatePrice: (symbol: string, data: Partial<WatchlistItem>) => void
  setGroups: (groups: WatchlistGroup[]) => void
  resetToDefaults: () => void
}

const DEFAULT_GROUPS: WatchlistGroup[] = [
  {
    id: 'crypto',
    name: '🔥 Crypto',
    symbols: ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'AVAXUSDT'],
  },
  {
    id: 'defi',
    name: '💎 DeFi',
    symbols: ['UNIUSDT', 'AAVEUSDT', 'MKRUSDT', 'COMPUSDT', 'SUSHIUSDT', 'CRVUSDT'],
  },
  {
    id: 'layer1',
    name: '⚡ Layer 1',
    symbols: ['ETHUSDT', 'SOLUSDT', 'NEARUSDT', 'ATOMUSDT', 'DOTUSDT', 'LTCUSDT'],
  },
]

export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set) => ({
      groups: DEFAULT_GROUPS,
      activeGroupId: 'crypto',
      items: {},

      addGroup: (name) =>
        set((state) => ({
          groups: [
            ...state.groups,
            { id: `group_${Date.now()}`, name, symbols: [] },
          ],
        })),

      removeGroup: (id) =>
        set((state) => ({
          groups: state.groups.filter((g) => g.id !== id),
          activeGroupId: state.activeGroupId === id ? (state.groups[0]?.id ?? '') : state.activeGroupId,
        })),

      renameGroup: (id, name) =>
        set((state) => ({
          groups: state.groups.map((g) => (g.id === id ? { ...g, name } : g)),
        })),

      setActiveGroup: (activeGroupId) => set({ activeGroupId }),

      addSymbol: (groupId, symbol) =>
        set((state) => ({
          groups: state.groups.map((g) =>
            g.id === groupId && !g.symbols.includes(symbol)
              ? { ...g, symbols: [...g.symbols, symbol] }
              : g
          ),
        })),

      removeSymbol: (groupId, symbol) =>
        set((state) => ({
          groups: state.groups.map((g) =>
            g.id === groupId
              ? { ...g, symbols: g.symbols.filter((s) => s !== symbol) }
              : g
          ),
        })),

      updatePrice: (symbol, data) =>
        set((state) => ({
          items: {
            ...state.items,
            [symbol]: { ...state.items[symbol], symbol, ...data } as WatchlistItem,
          },
        })),

      setGroups: (groups) =>
        set((state) => ({
          groups,
          activeGroupId: groups.some((g) => g.id === state.activeGroupId)
            ? state.activeGroupId
            : groups[0]?.id ?? '',
        })),

      resetToDefaults: () =>
        set({
          groups: DEFAULT_GROUPS,
          activeGroupId: DEFAULT_GROUPS[0].id,
          items: {},
        }),
    }),
    { name: 'chartflow-watchlist' }
  )
)
