import type { Metadata } from 'next'
import Calendar from '@/components/screens/Calendar'

export const metadata: Metadata = { title: 'Calendario' }

export default async function Page({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams
  return <Calendar date={d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined} />
}
