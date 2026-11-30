import Link from 'next/link'
import ChartFlowLogo from '@/components/brand/ChartFlowLogo'

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0d] text-zinc-200 px-6 py-12">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <Link href="/" className="flex items-center gap-2.5 text-white font-bold text-lg">
            <ChartFlowLogo className="w-7 h-7" />
            <span>ChartFlow Pro</span>
          </Link>
          <Link
            href="/chart/BTCUSDT"
            className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#ff3b5c] to-[#ff7b1c] text-white text-xs font-bold"
          >
            Open Chart Terminal
          </Link>
        </header>

        <article className="space-y-6 text-sm leading-relaxed text-zinc-300">
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">Privacy Policy</h1>
            <p className="text-xs text-zinc-500 mt-1">Last updated: November 29, 2026</p>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">1. Information We Collect</h2>
            <p>
              When you sign in to ChartFlow Pro using Google OAuth, we receive your basic account profile
              (name, email address, and profile avatar) through Supabase Authentication solely to create
              and secure your personal charting workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">2. Workspace &amp; Chart Data</h2>
            <p>
              We store the chart layouts, technical drawings, active indicators, price alerts, watchlists,
              and optional channel branding (custom logo and channel name) you choose to save. Your workspace
              records are protected by database row-level security and are only accessible to your account.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">3. Third-Party Market Data</h2>
            <p>
              Live market quotes, historical candles, and order book depth are retrieved from public market
              data providers (such as Binance and Yahoo Finance). We do not sell or share your personal
              account information with third-party advertisers.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">4. Account Deletion &amp; Control</h2>
            <p>
              You may remove saved drawings, custom channel logos, or alerts at any time directly inside
              the ChartFlow Pro terminal or sign out to clear local session state.
            </p>
          </section>
        </article>

        <footer className="border-t border-white/10 pt-6 flex items-center justify-between text-xs text-zinc-500">
          <span>ChartFlow Pro</span>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link>
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
          </div>
        </footer>
      </div>
    </div>
  )
}
