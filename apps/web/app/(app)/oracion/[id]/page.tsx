import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PRAYERS } from '@saecula/contracts/src/prayers'
import { GUIDED } from '@saecula/shared/src/data/guided'
import GuidedPrayer from '@/components/screens/GuidedPrayer'
import PrayerText from '@/components/screens/PrayerText'

export const metadata: Metadata = { title: 'Oración' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (GUIDED.some((g) => g.id === id)) return <GuidedPrayer id={id} />
  if (PRAYERS.some((p) => p.id === id)) return <PrayerText id={id} />
  notFound()
}
