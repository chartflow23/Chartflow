'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { isSupabaseConfigured, supabase } from '@/lib/supabase/client'

function CallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const rawNext = searchParams.get('next') || '/chart/BTCUSDT'
    const next = rawNext.startsWith('/') ? rawNext : '/chart/BTCUSDT'

    if (!isSupabaseConfigured) {
      setError('Supabase is not configured. Add your project keys to .env.local.')
      return
    }

    const hash = window.location.hash
    if (hash.includes('error=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''))
      setError(
        params.get('error_description') || params.get('error') || 'Google sign-in was cancelled.'
      )
      return
    }

    let cancelled = false
    let attempts = 0

    const check = async () => {
      const { data } = await supabase.auth.getSession()
      if (cancelled) return

      if (data.session) {
        router.replace(next)
        return
      }

      attempts += 1
      if (attempts > 60) {
        setError('We could not complete the sign-in. Please try again.')
        return
      }
      window.setTimeout(check, 150)
    }

    void check()
    return () => {
      cancelled = true
    }
  }, [router, searchParams])

  return (
    <div className="min-h-screen bg-[#0b0e14] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-white flex items-center justify-center mb-5">
          <svg className="w-7 h-7 fill-[#131722]" viewBox="0 0 36 28">
            <path d="M14 22H7V11H0V4h14v18zM28 22h-8l7.5-18h8L28 22z" />
            <circle cx="20" cy="7.5" r="3.5" />
          </svg>
        </div>

        {error ? (
          <>
            <h1 className="text-lg font-bold">Sign-in failed</h1>
            <p className="mt-2 text-sm text-white/60 leading-relaxed">{error}</p>
            <Link
              href="/"
              className="inline-flex mt-6 h-10 items-center justify-center rounded-lg bg-white text-[#131722] px-5 text-sm font-semibold hover:bg-white/90 transition-colors"
            >
              Back to ChartFlow
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto mb-4 w-7 h-7 rounded-full border-2 border-white/20 border-t-white animate-spin" />
            <h1 className="text-lg font-bold">Signing you in…</h1>
            <p className="mt-2 text-sm text-white/60">Restoring your workspace and drawings.</p>
          </>
        )}
      </div>
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0b0e14] flex items-center justify-center">
          <div className="w-7 h-7 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        </div>
      }
    >
      <CallbackContent />
    </Suspense>
  )
}
