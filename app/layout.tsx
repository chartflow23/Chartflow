import type { Metadata, Viewport } from 'next'
import './globals.css'
import { Toaster } from 'react-hot-toast'
import { ThemeProvider } from '@/components/chart/ThemeProvider'
import { AuthProvider } from '@/components/auth/AuthProvider'

export const metadata: Metadata = {
  title: 'ChartFlow Pro — Institutional Trading Terminal & Strategy Lab',
  description: 'Professional real-time charting terminal, interactive technical drawing suite, live orderbook, and client-side strategy backtester.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0e14',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <html lang="en">
        <body className="antialiased min-h-screen transition-colors duration-300">
          <AuthProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: '#1e222d',
                  color: '#d1d4dc',
                  border: '1px solid #363a45',
                  fontSize: '12px',
                  borderRadius: '6px',
                },
                success: { iconTheme: { primary: '#089981', secondary: '#0b0e14' } },
                error: { iconTheme: { primary: '#f23645', secondary: '#0b0e14' } },
              }}
            />
          </AuthProvider>
        </body>
      </html>
    </ThemeProvider>
  )
}
