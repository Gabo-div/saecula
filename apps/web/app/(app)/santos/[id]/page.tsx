import type { Metadata } from 'next'
import Saint from '@/components/screens/Saint'

export const metadata: Metadata = { title: 'Santos' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Saint id={decodeURIComponent((await params).id)} />
}
