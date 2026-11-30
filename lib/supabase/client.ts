import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawSupabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
const rawSupabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()

const isValidHttpUrl = (value: string) => /^https?:\/\/.+/.test(value)

/**
 * Supabase stays optional at build time so the marketing pages keep working
 * before the project is configured. Auth/persistence features show a setup
 * hint instead of crashing when the keys are missing.
 */
export const isSupabaseConfigured = Boolean(
  isValidHttpUrl(rawSupabaseUrl) && rawSupabaseAnonKey
)

export const supabase: SupabaseClient = createClient(
  isValidHttpUrl(rawSupabaseUrl) ? rawSupabaseUrl : 'https://placeholder.supabase.co',
  rawSupabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'implicit',
    },
  }
)

export type Database = {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          email: string
          username: string
          avatar_url: string | null
          plan: 'free' | 'pro' | 'elite'
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['users']['Row'], 'created_at'>
        Update: Partial<Database['public']['Tables']['users']['Insert']>
      }
      saved_charts: {
        Row: {
          id: string
          user_id: string
          name: string
          symbol: string
          timeframe: string
          indicators: string[]
          drawings: object
          layout: object
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['saved_charts']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['saved_charts']['Insert']>
      }
      strategies: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string
          code: string
          language: 'pinescript' | 'python' | 'visual'
          is_public: boolean
          backtest_results: object | null
          created_at: string
          updated_at: string
        }
        Insert: Omit<Database['public']['Tables']['strategies']['Row'], 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Database['public']['Tables']['strategies']['Insert']>
      }
      ideas: {
        Row: {
          id: string
          user_id: string
          title: string
          body: string
          symbol: string
          timeframe: string
          chart_snapshot: string | null
          direction: 'long' | 'short' | 'neutral'
          likes: number
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['ideas']['Row'], 'id' | 'likes' | 'created_at'>
        Update: Partial<Database['public']['Tables']['ideas']['Insert']>
      }
      watchlists: {
        Row: {
          id: string
          user_id: string
          name: string
          symbols: string[]
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['watchlists']['Row'], 'id' | 'created_at'>
        Update: Partial<Database['public']['Tables']['watchlists']['Insert']>
      }
      alerts: {
        Row: {
          id: string
          user_id: string
          symbol: string
          condition: 'above' | 'below' | 'crosses_up' | 'crosses_down'
          price: number
          message: string
          is_triggered: boolean
          is_active: boolean
          created_at: string
        }
        Insert: Omit<Database['public']['Tables']['alerts']['Row'], 'id' | 'is_triggered' | 'created_at'>
        Update: Partial<Database['public']['Tables']['alerts']['Insert']>
      }
    }
  }
}
