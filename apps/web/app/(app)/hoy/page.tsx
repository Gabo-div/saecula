import type { Metadata } from 'next'
import Today from '@/components/screens/Today'

export const metadata: Metadata = { title: 'Hoy' }

export default function Page() {
  return <Today />
}
