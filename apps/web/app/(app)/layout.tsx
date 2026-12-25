import type { Metadata } from 'next'
import { Shell } from '@/components/Shell'

// These pages are empty for whoever is not signed in.
export const metadata: Metadata = { robots: { index: false } }

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <Shell>{children}</Shell>
}
