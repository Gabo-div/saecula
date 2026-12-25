import type { Metadata } from 'next'
import Saved from '@/components/screens/Saved'

export const metadata: Metadata = { title: 'Guardado' }

export default function Page() {
  return <Saved />
}
