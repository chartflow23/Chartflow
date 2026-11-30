'use client'

import { useRef, useState, type ChangeEvent } from 'react'
import Link from 'next/link'
import { ChevronDown, ImagePlus, LayoutDashboard, LogOut, Trash2, Upload } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'
import { useAuth } from './auth-context'
import GoogleIcon from './GoogleIcon'
import { useChartStore } from '@/store/chartStore'

async function processLogoFile(file: File): Promise<string> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB')
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Could not read file'))
    reader.readAsDataURL(file)
  })

  if (file.type === 'image/svg+xml' && rawDataUrl.length <= 160_000) {
    return rawDataUrl
  }

  return await new Promise<string>((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      const maxDim = 320
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
      const w = Math.max(1, Math.round((img.width || maxDim) * scale))
      const h = Math.max(1, Math.round((img.height || maxDim) * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(rawDataUrl)
        return
      }
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      let out = canvas.toDataURL('image/png')
      if (out.length > 220_000) {
        out = canvas.toDataURL('image/webp', 0.88)
      }
      resolve(out)
    }
    img.onerror = () => reject(new Error('Invalid image file'))
    img.src = rawDataUrl
  })
}

export default function UserMenu({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const { user, loading, openLogin, signOut } = useAuth()
  const { brandLogo, brandName, setBrandLogo, setBrandName } = useChartStore()
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dark = variant === 'dark'

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      setUploading(true)
      const dataUrl = await processLogoFile(file)
      setBrandLogo(dataUrl)
      toast.success('Channel logo applied to chart!')
    } catch (err: any) {
      toast.error(err?.message || 'Could not upload logo')
    } finally {
      setUploading(false)
    }
  }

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
          <div className="absolute right-0 top-10 z-50 w-72 bg-white border border-[#e0e3eb] rounded-xl shadow-2xl py-2 text-[#131722]">
            <div className="px-3.5 py-2.5 border-b border-[#e0e3eb]">
              <div className="text-[13px] font-semibold text-[#131722] truncate">{name}</div>
              <div className="text-[11px] text-[#787b86] truncate">{user.email}</div>
            </div>

            {/* Channel / Brand Logo for Chart Watermark */}
            <div className="px-3.5 py-3 border-b border-[#e0e3eb] bg-[#f8f9fd]/70">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5d606b]">
                  Channel / Brand Logo
                </span>
                <span className="text-[10px] font-medium text-[#2962ff] bg-[#e3effd] px-1.5 py-0.5 rounded">
                  Chart Stamp
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl border border-dashed border-[#cfd4e0] bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-xs">
                  {brandLogo ? (
                    <img
                      src={brandLogo}
                      alt="Channel logo"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <ImagePlus className="w-5 h-5 text-[#9ba1b0]" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex-1 h-7 px-2.5 rounded-lg bg-[#131722] hover:bg-[#1e2434] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{uploading ? 'Saving...' : brandLogo ? 'Change Logo' : 'Upload Logo'}</span>
                    </button>

                    {brandLogo && (
                      <button
                        type="button"
                        onClick={() => {
                          setBrandLogo(null)
                          toast.success('Channel logo removed')
                        }}
                        title="Remove logo"
                        className="h-7 w-7 rounded-lg border border-[#e0e3eb] bg-white hover:bg-[#fff0f1] hover:border-[#f23645]/40 text-[#787b86] hover:text-[#f23645] flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-[#787b86] leading-tight">
                    Appears on your chart when sharing analysis screenshots.
                  </p>
                </div>
              </div>

              <input
                type="text"
                value={brandName}
                maxLength={32}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="@Channel or brand name (optional)"
                className="mt-2.5 w-full h-7 px-2.5 rounded-lg border border-[#e0e3eb] bg-white text-[11px] text-[#131722] placeholder:text-[#9ba1b0] focus:outline-none focus:border-[#2962ff]"
              />

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                onChange={handleFileChange}
                className="hidden"
              />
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
