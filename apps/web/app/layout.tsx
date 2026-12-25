import type { Metadata, Viewport } from 'next'
import { Figtree, Source_Serif_4 } from 'next/font/google'
import { Providers } from '@/components/Providers'
import { THEME_SCRIPT, themeCss } from '@/lib/theme'
import '@/styles/base.css'
import '@/styles/screens.css'
import '@/styles/admin.css'

const sans = Figtree({ subsets: ['latin', 'latin-ext'], variable: '--sans' })
const serif = Source_Serif_4({ subsets: ['latin', 'latin-ext'], style: ['normal', 'italic'], variable: '--serif' })

const description =
  'Lee la Biblia y el Catecismo, reza con oraciones guiadas y sigue el año litúrgico con Ignis, el fénix de Saecula.'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://saecula.app'),
  title: { default: 'Saecula', template: '%s | Saecula' },
  description,
  openGraph: { title: 'Saecula', description, type: 'website', locale: 'es_ES' },
}

export const viewport: Viewport = { viewportFit: 'cover' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script below changes these before React arrives.
    <html
      lang="es"
      data-mode="dark"
      data-accent="gold"
      className={`${sans.variable} ${serif.variable}`}
      suppressHydrationWarning
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss() }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
