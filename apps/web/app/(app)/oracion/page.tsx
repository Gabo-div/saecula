import type { Metadata } from 'next'
import Prayers from '@/components/screens/Prayers'

export const metadata: Metadata = { title: 'Oración' }

export default function Page() {
  return <Prayers />
}
