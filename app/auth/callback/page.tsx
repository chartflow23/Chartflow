'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { isSupabaseConfigured, supabase } from '@/lib/supabase/client'
import ChartFlowLogo from '@/components/brand/ChartFlowLogo'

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

    const queryError = searchParams.get('error_description') || searchParams.get('error')
    if (queryError) {
      setError(queryError)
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
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(
            {
              type: 'SUPABASE_OAUTH_SUCCESS',
              access_token: data.session.access_token,
              refresh_token: data.session.refresh_token,
            },
            window.location.origin
          )
          window.close()
          return
        }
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
          <ChartFlowLogo className="w-7 h-7 text-[#131722]" />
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
