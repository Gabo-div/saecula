import type { Metadata } from 'next'
import Saints from '@/components/screens/Saints'

export const metadata: Metadata = { title: 'Santos' }

export default function Page() {
  return <Saints />
}
