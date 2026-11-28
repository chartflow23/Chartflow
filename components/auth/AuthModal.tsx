'use client'

import { useEffect } from 'react'
import { X, ShieldCheck, AlertTriangle } from 'lucide-react'
import { useAuth } from './auth-context'
import GoogleIcon from './GoogleIcon'

interface AuthModalProps {
  open: boolean
  message?: string
  onClose: () => void
}

export default function AuthModal({ open, message, onClose }: AuthModalProps) {
  const { signInWithGoogle, isConfigured } = useAuth()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-[420px] bg-white rounded-2xl shadow-2xl border border-[#e0e3eb] overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-[#ff3b5c] via-[#ff7b1c] to-[#ffb01c]" />

        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#787b86] hover:text-[#131722] hover:bg-[#f0f3fa] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="px-7 pt-7 pb-7">
          <div className="w-11 h-11 rounded-xl bg-[#131722] flex items-center justify-center mb-5">
            <svg className="w-6 h-6 fill-white" viewBox="0 0 36 28">
              <path d="M14 22H7V11H0V4h14v18zM28 22h-8l7.5-18h8L28 22z" />
              <circle cx="20" cy="7.5" r="3.5" />
            </svg>
          </div>

          <h2 className="text-[20px] font-bold text-[#131722] leading-tight">
            Save your trading workspace
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[#5d606b]">
            {message ||
              'Sign in with Google to draw on charts, save your layouts, and open your personal workspace on any device.'}
          </p>

          <ul className="mt-4 space-y-1.5 text-[12px] text-[#5d606b]">
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
              Private drawings &amp; layouts saved per account
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
              Your watchlists follow you across devices
            </li>
            <li className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
              Free to start — no card required
            </li>
          </ul>

          {isConfigured ? (
            <button
              onClick={() => void signInWithGoogle()}
              className="mt-6 w-full h-11 rounded-xl border border-[#dadce0] bg-white hover:bg-[#f8f9fa] active:bg-[#f1f3f4] transition-colors flex items-center justify-center gap-3 text-[14px] font-semibold text-[#3c4043] shadow-sm"
            >
              <GoogleIcon className="w-5 h-5" />
              Continue with Google
            </button>
          ) : (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[12px] leading-relaxed text-amber-900">
              <div className="flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <b>Supabase is not configured yet.</b> Add{' '}
                  <code className="font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                  <code className="font-mono text-[11px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{' '}
                  <code className="font-mono text-[11px]">.env.local</code>, then restart the dev server.
                  See <code className="font-mono text-[11px]">SUPABASE_SETUP_AR.md</code> for the full guide.
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center gap-2 text-[11px] text-[#787b86]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#089981]" />
            Drawings are private and protected by row-level security.
          </div>
        </div>
      </div>
    </div>
  )
}
