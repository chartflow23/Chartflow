'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, LayoutDashboard, LogOut } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from './auth-context'
import GoogleIcon from './GoogleIcon'

export default function UserMenu({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const { user, loading, openLogin, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const dark = variant === 'dark'

  if (loading) {
    return (
      <div
        className={clsx(
          'w-8 h-8 rounded-full animate-pulse',
          dark ? 'bg-white/10' : 'bg-[#f0f3fa]'
        )}
      />
    )
  }

  if (!user) {
    return (
      <button
        onClick={() =>
          openLogin('Sign in with Google to save your drawings and open your personal workspace.')
        }
        className={clsx(
          'flex items-center gap-2 h-8 px-3 rounded-lg text-xs font-semibold transition-colors shrink-0',
          dark
            ? 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
            : 'border border-[#e0e3eb] text-[#131722] hover:bg-[#f0f3fa]'
        )}
      >
        <GoogleIcon className="w-3.5 h-3.5" />
        <span>Sign in</span>
      </button>
    )
  }

  const name =
    (user.user_metadata?.full_name as string) ||
    (user.user_metadata?.name as string) ||
    user.email?.split('@')[0] ||
    'Trader'
  const avatar = user.user_metadata?.avatar_url as string | undefined

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className={clsx(
          'flex items-center gap-2 h-8 pl-1 pr-2 rounded-lg transition-colors',
          dark ? 'hover:bg-white/10 text-white' : 'hover:bg-[#f0f3fa] text-[#131722]'
        )}
        title="Account"
      >
        {avatar ? (
          <img
            src={avatar}
            alt={name}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover"
          />
        ) : (
          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#ff3b5c] to-[#ff7b1c] text-white text-[11px] font-bold flex items-center justify-center">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="hidden sm:block max-w-[90px] truncate text-[12px] font-semibold">{name}</span>
        <ChevronDown className={clsx('w-3 h-3', dark ? 'text-white/60' : 'text-[#787b86]')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-50 w-64 bg-white border border-[#e0e3eb] rounded-xl shadow-2xl py-2">
            <div className="px-3.5 py-2.5 border-b border-[#e0e3eb]">
              <div className="text-[13px] font-semibold text-[#131722] truncate">{name}</div>
              <div className="text-[11px] text-[#787b86] truncate">{user.email}</div>
            </div>

            <Link
              href="/chart/BTCUSDT"
              onClick={() => setOpen(false)}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-[#131722] hover:bg-[#f0f3fa] transition-colors"
            >
              <LayoutDashboard className="w-4 h-4 text-[#5d606b]" />
              My workspace
            </Link>

            <button
              onClick={() => {
                setOpen(false)
                void signOut()
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-[#f23645] hover:bg-[#fff0f1] transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </>
      )}
    </div>
  )
}
