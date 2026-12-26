import type { Metadata } from 'next'
import Download from '@/components/Download'
import { SiteHeader } from '@/components/SiteHeader'

export const metadata: Metadata = { title: 'Descargar la app' }

export default function DownloadPage() {
  return (
    <div className="open-page">
      <SiteHeader />
      <Download />
    </div>
  )
}
