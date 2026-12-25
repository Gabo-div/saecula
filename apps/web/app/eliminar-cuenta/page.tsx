import type { Metadata } from 'next'
import DeleteAccount from '@/components/DeleteAccount'
import { SiteHeader } from '@/components/SiteHeader'

export const metadata: Metadata = { title: 'Eliminar cuenta' }

export default function DeleteAccountPage() {
  return (
    <div className="open-page">
      <SiteHeader />
      <DeleteAccount />
    </div>
  )
}
