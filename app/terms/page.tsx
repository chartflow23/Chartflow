import Link from 'next/link'
import ChartFlowLogo from '@/components/brand/ChartFlowLogo'

export default function TermsOfServicePage() {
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
            <h1 className="text-3xl font-bold text-white tracking-tight">Terms of Service</h1>
            <p className="text-xs text-zinc-500 mt-1">Last updated: November 29, 2026</p>
          </div>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">1. Informational &amp; Educational Use</h2>
            <p>
              ChartFlow Pro provides financial charting, technical indicators, backtesting simulations, and
              paper trading tools for informational and educational analysis only. Nothing on this platform
              constitutes investment, financial, legal, or tax advice.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">2. User Accounts &amp; Content</h2>
            <p>
              You are responsible for the charts, annotations, strategies, and custom channel logos you upload
              and publish from ChartFlow Pro. You retain ownership of your original analysis and uploaded
              brand assets.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">3. Market Data Availability</h2>
            <p>
              While ChartFlow Pro strives to display accurate real-time and historical market feeds, third-party
              exchange APIs and market hours may occasionally result in delayed or unavailable quotes. Always
              verify execution prices directly with your regulated broker or exchange.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-white">4. Limitation of Liability</h2>
            <p>
              ChartFlow Pro is provided &quot;as is&quot; without warranties of any kind. We are not liable for
              trading decisions, financial losses, or missed alerts resulting from network or feed disruptions.
            </p>
          </section>
        </article>

        <footer className="border-t border-white/10 pt-6 flex items-center justify-between text-xs text-zinc-500">
          <span>ChartFlow Pro</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
            <Link href="/" className="hover:text-white transition-colors">Home</Link>
          </div>
        </footer>
      </div>
    </div>
  )
}
