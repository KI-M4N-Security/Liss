import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider, Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: 'Liss — Tu copiloto de ventas',
  description: 'Liss te escucha en cada reunión, detecta preguntas y objeciones, y te da la réplica justa para cerrar más ventas.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className="dark">
      <body className="font-sans antialiased" suppressHydrationWarning>
        <AuthProvider>
          <Providers>{children}</Providers>
        </AuthProvider>
      </body>
    </html>
  )
}
