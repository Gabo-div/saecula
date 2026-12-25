import type { Metadata } from 'next'
import Streak from '@/components/screens/Streak'

export const metadata: Metadata = { title: 'Racha' }

export default function Page() {
  return <Streak />
}
