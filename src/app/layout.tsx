import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider, Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: 'Liss - Your Fundraising Brain',
  description: 'Live AI support for fundraising calls, investor updates, and strategic founder conversations.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased" suppressHydrationWarning>
        <AuthProvider>
          <Providers>{children}</Providers>
        </AuthProvider>
      </body>
    </html>
  )
}
